export interface WeatherAtTime {
  timeISO: string;
  temperatureC: number;
  temperatureF: number;
  precipitationProbability?: number; // 0-100
  weatherCode: number;
  label: string;
}

export type WeatherAlertType = 'rain' | 'snow' | 'thunderstorm' | 'freezing' | 'severe';
export type WeatherSeverity = 'low' | 'medium' | 'high';

export interface WeatherAlert {
  type: WeatherAlertType;
  severity: WeatherSeverity;
  title: string;
  message: string;
  icon: string;
}

type CacheEntry = { expiresAt: number; hourly: OpenMeteoHourly };

interface OpenMeteoHourly {
  time: string[];
  temperature_2m: number[];
  precipitation_probability?: number[];
  weathercode: number[];
}

const cache = new Map<string, CacheEntry>();
/** Share one network request across many WeatherBadge mounts for the same venue. */
const inflight = new Map<string, Promise<OpenMeteoHourly>>();
const TTL_MS = 30 * 60 * 1000;
/** After Open-Meteo 429, pause new fetches (shared) so lists don't keep hammering. */
let rateLimitedUntil = 0;

function cacheKey(lat: number, lon: number) {
  return `${lat.toFixed(3)}:${lon.toFixed(3)}`;
}

function cToF(c: number) {
  return (c * 9) / 5 + 32;
}

export function isBenignWeatherError(error: unknown): boolean {
  const msg = String((error as any)?.message || error || '');
  const name = String((error as any)?.name || '');
  return (
    name === 'AbortError' ||
    msg.includes('429') ||
    msg.includes('timed out') ||
    msg.includes('canceled') ||
    msg.includes('cancelled') ||
    msg.includes('FetchRequestCanceled') ||
    msg.includes('rate limit')
  );
}

// Open-Meteo weather codes: https://open-meteo.com/en/docs
export function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code === 51 || code === 53 || code === 55) return 'Drizzle';
  if (code === 56 || code === 57) return 'Freezing drizzle';
  if (code === 61 || code === 63 || code === 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing rain';
  if (code === 71 || code === 73 || code === 75) return 'Snow';
  if (code === 77) return 'Snow grains';
  if (code === 80 || code === 81 || code === 82) return 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code === 95) return 'Thunderstorm';
  if (code === 96 || code === 99) return 'Thunderstorm (hail)';
  return 'Weather';
}

const FETCH_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;
const RATE_LIMIT_COOLDOWN_MS = 5 * 60 * 1000;

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortLike(error: any): boolean {
  const msg = String(error?.message || '');
  return (
    error?.name === 'AbortError' ||
    msg.includes('AbortError') ||
    msg.includes('FetchRequestCanceled') ||
    msg.includes('canceled') ||
    msg.includes('cancelled')
  );
}

async function fetchHourlyForecastNetwork(lat: number, lon: number): Promise<OpenMeteoHourly> {
  const now = Date.now();
  if (now < rateLimitedUntil) {
    throw new Error('Weather request failed (429)');
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lon)}` +
    `&hourly=temperature_2m,precipitation_probability,weathercode` +
    `&timezone=auto`;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      if (attempt > 0) {
        const base = RETRY_DELAY_MS * Math.pow(2, attempt - 1);
        // 429s need a longer pause; short retries just make the limit worse
        const delay =
          lastError?.message?.includes('429') ? Math.max(base, 5000) * attempt : base;
        await sleep(delay);
      }

      if (Date.now() < rateLimitedUntil) {
        throw new Error('Weather request failed (429)');
      }

      const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);

      if (!res.ok) {
        if (res.status === 429) {
          rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          lastError = new Error('Weather request failed (429)');
          // One longer retry max; further loops will hit cooldown
          continue;
        }
        if (res.status >= 500) {
          lastError = new Error(`Weather request failed (${res.status})`);
          continue;
        }
        throw new Error(`Weather request failed (${res.status})`);
      }

      const json = await res.json();
      const hourly: OpenMeteoHourly | undefined = json?.hourly;
      if (!hourly?.time?.length || !hourly?.temperature_2m?.length || !hourly?.weathercode?.length) {
        throw new Error('Weather response missing hourly data');
      }

      cache.set(cacheKey(lat, lon), { expiresAt: Date.now() + TTL_MS, hourly });
      return hourly;
    } catch (error: any) {
      if (isAbortLike(error)) {
        lastError = new Error('Weather request timed out');
      } else if (error?.message?.includes('429')) {
        lastError = error instanceof Error ? error : new Error(String(error));
      } else {
        lastError = error instanceof Error ? error : new Error(String(error));
      }

      const msg = String(lastError.message || '');
      const retryable =
        isAbortLike(error) ||
        msg.includes('429') ||
        msg.includes('500') ||
        msg.includes('502') ||
        msg.includes('503') ||
        msg.includes('504') ||
        msg.includes('network') ||
        msg.includes('fetch') ||
        msg.includes('timed out');

      if (!retryable) throw lastError;
    }
  }

  throw lastError || new Error('Weather request failed after retries');
}

export async function fetchHourlyForecast(lat: number, lon: number): Promise<OpenMeteoHourly> {
  const key = cacheKey(lat, lon);
  const now = Date.now();
  const existing = cache.get(key);
  if (existing && existing.expiresAt > now) return existing.hourly;

  const pending = inflight.get(key);
  if (pending) return pending;

  const request = fetchHourlyForecastNetwork(lat, lon).finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, request);
  return request;
}

function findClosestHourIndex(times: string[], target: Date): number {
  const targetMs = target.getTime();
  let bestIdx = 0;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let i = 0; i < times.length; i++) {
    const tMs = new Date(times[i]).getTime();
    const diff = Math.abs(tMs - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export async function getWeatherAtTime(params: {
  lat: number;
  lon: number;
  timeISO: string;
}): Promise<WeatherAtTime> {
  const target = new Date(params.timeISO);
  const hourly = await fetchHourlyForecast(params.lat, params.lon);
  const idx = findClosestHourIndex(hourly.time, target);

  const temperatureC = hourly.temperature_2m[idx];
  const weatherCode = hourly.weathercode[idx];
  const precipitationProbability = hourly.precipitation_probability
    ? hourly.precipitation_probability[idx]
    : undefined;

  return {
    timeISO: hourly.time[idx],
    temperatureC,
    temperatureF: cToF(temperatureC),
    precipitationProbability,
    weatherCode,
    label: weatherCodeToLabel(weatherCode),
  };
}

// Weather codes that indicate bad conditions
const RAIN_CODES = [51, 53, 55, 61, 63, 65, 80, 81, 82]; // Drizzle and rain
const FREEZING_CODES = [56, 57, 66, 67]; // Freezing drizzle and rain
const SNOW_CODES = [71, 73, 75, 77, 85, 86]; // Snow
const THUNDERSTORM_CODES = [95, 96, 99]; // Thunderstorms

/**
 * Determines if a weather code indicates bad weather
 */
export function isBadWeatherCode(code: number): boolean {
  return (
    RAIN_CODES.includes(code) ||
    FREEZING_CODES.includes(code) ||
    SNOW_CODES.includes(code) ||
    THUNDERSTORM_CODES.includes(code)
  );
}

/**
 * Gets the weather alert type based on weather code
 */
export function getWeatherAlertType(code: number): WeatherAlertType | null {
  if (THUNDERSTORM_CODES.includes(code)) return 'thunderstorm';
  if (FREEZING_CODES.includes(code)) return 'freezing';
  if (SNOW_CODES.includes(code)) return 'snow';
  if (RAIN_CODES.includes(code)) return 'rain';
  return null;
}

/**
 * Gets the severity level based on weather conditions
 */
export function getWeatherSeverity(
  code: number,
  precipProbability?: number
): WeatherSeverity {
  // Thunderstorms and freezing conditions are always high severity
  if (THUNDERSTORM_CODES.includes(code)) return 'high';
  if (FREEZING_CODES.includes(code)) return 'high';
  
  // Heavy snow/rain
  if ([65, 75, 82, 86].includes(code)) return 'high';
  
  // Moderate conditions
  if ([63, 73, 81, 85].includes(code)) return 'medium';
  
  // Consider precipitation probability
  if (precipProbability !== undefined) {
    if (precipProbability >= 80) return 'high';
    if (precipProbability >= 60) return 'medium';
  }
  
  return 'low';
}

/**
 * Gets icon name for weather alert type
 */
export function getWeatherAlertIcon(type: WeatherAlertType): string {
  switch (type) {
    case 'thunderstorm': return 'thunderstorm';
    case 'snow': return 'snow';
    case 'freezing': return 'snow';
    case 'rain': return 'rainy';
    case 'severe': return 'warning';
    default: return 'cloud';
  }
}

/**
 * Analyzes weather and returns an alert if conditions are bad
 */
export function analyzeWeatherForAlert(weather: WeatherAtTime): WeatherAlert | null {
  const alertType = getWeatherAlertType(weather.weatherCode);
  
  // Check if we should alert based on precipitation probability alone
  const highPrecipProbability = 
    weather.precipitationProbability !== undefined && 
    weather.precipitationProbability >= 50;
  
  // No alert needed
  if (!alertType && !highPrecipProbability) {
    return null;
  }
  
  const type = alertType || 'rain';
  const severity = getWeatherSeverity(weather.weatherCode, weather.precipitationProbability);
  
  // Build alert message
  let title: string;
  let message: string;
  
  switch (type) {
    case 'thunderstorm':
      title = '⛈️ Thunderstorm Warning';
      message = `Thunderstorms expected. Consider rescheduling for safety.`;
      break;
    case 'freezing':
      title = '🥶 Freezing Conditions';
      message = `Freezing rain/drizzle expected. Roads and courts may be icy.`;
      break;
    case 'snow':
      title = '❄️ Snow Expected';
      message = `${weather.label} forecasted. Outdoor play may be affected.`;
      break;
    case 'rain':
      title = '🌧️ Rain Expected';
      message = weather.precipitationProbability 
        ? `${weather.precipitationProbability}% chance of rain. Plan accordingly.`
        : `${weather.label} expected. Plan accordingly.`;
      break;
    default:
      title = '⚠️ Weather Alert';
      message = `${weather.label} expected. Check conditions before heading out.`;
  }
  
  return {
    type,
    severity,
    title,
    message,
    icon: getWeatherAlertIcon(type),
  };
}

/**
 * Checks weather for a run and returns alert if needed
 */
export async function checkRunWeather(params: {
  lat: number;
  lon: number;
  runTime: string;
  precipitationThreshold?: number;
}): Promise<{ weather: WeatherAtTime; alert: WeatherAlert | null }> {
  const weather = await getWeatherAtTime({
    lat: params.lat,
    lon: params.lon,
    timeISO: params.runTime,
  });
  
  const alert = analyzeWeatherForAlert(weather);
  
  // Apply custom threshold if provided
  if (alert && params.precipitationThreshold !== undefined) {
    const precip = weather.precipitationProbability ?? 0;
    if (precip < params.precipitationThreshold && !isBadWeatherCode(weather.weatherCode)) {
      return { weather, alert: null };
    }
  }
  
  return { weather, alert };
}

