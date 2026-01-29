import { supabase } from './supabase';
import { 
  checkRunWeather, 
  WeatherAtTime, 
  WeatherAlert,
  WeatherAlertType,
  WeatherSeverity,
} from './weather';
import { createNotification } from './inAppNotifications';
import { RainCheckAlert, RainCheckPreferences, Run, Facility } from '../types';

// Default preferences
const DEFAULT_PREFERENCES: Omit<RainCheckPreferences, 'id' | 'user_id' | 'created_at' | 'updated_at'> = {
  enabled: true,
  min_precipitation_threshold: 50,
  alert_hours_before: 24,
  alert_on_rain: true,
  alert_on_snow: true,
  alert_on_thunderstorm: true,
  alert_on_freezing: true,
};

/**
 * Get user's rain check preferences
 */
export async function getRainCheckPreferences(userId: string): Promise<RainCheckPreferences> {
  const { data, error } = await supabase
    .from('rain_check_preferences')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Error fetching rain check preferences:', error);
    throw error;
  }

  // Return defaults if no preferences found
  if (!data) {
    return {
      id: '',
      user_id: userId,
      ...DEFAULT_PREFERENCES,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  return data as RainCheckPreferences;
}

/**
 * Update user's rain check preferences
 */
export async function updateRainCheckPreferences(
  userId: string,
  preferences: Partial<Omit<RainCheckPreferences, 'id' | 'user_id' | 'created_at' | 'updated_at'>>
): Promise<RainCheckPreferences> {
  const { data, error } = await supabase
    .from('rain_check_preferences')
    .upsert({
      user_id: userId,
      ...preferences,
    }, {
      onConflict: 'user_id',
    })
    .select()
    .single();

  if (error) {
    console.error('Error updating rain check preferences:', error);
    throw error;
  }

  return data as RainCheckPreferences;
}

/**
 * Check if an alert has already been sent for a run
 */
export async function hasAlertBeenSent(
  runId: string,
  userId: string,
  alertType: WeatherAlertType
): Promise<boolean> {
  const { data, error } = await supabase
    .from('rain_check_alerts')
    .select('id')
    .eq('run_id', runId)
    .eq('user_id', userId)
    .eq('alert_type', alertType)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Error checking alert status:', error);
    return false;
  }

  return !!data;
}

/**
 * Record that an alert was sent
 */
export async function recordAlert(
  runId: string,
  userId: string,
  weather: WeatherAtTime,
  alert: WeatherAlert
): Promise<RainCheckAlert | null> {
  const { data, error } = await supabase
    .from('rain_check_alerts')
    .upsert({
      run_id: runId,
      user_id: userId,
      weather_code: weather.weatherCode,
      weather_label: weather.label,
      precipitation_probability: weather.precipitationProbability,
      temperature_f: Math.round(weather.temperatureF),
      alert_type: alert.type,
      severity: alert.severity,
    }, {
      onConflict: 'run_id,user_id,alert_type',
    })
    .select()
    .single();

  if (error) {
    console.error('Error recording alert:', error);
    return null;
  }

  return data as RainCheckAlert;
}

/**
 * Dismiss an alert
 */
export async function dismissAlert(alertId: string): Promise<boolean> {
  const { error } = await supabase
    .from('rain_check_alerts')
    .update({ dismissed_at: new Date().toISOString() })
    .eq('id', alertId);

  if (error) {
    console.error('Error dismissing alert:', error);
    return false;
  }

  return true;
}

/**
 * Get active alerts for a user
 */
export async function getActiveAlerts(userId: string): Promise<RainCheckAlert[]> {
  const { data, error } = await supabase
    .from('rain_check_alerts')
    .select('*')
    .eq('user_id', userId)
    .is('dismissed_at', null)
    .order('sent_at', { ascending: false });

  if (error) {
    console.error('Error fetching alerts:', error);
    return [];
  }

  return (data || []) as RainCheckAlert[];
}

/**
 * Get alert for a specific run
 */
export async function getRunAlert(runId: string, userId: string): Promise<RainCheckAlert | null> {
  const { data, error } = await supabase
    .from('rain_check_alerts')
    .select('*')
    .eq('run_id', runId)
    .eq('user_id', userId)
    .is('dismissed_at', null)
    .order('sent_at', { ascending: false })
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Error fetching run alert:', error);
    return null;
  }

  return data as RainCheckAlert | null;
}

/**
 * Check weather for a run and create alert if needed
 */
export async function checkRunForWeatherAlert(
  run: Run,
  facility: Facility,
  userId: string,
  preferences?: RainCheckPreferences
): Promise<{ weather: WeatherAtTime; alert: WeatherAlert | null; isNew: boolean }> {
  // Get preferences if not provided
  const prefs = preferences || await getRainCheckPreferences(userId);
  
  // Check if alerts are enabled
  if (!prefs.enabled) {
    const weather = await checkRunWeather({
      lat: facility.latitude,
      lon: facility.longitude,
      runTime: run.start_time,
    });
    return { weather: weather.weather, alert: null, isNew: false };
  }
  
  // Check if run is within alert window
  const runTime = new Date(run.start_time);
  const now = new Date();
  const hoursUntilRun = (runTime.getTime() - now.getTime()) / (1000 * 60 * 60);
  
  if (hoursUntilRun > prefs.alert_hours_before || hoursUntilRun < 0) {
    const weather = await checkRunWeather({
      lat: facility.latitude,
      lon: facility.longitude,
      runTime: run.start_time,
    });
    return { weather: weather.weather, alert: null, isNew: false };
  }
  
  // Check weather
  const { weather, alert } = await checkRunWeather({
    lat: facility.latitude,
    lon: facility.longitude,
    runTime: run.start_time,
    precipitationThreshold: prefs.min_precipitation_threshold,
  });
  
  if (!alert) {
    return { weather, alert: null, isNew: false };
  }
  
  // Check if this alert type is enabled in preferences
  const alertTypeEnabled = 
    (alert.type === 'rain' && prefs.alert_on_rain) ||
    (alert.type === 'snow' && prefs.alert_on_snow) ||
    (alert.type === 'thunderstorm' && prefs.alert_on_thunderstorm) ||
    (alert.type === 'freezing' && prefs.alert_on_freezing) ||
    alert.type === 'severe';
  
  if (!alertTypeEnabled) {
    return { weather, alert: null, isNew: false };
  }
  
  // Check if alert was already sent
  const alreadySent = await hasAlertBeenSent(run.id, userId, alert.type);
  
  if (alreadySent) {
    return { weather, alert, isNew: false };
  }
  
  // Record the alert
  await recordAlert(run.id, userId, weather, alert);
  
  return { weather, alert, isNew: true };
}

/**
 * Check all upcoming runs for a user and send alerts
 */
export async function checkUpcomingRunsForWeather(userId: string): Promise<{
  checkedRuns: number;
  alertsSent: number;
}> {
  // Get user preferences
  const preferences = await getRainCheckPreferences(userId);
  
  if (!preferences.enabled) {
    return { checkedRuns: 0, alertsSent: 0 };
  }
  
  // Get user's upcoming runs
  const now = new Date().toISOString();
  const maxTime = new Date(Date.now() + preferences.alert_hours_before * 60 * 60 * 1000).toISOString();
  
  const { data: participations, error } = await supabase
    .from('run_participants')
    .select(`
      run_id,
      runs:run_id (
        id,
        start_time,
        status,
        facility:facility_id (
          id,
          name,
          latitude,
          longitude
        )
      )
    `)
    .eq('user_id', userId);

  if (error) {
    console.error('Error fetching runs for weather check:', error);
    return { checkedRuns: 0, alertsSent: 0 };
  }
  
  let checkedRuns = 0;
  let alertsSent = 0;
  
  for (const participation of participations || []) {
    const run = participation.runs as any;
    if (!run || !run.facility || run.status !== 'active') continue;
    
    // Check if within time window
    const runTime = new Date(run.start_time);
    if (runTime < new Date(now) || runTime > new Date(maxTime)) continue;
    
    checkedRuns++;
    
    try {
      const { alert, isNew } = await checkRunForWeatherAlert(
        run as Run,
        run.facility as Facility,
        userId,
        preferences
      );
      
      if (alert && isNew) {
        // Create in-app notification
        await createNotification(
          userId,
          'weather_alert',
          alert.title,
          `${run.facility.name}: ${alert.message}`,
          { runId: run.id, alertType: alert.type, severity: alert.severity }
        );
        alertsSent++;
      }
    } catch (err) {
      console.error(`Error checking weather for run ${run.id}:`, err);
    }
  }
  
  return { checkedRuns, alertsSent };
}

/**
 * Get severity color for display
 */
export function getSeverityColor(severity: WeatherSeverity): string {
  switch (severity) {
    case 'high': return '#FF3B30';
    case 'medium': return '#FF9500';
    case 'low': return '#FFCC00';
    default: return '#999';
  }
}

/**
 * Get alert type icon
 */
export function getAlertTypeIcon(type: string): string {
  switch (type) {
    case 'thunderstorm': return 'thunderstorm';
    case 'snow': return 'snow';
    case 'freezing': return 'snow';
    case 'rain': return 'rainy';
    default: return 'warning';
  }
}
