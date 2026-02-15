import { supabase } from './supabase';
import { getUserStatistics } from './userStatistics';
import { getFriendsCount } from './userConnections';
import { getPlayerRatingSummary } from './playerRatings';

export interface Achievement {
  id: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  category: string;
  threshold: number;
  display_order: number;
}

export interface UserAchievement {
  id: string;
  user_id: string;
  achievement_id: string;
  earned_at: string;
  achievement?: Achievement;
}

/** Returns true when the error means the table hasn't been created yet. */
function isSchemaNotReady(error: any): boolean {
  if (!error) return false;
  const code = error.code as string | undefined;
  const msg = (error.message ?? '') as string;
  return code === 'PGRST205' || code === 'PGRST204' || msg.includes('schema cache');
}

/**
 * Get all available achievements.
 * Returns an empty array if the table hasn't been created yet.
 */
export async function getAllAchievements(): Promise<Achievement[]> {
  const { data, error } = await supabase
    .from('achievements')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });

  if (error) {
    if (isSchemaNotReady(error)) {
      if (__DEV__) console.warn('Achievements table not found. Run migration 032_achievements.sql.');
      return [];
    }
    throw error;
  }
  return (data || []) as Achievement[];
}

/**
 * Get achievements earned by a user.
 * Returns an empty array if the table hasn't been created yet.
 */
export async function getUserAchievements(userId: string): Promise<UserAchievement[]> {
  const { data, error } = await supabase
    .from('user_achievements')
    .select(`
      *,
      achievement:achievements(*)
    `)
    .eq('user_id', userId)
    .order('earned_at', { ascending: false });

  if (error) {
    if (isSchemaNotReady(error)) return [];
    throw error;
  }
  return (data || []) as UserAchievement[];
}

/**
 * Award an achievement to a user (if not already earned)
 */
async function awardAchievement(userId: string, achievementId: string): Promise<boolean> {
  const { error } = await supabase
    .from('user_achievements')
    .insert({
      user_id: userId,
      achievement_id: achievementId,
    });

  if (error) {
    // Unique constraint violation = already earned
    if (error.code === '23505') return false;
    // Table not created yet
    if (isSchemaNotReady(error)) return false;
    throw error;
  }
  return true;
}

/**
 * Check and award achievements based on current user stats.
 * Returns newly earned achievements.
 */
export async function checkAndAwardAchievements(userId: string): Promise<Achievement[]> {
  const [allAchievements, earnedAchievements, stats, friendsCount, ratingSummary] = await Promise.all([
    getAllAchievements(),
    getUserAchievements(userId),
    getUserStatistics(userId),
    getFriendsCount(userId),
    getPlayerRatingSummary(userId),
  ]);

  const earnedKeys = new Set(earnedAchievements.map((ua) => ua.achievement?.key));
  const newlyEarned: Achievement[] = [];

  // Count runs organized by the user
  let runsOrganized = 0;
  try {
    const { count } = await supabase
      .from('runs')
      .select('id', { count: 'exact', head: true })
      .eq('created_by', userId);
    runsOrganized = count || 0;
  } catch {
    // Non-critical
  }

  // Count unique facilities played at
  let uniqueFacilities = 0;
  try {
    const { data: facilityData } = await supabase
      .from('run_participants')
      .select('run:runs(facility_id)')
      .eq('user_id', userId);

    const facilityIds = new Set(
      (facilityData || [])
        .map((p: any) => p.run?.facility_id)
        .filter(Boolean)
    );
    uniqueFacilities = facilityIds.size;
  } catch {
    // Non-critical
  }

  // Check early bird / night owl
  let hasEarlyBirdGame = false;
  let hasNightOwlGame = false;
  try {
    const { data: timings } = await supabase
      .from('run_participants')
      .select('run:runs(start_time)')
      .eq('user_id', userId)
      .limit(200);

    (timings || []).forEach((t: any) => {
      if (!t.run?.start_time) return;
      const hour = new Date(t.run.start_time).getHours();
      if (hour < 9) hasEarlyBirdGame = true;
      if (hour >= 21) hasNightOwlGame = true;
    });
  } catch {
    // Non-critical
  }

  for (const achievement of allAchievements) {
    if (earnedKeys.has(achievement.key)) continue;

    let shouldAward = false;

    switch (achievement.key) {
      case 'first_game':
        shouldAward = stats.totalRuns >= 1;
        break;
      case 'ten_games':
        shouldAward = stats.totalRuns >= 10;
        break;
      case 'fifty_games':
        shouldAward = stats.totalRuns >= 50;
        break;
      case 'hundred_games':
        shouldAward = stats.totalRuns >= 100;
        break;
      case 'first_organizer':
        shouldAward = runsOrganized >= 1;
        break;
      case 'five_organizer':
        shouldAward = runsOrganized >= 5;
        break;
      case 'twenty_organizer':
        shouldAward = runsOrganized >= 20;
        break;
      case 'social_butterfly':
        shouldAward = friendsCount >= 10;
        break;
      case 'squad_builder':
        shouldAward = friendsCount >= 25;
        break;
      case 'all_star':
        shouldAward = ratingSummary.totalRatings >= 5 && ratingSummary.averageOverall >= 4.5;
        break;
      case 'four_week_streak':
        shouldAward = stats.currentStreak >= 4 || stats.longestStreak >= 4;
        break;
      case 'eight_week_streak':
        shouldAward = stats.currentStreak >= 8 || stats.longestStreak >= 8;
        break;
      case 'explorer':
        shouldAward = uniqueFacilities >= 5;
        break;
      case 'globetrotter':
        shouldAward = uniqueFacilities >= 10;
        break;
      case 'early_bird':
        shouldAward = hasEarlyBirdGame;
        break;
      case 'night_owl':
        shouldAward = hasNightOwlGame;
        break;
      case 'perfect_attendance':
        shouldAward = stats.checkIns >= 10 && stats.attendanceRate >= 100;
        break;
    }

    if (shouldAward) {
      try {
        const awarded = await awardAchievement(userId, achievement.id);
        if (awarded) {
          newlyEarned.push(achievement);
        }
      } catch {
        // Non-critical, skip
      }
    }
  }

  return newlyEarned;
}

/**
 * Get achievement progress for display
 */
export async function getAchievementProgress(
  userId: string
): Promise<{ achievement: Achievement; earned: boolean; earnedAt?: string }[]> {
  const [allAchievements, userAchievements] = await Promise.all([
    getAllAchievements(),
    getUserAchievements(userId),
  ]);

  const earnedMap = new Map(
    userAchievements.map((ua) => [ua.achievement_id, ua.earned_at])
  );

  return allAchievements.map((a) => ({
    achievement: a,
    earned: earnedMap.has(a.id),
    earnedAt: earnedMap.get(a.id),
  }));
}
