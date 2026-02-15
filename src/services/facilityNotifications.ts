import { supabase } from './supabase';
import * as Notifications from 'expo-notifications';
import { Facility } from '../types';

/**
 * Facility Notifications Service
 * Handles notification preferences for favorite facilities
 */

export interface FacilityNotificationPreferences {
  id: string;
  user_id: string;
  facility_id: string;
  notify_new_runs: boolean;
  notify_run_starting: boolean;
  notify_spots_available: boolean;
  created_at: string;
  updated_at: string;
  facility?: Facility;
}

// ============================================================================
// Notification Preferences Management
// ============================================================================

/**
 * Get notification preferences for a user's favorite facility
 */
export async function getFacilityNotificationPrefs(
  userId: string,
  facilityId: string
): Promise<FacilityNotificationPreferences | null> {
  const { data, error } = await supabase
    .from('facility_notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .eq('facility_id', facilityId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching facility notification prefs:', error);
    return null;
  }

  return data as FacilityNotificationPreferences | null;
}

/**
 * Get all notification preferences for a user
 */
export async function getAllFacilityNotificationPrefs(
  userId: string
): Promise<FacilityNotificationPreferences[]> {
  const { data, error } = await supabase
    .from('facility_notification_preferences')
    .select(`
      *,
      facility:facilities(*)
    `)
    .eq('user_id', userId);

  if (error) {
    console.error('Error fetching all facility notification prefs:', error);
    return [];
  }

  return (data || []) as FacilityNotificationPreferences[];
}

/**
 * Enable notifications for a facility (creates or updates preferences)
 */
export async function enableFacilityNotifications(
  userId: string,
  facilityId: string,
  options?: {
    notifyNewRuns?: boolean;
    notifyRunStarting?: boolean;
    notifySpotsAvailable?: boolean;
  }
): Promise<boolean> {
  const { notifyNewRuns = true, notifyRunStarting = true, notifySpotsAvailable = true } = options || {};

  const { error } = await supabase
    .from('facility_notification_preferences')
    .upsert(
      {
        user_id: userId,
        facility_id: facilityId,
        notify_new_runs: notifyNewRuns,
        notify_run_starting: notifyRunStarting,
        notify_spots_available: notifySpotsAvailable,
      },
      { onConflict: 'user_id,facility_id' }
    );

  if (error) {
    console.error('Error enabling facility notifications:', error);
    return false;
  }

  return true;
}

/**
 * Update notification preferences for a facility
 */
export async function updateFacilityNotificationPrefs(
  userId: string,
  facilityId: string,
  updates: {
    notifyNewRuns?: boolean;
    notifyRunStarting?: boolean;
    notifySpotsAvailable?: boolean;
  }
): Promise<boolean> {
  const updateData: any = {};
  if (updates.notifyNewRuns !== undefined) updateData.notify_new_runs = updates.notifyNewRuns;
  if (updates.notifyRunStarting !== undefined) updateData.notify_run_starting = updates.notifyRunStarting;
  if (updates.notifySpotsAvailable !== undefined) updateData.notify_spots_available = updates.notifySpotsAvailable;

  const { error } = await supabase
    .from('facility_notification_preferences')
    .update(updateData)
    .eq('user_id', userId)
    .eq('facility_id', facilityId);

  if (error) {
    console.error('Error updating facility notification prefs:', error);
    return false;
  }

  return true;
}

/**
 * Disable all notifications for a facility
 */
export async function disableFacilityNotifications(
  userId: string,
  facilityId: string
): Promise<boolean> {
  const { error } = await supabase
    .from('facility_notification_preferences')
    .delete()
    .eq('user_id', userId)
    .eq('facility_id', facilityId);

  if (error) {
    console.error('Error disabling facility notifications:', error);
    return false;
  }

  return true;
}

/**
 * Check if notifications are enabled for a facility
 */
export async function areFacilityNotificationsEnabled(
  userId: string,
  facilityId: string
): Promise<boolean> {
  const prefs = await getFacilityNotificationPrefs(userId, facilityId);
  return prefs !== null;
}

// ============================================================================
// Auto-Enable on Favorite
// ============================================================================

/**
 * Auto-enable notifications when a facility is favorited
 * Call this from the favorite toggle function
 */
export async function onFacilityFavorited(
  userId: string,
  facilityId: string
): Promise<void> {
  // Enable notifications with default settings when favorited
  await enableFacilityNotifications(userId, facilityId, {
    notifyNewRuns: true,
    notifyRunStarting: false, // Only notify for new runs by default
    notifySpotsAvailable: false,
  });
}

/**
 * Disable notifications when a facility is unfavorited
 * Call this from the favorite toggle function
 */
export async function onFacilityUnfavorited(
  userId: string,
  facilityId: string
): Promise<void> {
  await disableFacilityNotifications(userId, facilityId);
}

// ============================================================================
// Send Notifications
// ============================================================================

/**
 * Schedule a local notification for a new run at a favorited facility
 */
export async function sendNewRunNotification(
  facilityName: string,
  runFormat: string,
  runStartTime: Date,
  runId: string
): Promise<string | null> {
  try {
    const startTimeStr = runStartTime.toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: `New Run at ${facilityName}!`,
        body: `A ${runFormat} game was just posted for ${startTimeStr}`,
        data: { runId, type: 'new_run_at_favorite', facilityName },
        sound: true,
      },
      trigger: null, // Send immediately
    });

    return identifier;
  } catch (error) {
    console.error('Error sending new run notification:', error);
    return null;
  }
}

/**
 * Log that a notification was sent (to prevent duplicates)
 */
export async function logNotificationSent(
  userId: string,
  facilityId: string,
  runId: string,
  notificationType: 'new_run' | 'run_starting' | 'spots_available'
): Promise<void> {
  try {
    await supabase.from('facility_notifications_log').insert({
      user_id: userId,
      facility_id: facilityId,
      run_id: runId,
      notification_type: notificationType,
    });
  } catch (error) {
    console.error('Error logging notification:', error);
  }
}

/**
 * Check if a notification was already sent
 */
export async function wasNotificationSent(
  userId: string,
  runId: string,
  notificationType: 'new_run' | 'run_starting' | 'spots_available'
): Promise<boolean> {
  const { data, error } = await supabase
    .from('facility_notifications_log')
    .select('id')
    .eq('user_id', userId)
    .eq('run_id', runId)
    .eq('notification_type', notificationType)
    .maybeSingle();

  if (error) {
    console.error('Error checking notification log:', error);
    return false;
  }

  return data !== null;
}

// ============================================================================
// Get Users to Notify
// ============================================================================

/**
 * Get users who should be notified about a new run at a facility
 * This uses the SQL function for efficiency
 */
export async function getUsersToNotifyForRun(
  facilityId: string,
  runId: string
): Promise<{ userId: string; notifyNewRuns: boolean }[]> {
  const { data, error } = await supabase.rpc('get_users_to_notify_for_facility_run', {
    p_facility_id: facilityId,
    p_run_id: runId,
  });

  if (error) {
    console.error('Error getting users to notify:', error);
    return [];
  }

  return (data || []).map((row: any) => ({
    userId: row.user_id,
    notifyNewRuns: row.notify_new_runs,
  }));
}
