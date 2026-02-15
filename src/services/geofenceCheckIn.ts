import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';
import { calculateDistance } from '../utils/distance';

const CHECK_IN_RADIUS_MILES = 0.1; // ~160 meters
const CHECK_WINDOW_BEFORE_MINUTES = 30;
const CHECK_WINDOW_AFTER_MINUTES = 60;

interface UpcomingRun {
  id: string;
  start_time: string;
  facility_latitude: number;
  facility_longitude: number;
  facility_name: string;
  already_checked_in: boolean;
}

/**
 * Get the user's upcoming runs (within check-in window) that haven't been checked in yet
 */
async function getCheckableRuns(userId: string): Promise<UpcomingRun[]> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - CHECK_WINDOW_AFTER_MINUTES * 60 * 1000);
  const windowEnd = new Date(now.getTime() + CHECK_WINDOW_BEFORE_MINUTES * 60 * 1000);

  const { data, error } = await supabase
    .from('run_participants')
    .select(`
      checked_in,
      run:runs(
        id,
        start_time,
        status,
        facility:facilities(latitude, longitude, name)
      )
    `)
    .eq('user_id', userId)
    .eq('checked_in', false);

  if (error || !data) return [];

  return data
    .filter((p: any) => {
      if (!p.run || !p.run.facility) return false;
      if (p.run.status === 'cancelled') return false;
      const startTime = new Date(p.run.start_time);
      return startTime >= windowStart && startTime <= windowEnd;
    })
    .map((p: any) => ({
      id: p.run.id,
      start_time: p.run.start_time,
      facility_latitude: p.run.facility.latitude,
      facility_longitude: p.run.facility.longitude,
      facility_name: p.run.facility.name,
      already_checked_in: p.checked_in,
    }));
}

/**
 * Perform the actual check-in
 */
async function performCheckIn(userId: string, runId: string): Promise<boolean> {
  const { error } = await supabase
    .from('run_participants')
    .update({ checked_in: true })
    .eq('user_id', userId)
    .eq('run_id', runId);

  return !error;
}

/**
 * Send a local notification prompting the user to check in
 */
async function sendCheckInNotification(facilityName: string, runId: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'You\'re at the game!',
      body: `Looks like you arrived at ${facilityName}. Tap to check in.`,
      data: { type: 'geofence_checkin', runId },
      sound: true,
    },
    trigger: null, // Send immediately
  });
}

/**
 * Check if user is near any of their upcoming runs and either auto-check-in
 * or prompt them. Call this periodically or from location updates.
 */
export async function checkProximityAndNotify(userId: string): Promise<{
  autoCheckedIn: string[];
  notified: string[];
}> {
  const result = { autoCheckedIn: [] as string[], notified: [] as string[] };

  try {
    // Get current location
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return result;

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    const checkableRuns = await getCheckableRuns(userId);

    for (const run of checkableRuns) {
      const distance = calculateDistance(
        location.coords.latitude,
        location.coords.longitude,
        run.facility_latitude,
        run.facility_longitude
      );

      if (distance <= CHECK_IN_RADIUS_MILES) {
        // Auto check-in
        const success = await performCheckIn(userId, run.id);
        if (success) {
          result.autoCheckedIn.push(run.id);
          await sendCheckInNotification(run.facility_name, run.id);
        }
      } else if (distance <= CHECK_IN_RADIUS_MILES * 3) {
        // Close but not quite -- send a notification
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Almost there!',
            body: `You're near ${run.facility_name}. Don't forget to check in when you arrive.`,
            data: { type: 'nearby_reminder', runId: run.id },
            sound: false,
          },
          trigger: null,
        });
        result.notified.push(run.id);
      }
    }
  } catch (error) {
    console.error('Error in geofence check-in:', error);
  }

  return result;
}

/**
 * Start background proximity checking.
 * This sets up a recurring location check.
 */
export async function startProximityMonitoring(userId: string): Promise<void> {
  const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
  if (fgStatus !== 'granted') {
    console.warn('Location permission not granted for proximity monitoring');
    return;
  }

  // Check immediately
  await checkProximityAndNotify(userId);
}

/**
 * Request location permissions needed for geofencing
 */
export async function requestGeofencePermissions(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}
