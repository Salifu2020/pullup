import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

let categoryConfigured = false;
let androidChannelConfigured = false;

/**
 * Expo Push requires a project ID. Uses EXPO_PUBLIC_PROJECT_ID, then falls back to
 * app.json `expo.extra.eas.projectId` (present after EAS init).
 */
export function getExpoProjectId(): string | undefined {
  const fromEnv = process.env.EXPO_PUBLIC_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: string } }
    | undefined;
  const fromConfig = extra?.eas?.projectId?.trim();
  return fromConfig || undefined;
}

async function ensureDefaultAndroidChannel() {
  if (Platform.OS !== 'android' || androidChannelConfigured) return;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#1B7A42',
      sound: 'default',
    });
    androidChannelConfigured = true;
  } catch (e) {
    console.error('Error setting Android notification channel:', e);
  }
}

async function ensureRunReminderCategory() {
  if (categoryConfigured) return;
  try {
    await Notifications.setNotificationCategoryAsync('RUN_REMINDER', [
      {
        identifier: 'OPEN_RUN',
        buttonTitle: 'Open',
        options: { opensAppToForeground: true },
      },
      {
        identifier: 'SNOOZE_10',
        buttonTitle: 'Snooze 10m',
        options: { opensAppToForeground: false },
      },
    ]);
    categoryConfigured = true;
  } catch (e) {
    console.error('Error setting notification category:', e);
  }
}

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Request notification permissions
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus === 'granted') {
      await ensureDefaultAndroidChannel();
    }

    return finalStatus === 'granted';
  } catch (error) {
    console.error('Error requesting notification permissions:', error);
    return false;
  }
}

/**
 * Get device push token
 */
export async function getDeviceToken(): Promise<string | null> {
  try {
    // Expo Go has limitations for remote push tokens; we only use local notifications for now.
    if (Constants.appOwnership === 'expo') {
      console.log('Expo Go detected — skipping remote push token registration.');
      return null;
    }

    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) {
      console.log('Notification permissions not granted');
      return null;
    }

    const projectId = getExpoProjectId();
    if (!projectId) {
      console.log(
        'Missing Expo project ID for push — set EXPO_PUBLIC_PROJECT_ID or expo.extra.eas.projectId in app.json.'
      );
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId,
    });

    return tokenData.data;
  } catch (error) {
    console.error('Error getting push token:', error);
    return null;
  }
}

/**
 * Get platform name
 */
export function getPlatform(): 'ios' | 'android' | 'web' {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

/**
 * Register device token in Supabase
 */
export async function registerDeviceToken(token: string, userId: string): Promise<boolean> {
  try {
    const platform = getPlatform();

    // Check if token already exists
    const { data: existing } = await supabase
      .from('device_tokens')
      .select('id, enabled')
      .eq('token', token)
      .maybeSingle();

    if (existing) {
      // Update existing token (enable it and update user_id if changed)
      const { error } = await supabase
        .from('device_tokens')
        .update({
          user_id: userId,
          enabled: true,
          platform,
        })
        .eq('id', existing.id);

      if (error) throw error;
      return true;
    }

    // Insert new token
    const { error } = await supabase.from('device_tokens').insert({
      user_id: userId,
      token,
      platform,
      enabled: true,
    });

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error registering device token:', error);
    return false;
  }
}

/**
 * Unregister device token (disable it)
 */
export async function unregisterDeviceToken(token: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('device_tokens')
      .update({ enabled: false })
      .eq('token', token);

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error unregistering device token:', error);
    return false;
  }
}

/**
 * Schedule a single local reminder for a run (minutesBefore start)
 */
export async function scheduleRunReminderNotification(
  runId: string,
  runTitle: string,
  startTime: Date,
  minutesBefore: number
): Promise<string | null> {
  try {
    await ensureRunReminderCategory();
    const minutes = Math.max(1, Math.min(1440, Math.round(minutesBefore)));
    const notificationTime = new Date(startTime.getTime() - minutes * 60 * 1000);
    const now = new Date();

    // Don't schedule if notification time is in the past
    if (notificationTime <= now) {
      return null;
    }

    const secondsUntilNotification = Math.floor((notificationTime.getTime() - now.getTime()) / 1000);

    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Run Starting Soon!',
        body: `${runTitle} starts in ${minutes} minute${minutes === 1 ? '' : 's'}`,
        data: { runId, type: 'run_starting', minutesBefore: minutes, runTitle },
        categoryIdentifier: 'RUN_REMINDER',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: secondsUntilNotification,
      },
    });

    return identifier;
  } catch (error) {
    console.error('Error scheduling notification:', error);
    return null;
  }
}

/**
 * Schedule multiple reminders for a run.
 */
export async function scheduleRunReminderNotifications(
  runId: string,
  runTitle: string,
  startTime: Date,
  minutesBeforeList: number[]
): Promise<string[]> {
  const ids: string[] = [];
  for (const m of minutesBeforeList) {
    const id = await scheduleRunReminderNotification(runId, runTitle, startTime, m);
    if (id) ids.push(id);
  }
  return ids;
}

export async function scheduleSnoozeNotification(params: {
  runId: string;
  runTitle: string;
  snoozeMinutes?: number;
}): Promise<string | null> {
  try {
    await ensureRunReminderCategory();
    const minutes = Math.max(1, Math.min(120, Math.round(params.snoozeMinutes ?? 10)));
    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Snoozed Reminder',
        body: `${params.runTitle} starts soon`,
        data: { runId: params.runId, type: 'run_starting', snoozed: true, runTitle: params.runTitle },
        categoryIdentifier: 'RUN_REMINDER',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: minutes * 60,
      },
    });
    return identifier;
  } catch (error) {
    console.error('Error scheduling snooze notification:', error);
    return null;
  }
}

// Backwards-compat wrapper (15 min)
export async function scheduleRunStartNotification(
  runId: string,
  runTitle: string,
  startTime: Date
): Promise<string | null> {
  return scheduleRunReminderNotification(runId, runTitle, startTime, 15);
}

/**
 * Cancel scheduled notification
 */
export async function cancelScheduledNotification(identifier: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch (error) {
    console.error('Error cancelling notification:', error);
  }
}

/**
 * Cancel all scheduled notifications for a run
 */
export async function cancelAllRunNotifications(runId: string): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notification of scheduled) {
      if (notification.content.data?.runId === runId) {
        await Notifications.cancelScheduledNotificationAsync(notification.identifier);
      }
    }
  } catch (error) {
    console.error('Error cancelling run notifications:', error);
  }
}
