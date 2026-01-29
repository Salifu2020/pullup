import { supabase } from './supabase';
import { Run, Facility } from '../types';

export interface UserStatistics {
  totalRuns: number;
  upcomingRuns: number;
  pastRuns: number;
  completedRuns: number;
  cancelledRuns: number;
  checkIns: number;
  attendanceRate: number; // Percentage of runs checked in
  favoriteFacilities: Array<{ facility: Facility; count: number }>;
  sportTypeStats: Array<{ sportType: string; count: number }>;
  mostPlayedTimes: Array<{ hour: number; count: number }>;
  currentStreak: number; // Consecutive weeks with at least one run
  longestStreak: number;
  totalWeeksPlayed: number;
  averageRunsPerWeek: number;
}

export interface RunHistoryItem extends Run {
  participantCheckedIn?: boolean;
  participantJoinedAt?: string;
  facility?: Facility;
}

/**
 * Get comprehensive user statistics
 */
export async function getUserStatistics(userId: string): Promise<UserStatistics> {
  try {
    const now = new Date().toISOString();

    // Fetch all runs the user has joined
    const { data: allParticipations, error } = await supabase
      .from('run_participants')
      .select(`
        checked_in,
        joined_at,
        run:runs(
          id,
          start_time,
          status,
          facility_id,
          facility:facilities(
            id,
            name,
            sport_type,
            latitude,
            longitude,
            address,
            image_url,
            created_at
          )
        )
      `)
      .eq('user_id', userId)
      .order('joined_at', { ascending: false });

    if (error) throw error;

    const participations = (allParticipations || []) as any[];
    const runs = participations
      .filter((p) => p.run)
      .map((p) => ({
        ...p.run,
        participantCheckedIn: p.checked_in,
        participantJoinedAt: p.joined_at,
      }));

    // Basic counts
    const totalRuns = runs.length;
    const checkIns = runs.filter((r) => r.participantCheckedIn).length;
    const attendanceRate = totalRuns > 0 ? (checkIns / totalRuns) * 100 : 0;

    // Categorize runs
    const upcomingRuns = runs.filter(
      (r) => new Date(r.start_time) > new Date(now) && r.status !== 'cancelled'
    );
    const pastRuns = runs.filter((r) => new Date(r.start_time) <= new Date(now));
    const completedRuns = runs.filter((r) => r.status === 'completed');
    const cancelledRuns = runs.filter((r) => r.status === 'cancelled');

    // Favorite facilities (most played at)
    const facilityCounts = new Map<string, { facility: Facility; count: number }>();
    runs.forEach((run) => {
      if (run.facility) {
        const existing = facilityCounts.get(run.facility.id);
        if (existing) {
          existing.count++;
        } else {
          facilityCounts.set(run.facility.id, { facility: run.facility, count: 1 });
        }
      }
    });
    const favoriteFacilities = Array.from(facilityCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Sport type statistics
    const sportCounts = new Map<string, number>();
    runs.forEach((run) => {
      if (run.facility?.sport_type) {
        sportCounts.set(
          run.facility.sport_type,
          (sportCounts.get(run.facility.sport_type) || 0) + 1
        );
      }
    });
    const sportTypeStats = Array.from(sportCounts.entries())
      .map(([sportType, count]) => ({ sportType, count }))
      .sort((a, b) => b.count - a.count);

    // Most played times (hour of day)
    const hourCounts = new Map<number, number>();
    runs.forEach((run) => {
      const hour = new Date(run.start_time).getHours();
      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
    });
    const mostPlayedTimes = Array.from(hourCounts.entries())
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Calculate streaks
    const { currentStreak, longestStreak, totalWeeksPlayed } = calculateStreaks(runs);
    const averageRunsPerWeek = totalWeeksPlayed > 0 ? totalRuns / totalWeeksPlayed : 0;

    return {
      totalRuns,
      upcomingRuns: upcomingRuns.length,
      pastRuns: pastRuns.length,
      completedRuns: completedRuns.length,
      cancelledRuns: cancelledRuns.length,
      checkIns,
      attendanceRate: Math.round(attendanceRate * 10) / 10, // Round to 1 decimal
      favoriteFacilities,
      sportTypeStats,
      mostPlayedTimes,
      currentStreak,
      longestStreak,
      totalWeeksPlayed,
      averageRunsPerWeek: Math.round(averageRunsPerWeek * 10) / 10,
    };
  } catch (error: any) {
    console.error('Error fetching user statistics:', error);
    throw error;
  }
}

/**
 * Get user's run history with filters
 */
export async function getUserRunHistory(
  userId: string,
  filters?: {
    status?: 'all' | 'upcoming' | 'past' | 'completed' | 'cancelled';
    sportType?: string;
    facilityId?: string;
    limit?: number;
  }
): Promise<RunHistoryItem[]> {
  try {
    let query = supabase
      .from('run_participants')
      .select(`
        checked_in,
        joined_at,
        run:runs(
          id,
          facility_id,
          start_time,
          format,
          max_players,
          created_by,
          status,
          skill_level,
          template_id,
          created_at,
          facility:facilities(*),
          participants:run_participants(id, user_id, checked_in)
        )
      `)
      .eq('user_id', userId)
      .order('joined_at', { ascending: false });

    if (filters?.limit) {
      query = query.limit(filters.limit);
    }

    const { data, error } = await query;
    if (error) throw error;

    const participations = (data || []) as any[];
    let runs = participations
      .filter((p) => p.run)
      .map((p) => ({
        ...p.run,
        participantCheckedIn: p.checked_in,
        participantJoinedAt: p.joined_at,
      })) as RunHistoryItem[];

    // Apply filters
    const now = new Date();
    if (filters?.status && filters.status !== 'all') {
      runs = runs.filter((run) => {
        const runDate = new Date(run.start_time);
        switch (filters.status) {
          case 'upcoming':
            return runDate > now && run.status !== 'cancelled';
          case 'past':
            return runDate <= now;
          case 'completed':
            return run.status === 'completed';
          case 'cancelled':
            return run.status === 'cancelled';
          default:
            return true;
        }
      });
    }

    if (filters?.sportType) {
      runs = runs.filter((run) => run.facility?.sport_type === filters.sportType);
    }

    if (filters?.facilityId) {
      runs = runs.filter((run) => run.facility_id === filters.facilityId);
    }

    return runs;
  } catch (error: any) {
    console.error('Error fetching run history:', error);
    throw error;
  }
}

/**
 * Calculate streaks (consecutive weeks with at least one run)
 */
function calculateStreaks(runs: any[]): {
  currentStreak: number;
  longestStreak: number;
  totalWeeksPlayed: number;
} {
  if (runs.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalWeeksPlayed: 0 };
  }

  // Get unique weeks (year-week combinations)
  const weekSet = new Set<string>();
  runs.forEach((run) => {
    const date = new Date(run.start_time);
    const year = date.getFullYear();
    const week = getWeekNumber(date);
    weekSet.add(`${year}-W${week}`);
  });

  const weeks = Array.from(weekSet)
    .map((w) => {
      const [year, week] = w.split('-W');
      return { year: parseInt(year), week: parseInt(week), key: w };
    })
    .sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.week - a.week;
    });

  const totalWeeksPlayed = weeks.length;

  // Calculate current streak (from most recent week)
  let currentStreak = 0;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentWeek = getWeekNumber(now);

  for (let i = 0; i < weeks.length; i++) {
    const week = weeks[i];
    const expectedYear = currentYear - Math.floor((currentWeek - week.week) / 52);
    const expectedWeek = currentWeek - i;

    if (week.year === expectedYear && week.week === expectedWeek) {
      currentStreak++;
    } else {
      break;
    }
  }

  // Calculate longest streak
  let longestStreak = 1;
  let tempStreak = 1;

  for (let i = 1; i < weeks.length; i++) {
    const prev = weeks[i - 1];
    const curr = weeks[i];

    // Check if consecutive weeks
    const weeksDiff = (prev.year - curr.year) * 52 + (prev.week - curr.week);
    if (weeksDiff === 1) {
      tempStreak++;
      longestStreak = Math.max(longestStreak, tempStreak);
    } else {
      tempStreak = 1;
    }
  }

  return { currentStreak, longestStreak, totalWeeksPlayed };
}

/**
 * Get week number of the year (1-53)
 */
function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Format hour for display
 */
export function formatHour(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}
