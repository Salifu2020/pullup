import { supabase } from './supabase';

export interface NotificationPrefs {
  run_starting: boolean;
  participant_joined: boolean;
  run_cancelled: boolean;
  check_in_success: boolean;
  run_full: boolean;
  almost_full: boolean;
  comment_reply: boolean;
  weather_alert: boolean;
  friend_hosted_run: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  run_starting: true,
  participant_joined: true,
  run_cancelled: true,
  check_in_success: true,
  run_full: true,
  almost_full: true,
  comment_reply: true,
  weather_alert: true,
  friend_hosted_run: true,
};

export async function getNotificationPrefs(
  userId: string
): Promise<NotificationPrefs> {
  const { data, error } = await supabase
    .from('user_notification_preferences')
    .select(
      'run_starting, participant_joined, run_cancelled, check_in_success, run_full, almost_full, comment_reply, weather_alert, friend_hosted_run'
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_NOTIFICATION_PREFS;
  }

  return { ...DEFAULT_NOTIFICATION_PREFS, ...(data as NotificationPrefs) };
}

export async function upsertNotificationPrefs(
  userId: string,
  prefs: NotificationPrefs
): Promise<boolean> {
  const { error } = await supabase
    .from('user_notification_preferences')
    .upsert({ user_id: userId, ...prefs }, { onConflict: 'user_id' });
  if (error) {
    console.error('upsertNotificationPrefs', error);
    return false;
  }
  return true;
}
