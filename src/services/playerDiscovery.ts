import { supabase } from './supabase';
import { User, SkillLevel } from '../types';

export interface DiscoverablePlayer extends User {
  mutual_friends_count?: number;
  games_played?: number;
  sport_types?: string[];
}

export interface PlayerSearchFilters {
  query?: string;
  skillLevel?: SkillLevel;
  sportType?: string;
  limit?: number;
}

/**
 * Search/discover players
 */
export async function searchPlayers(
  userId: string,
  filters: PlayerSearchFilters
): Promise<DiscoverablePlayer[]> {
  const limit = filters.limit || 20;

  let query = supabase
    .from('users')
    .select('id, email, name, avatar_url, skill_level, created_at')
    .neq('id', userId)
    .limit(limit);

  // Name/email search
  if (filters.query && filters.query.trim()) {
    const searchTerm = `%${filters.query.trim()}%`;
    query = query.or(`name.ilike.${searchTerm},email.ilike.${searchTerm}`);
  }

  // Skill level filter
  if (filters.skillLevel) {
    query = query.eq('skill_level', filters.skillLevel);
  }

  query = query.order('name', { ascending: true });

  const { data, error } = await query;
  if (error) throw error;

  let players = (data || []) as DiscoverablePlayer[];

  // If sport type filter is active, filter by checking run participation
  if (filters.sportType) {
    try {
      const { data: sportPlayers } = await supabase
        .from('run_participants')
        .select(`
          user_id,
          run:runs(facility:facilities(sport_type))
        `)
        .limit(500);

      const playerSportMap = new Map<string, Set<string>>();
      (sportPlayers || []).forEach((p: any) => {
        const sportType = p.run?.facility?.sport_type;
        if (sportType) {
          if (!playerSportMap.has(p.user_id)) {
            playerSportMap.set(p.user_id, new Set());
          }
          playerSportMap.get(p.user_id)!.add(sportType.toLowerCase());
        }
      });

      const filterSport = filters.sportType.toLowerCase();
      players = players.filter((p) => {
        const sports = playerSportMap.get(p.id);
        return sports && sports.has(filterSport);
      });
    } catch {
      // Non-critical, skip sport filtering
    }
  }

  return players;
}

/**
 * Get suggested players (players from shared runs, mutual friends, etc.)
 */
export async function getSuggestedPlayers(
  userId: string,
  limit: number = 10
): Promise<DiscoverablePlayer[]> {
  // Get users the current user has played with recently
  try {
    const { data: myRuns } = await supabase
      .from('run_participants')
      .select('run_id')
      .eq('user_id', userId)
      .order('joined_at', { ascending: false })
      .limit(20);

    if (!myRuns || myRuns.length === 0) return [];

    const runIds = myRuns.map((r: any) => r.run_id);

    const { data: coPlayers } = await supabase
      .from('run_participants')
      .select(`
        user_id,
        user:users(id, name, email, avatar_url, skill_level, created_at)
      `)
      .in('run_id', runIds)
      .neq('user_id', userId);

    if (!coPlayers) return [];

    // Count frequency (how many shared runs)
    const freqMap = new Map<string, { user: any; count: number }>();
    coPlayers.forEach((p: any) => {
      if (!p.user) return;
      const existing = freqMap.get(p.user_id);
      if (existing) {
        existing.count++;
      } else {
        freqMap.set(p.user_id, { user: p.user, count: 1 });
      }
    });

    // Exclude existing friends
    const { data: connections } = await supabase
      .from('user_connections')
      .select('user_id, friend_id')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`);

    const connectedIds = new Set<string>();
    (connections || []).forEach((c: any) => {
      connectedIds.add(c.user_id);
      connectedIds.add(c.friend_id);
    });

    const suggestions = Array.from(freqMap.values())
      .filter((item) => !connectedIds.has(item.user.id))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
      .map((item) => ({
        ...item.user,
        games_played: item.count,
      }));

    return suggestions as DiscoverablePlayer[];
  } catch (error) {
    console.error('Error getting suggested players:', error);
    return [];
  }
}
