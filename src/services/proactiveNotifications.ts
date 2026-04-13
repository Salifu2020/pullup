import * as Notifications from 'expo-notifications';
import { Facility } from '../types';
import { calculateDistance } from '../utils/distance';
import { checkRunWeather } from './weather';
import { getCurrentLocationIfPermitted } from './location';

const WEATHER_ALERT_HOURS_BEFORE = 2;
/** Skip weather nudges if the user appears to be far from the venue (miles). */
const MAX_DISTANCE_MI_FOR_WEATHER_NUDGE = 200;

/**
 * Heuristic: many facilities omit explicit indoor/outdoor; bias toward alerting for
 * ambiguous sports so outdoor players get weather heads-ups.
 */
export function isFacilityLikelyOutdoor(facility: Facility): boolean {
  const sport = (facility.sport_type || '').toLowerCase();
  if (sport.includes('indoor') || sport.includes('gymnasium')) return false;
  const amenities = (facility.amenities || []).map((a) => String(a).toLowerCase());
  if (amenities.some((a) => a.includes('indoor court') || a.includes('indoor gym'))) return false;
  if (sport.includes('outdoor') || sport.includes('beach') || sport.includes('street')) return true;

  const outdoorish = [
    'soccer',
    'football',
    'rugby',
    'baseball',
    'softball',
    'lacrosse',
    'ultimate',
    'track',
    'tennis',
  ];
  const indoorish = ['basketball', 'volleyball', 'badminton', 'squash', 'racquetball', 'pickleball'];
  if (outdoorish.some((k) => sport.includes(k))) return true;
  if (indoorish.some((k) => sport.includes(k))) return false;
  return true;
}

function formatStartsIn(start: Date): string {
  const now = Date.now();
  const ms = start.getTime() - now;
  if (ms <= 0) return 'soon';
  const h = Math.round(ms / (60 * 60 * 1000));
  if (h >= 2) return `in about ${h} hours`;
  const m = Math.max(1, Math.round(ms / (60 * 1000)));
  return `in ${m} minute${m === 1 ? '' : 's'}`;
}

/**
 * Schedules a local notification when forecast at the facility looks rough for outdoor play.
 * Uses Open-Meteo (existing weather service) at facility coordinates; optionally skips if
 * expo-location shows the user far from the venue.
 */
export async function scheduleWeatherProactiveForRun(params: {
  runId: string;
  facility: Facility;
  format: string;
  startTime: Date;
}): Promise<string | null> {
  const { runId, facility, format, startTime } = params;
  const now = new Date();
  if (startTime.getTime() <= now.getTime()) return null;
  if (!isFacilityLikelyOutdoor(facility)) return null;

  const userLoc = await getCurrentLocationIfPermitted();
  if (userLoc) {
    const distMi = calculateDistance(
      userLoc.coords.latitude,
      userLoc.coords.longitude,
      facility.latitude,
      facility.longitude
    );
    if (distMi > MAX_DISTANCE_MI_FOR_WEATHER_NUDGE) {
      return null;
    }
  }

  let alertResult: Awaited<ReturnType<typeof checkRunWeather>>;
  try {
    alertResult = await checkRunWeather({
      lat: facility.latitude,
      lon: facility.longitude,
      runTime: startTime.toISOString(),
    });
  } catch (e) {
    if (__DEV__) console.warn('scheduleWeatherProactiveForRun: weather fetch failed', e);
    return null;
  }

  if (!alertResult.alert) return null;

  const twoHoursBefore = new Date(
    startTime.getTime() - WEATHER_ALERT_HOURS_BEFORE * 60 * 60 * 1000
  );
  let fireDate: Date;
  if (twoHoursBefore.getTime() > now.getTime()) {
    fireDate = twoHoursBefore;
  } else {
    fireDate = new Date(now.getTime() + 12_000);
  }

  const venue = facility.name || 'your venue';
  const body = `Weather looks rough for your outdoor ${format} at ${venue} ${formatStartsIn(
    startTime
  )}. ${alertResult.alert.message} Consider an indoor backup or rescheduling.`;

  try {
    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Weather heads-up for your run',
        body,
        data: {
          runId,
          type: 'proactive_weather',
          facilityId: facility.id,
          proactiveKind: 'weather',
        },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
      },
    });
    return identifier;
  } catch (e) {
    console.error('scheduleWeatherProactiveForRun:', e);
    return null;
  }
}

export async function syncProactiveAlertsForJoinedRun(params: {
  runId: string;
  facility: Facility | null | undefined;
  format: string;
  startTime: Date;
}): Promise<void> {
  const { runId, facility, format, startTime } = params;
  if (!facility || typeof facility.latitude !== 'number' || typeof facility.longitude !== 'number') {
    return;
  }
  try {
    await scheduleWeatherProactiveForRun({ runId, facility, format, startTime });
  } catch (e) {
    if (__DEV__) console.warn('syncProactiveAlertsForJoinedRun', e);
  }
}

/**
 * Immediate local alert when a waitlisted user should know a spot may be available.
 */
export async function notifyWaitlistSpotOpenedLocal(params: {
  runId: string;
  facilityName: string;
  format: string;
}): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'A spot opened up!',
        body: `A spot just opened in the ${params.format} at ${params.facilityName}. Open PullUp to claim it.`,
        data: {
          runId: params.runId,
          type: 'waitlist_spot_opened',
          proactiveKind: 'spot_open',
        },
        sound: true,
      },
      trigger: null,
    });
  } catch (e) {
    console.error('notifyWaitlistSpotOpenedLocal:', e);
  }
}
