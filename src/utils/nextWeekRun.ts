import { supabase } from '../services/supabase';

/** Same weekday/time, seven days out. If that instant is already past, tomorrow at the original clock time. */
export function nextWeekStartFrom(startTimeIso: string): Date {
  const originalStart = new Date(startTimeIso);
  const nextWeek = new Date(originalStart);
  nextWeek.setDate(nextWeek.getDate() + 7);
  if (nextWeek > new Date()) return nextWeek;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(originalStart.getHours(), originalStart.getMinutes(), 0, 0);
  return tomorrow;
}

export function formatNextWeekLabel(startTimeIso: string): string {
  const d = nextWeekStartFrom(startTimeIso);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

/** Active/full run at the same facility within ±30 minutes of the proposed start. */
export async function findRunNearFacilityTime(
  facilityId: string,
  at: Date
): Promise<string | null> {
  const windowStart = new Date(at.getTime() - 30 * 60 * 1000);
  const windowEnd = new Date(at.getTime() + 30 * 60 * 1000);
  const { data, error } = await supabase
    .from('runs')
    .select('id')
    .eq('facility_id', facilityId)
    .in('status', ['active', 'full'])
    .gte('start_time', windowStart.toISOString())
    .lte('start_time', windowEnd.toISOString())
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn('findRunNearFacilityTime:', error.message);
    return null;
  }
  return data?.id ?? null;
}
