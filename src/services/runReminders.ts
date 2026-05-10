import { supabase } from './supabase';
import { cancelAllRunNotifications, scheduleRunReminderNotifications } from './notifications';
import { syncProactiveAlertsForJoinedRun } from './proactiveNotifications';
import { Facility } from '../types';
import { DEFAULT_REMINDER_MINUTES } from '../constants/reminders';

export { DEFAULT_REMINDER_MINUTES };

export async function getUserReminderMinutes(userId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from('users')
    .select('reminder_minutes')
    .eq('id', userId)
    .single();

  if (error) throw error;
  const arr = (data as any)?.reminder_minutes as number[] | null | undefined;
  if (!arr || arr.length === 0) return DEFAULT_REMINDER_MINUTES;
  // Normalize & sort desc (e.g., 60,30,15)
  const normalized = Array.from(new Set(arr.map((n) => Math.max(1, Math.min(1440, Math.round(n))))));
  normalized.sort((a, b) => b - a);
  return normalized;
}

export async function updateUserReminderMinutes(userId: string, minutes: number[]): Promise<void> {
  const normalized = Array.from(new Set(minutes.map((n) => Math.max(1, Math.min(1440, Math.round(n))))));
  normalized.sort((a, b) => b - a);
  const { error } = await supabase
    .from('users')
    .update({ reminder_minutes: normalized.length ? normalized : DEFAULT_REMINDER_MINUTES })
    .eq('id', userId);
  if (error) throw error;
}

export async function getRunReminderMinutes(userId: string, runId: string): Promise<number[]> {
  // If user set per-run override, use it. Otherwise fall back to user preference.
  const { data, error } = await supabase
    .from('run_participants')
    .select('reminder_minutes_override')
    .eq('run_id', runId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  const override = (data as any)?.reminder_minutes_override as number[] | null | undefined;
  if (override && override.length > 0) {
    const normalized = Array.from(
      new Set(override.map((n) => Math.max(1, Math.min(1440, Math.round(n)))))
    );
    normalized.sort((a, b) => b - a);
    return normalized;
  }
  return getUserReminderMinutes(userId);
}

export async function updateRunReminderOverride(params: {
  userId: string;
  runId: string;
  minutesOverride: number[] | null; // null = use default
}): Promise<void> {
  const normalized =
    params.minutesOverride && params.minutesOverride.length > 0
      ? Array.from(
          new Set(
            params.minutesOverride.map((n) => Math.max(1, Math.min(1440, Math.round(n))))
          )
        ).sort((a, b) => b - a)
      : null;

  const { error } = await supabase
    .from('run_participants')
    .update({ reminder_minutes_override: normalized })
    .eq('run_id', params.runId)
    .eq('user_id', params.userId);
  if (error) throw error;
}

export async function rescheduleUpcomingRunReminders(userId: string): Promise<void> {
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('run_participants')
    .select(
      `
      reminder_minutes_override,
      run:runs(
        id,
        start_time,
        format,
        status,
        facility:facilities(name)
      )
    `
    )
    .eq('user_id', userId);

  if (error) throw error;

  const rows = (data || []) as any[];
  const runs = rows
    .map((x: any) => ({ run: x.run, override: x.reminder_minutes_override }))
    .filter(Boolean)
    .filter(
      (x: any) =>
        x.run &&
        x.run.status !== 'cancelled' &&
        new Date(x.run.start_time).toISOString() > nowIso
    );

  for (const x of runs) {
    const r = x.run;
    const minutes =
      x.override && Array.isArray(x.override) && x.override.length > 0
        ? x.override
        : await getUserReminderMinutes(userId);
    const title = `${r.facility?.name || 'PullUp'} - ${r.format}`;
    await cancelAllRunNotifications(r.id);
    await scheduleRunReminderNotifications(r.id, title, new Date(r.start_time), minutes);
    const fac = r.facility as Facility | undefined;
    if (fac) {
      await syncProactiveAlertsForJoinedRun({
        runId: r.id,
        facility: fac,
        format: r.format,
        startTime: new Date(r.start_time),
      });
    }
  }
}

