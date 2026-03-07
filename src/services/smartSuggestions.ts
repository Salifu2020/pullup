import { supabase } from './supabase';
import { Run, Facility, User } from '../types';
import { getFriends } from './userConnections';
import { calculateDistance } from '../utils/distance';
import { getWeatherAtTime } from './weather';

export type SuggestionReason = 
  | 'friends_going'
  | 'favorite_facility'
  | 'preferred_sport'
  | 'preferred_time'
  | 'skill_match'
  | 'nearby'
  | 'popular'
  | 'new_facility'
  | 'good_weather';

export interface RunSuggestion {
  run: Run & { facility?: Facility };
  score: number; // 0-100, higher is more relevant
  reasons: SuggestionReason[];
  friendsGoing?: User[];
  reasonText: string;
}

export interface UserPreferences {
  favoriteSportTypes: string[];
  favoriteFacilityIds: string[];
  preferredHours: number[]; // 0-23
  preferredDays: number[]; // 0-6 (Sunday = 0)
  skillLevel?: string;
  averageDistance?: number; // miles
}

// Scoring weights
const WEIGHTS = {
  friends_going: 30,
  favorite_facility: 20,
  preferred_sport: 15,
  preferred_time: 10,
  skill_match: 15,
  nearby: 10,
  popular: 5,
  new_facility: 5,
  good_weather: 12,
};

// Weather codes: 0=Clear, 1=Mainly clear, 2=Partly cloudy (good for outdoor play)
const GOOD_WEATHER_CODES = [0, 1, 2];
const MAX_PRECIP_FOR_GOOD_WEATHER = 30;

/**
 * Analyzes user history to extract preferences
 */
export async function analyzeUserPreferences(userId: string): Promise<UserPreferences> {
  // Get user's participation history
  const { data: participations, error } = await supabase
    .from('run_participants')
    .select(`
      run:runs(
        id,
        start_time,
        format,
        facility:facilities(
          id,
          name,
          sport_type,
          latitude,
          longitude
        )
      )
    `)
    .eq('user_id', userId)
    .order('joined_at', { ascending: false })
    .limit(50); // Analyze last 50 runs

  if (error) {
    console.error('Error analyzing preferences:', error);
    return {
      favoriteSportTypes: [],
      favoriteFacilityIds: [],
      preferredHours: [],
      preferredDays: [],
    };
  }

  const runs = (participations || [])
    .map((p: any) => p.run)
    .filter((r: any) => r && r.facility);

  // Count sport types
  const sportCounts: Record<string, number> = {};
  runs.forEach((r: any) => {
    const sport = r.facility.sport_type;
    sportCounts[sport] = (sportCounts[sport] || 0) + 1;
  });

  // Count facilities
  const facilityCounts: Record<string, number> = {};
  runs.forEach((r: any) => {
    const facilityId = r.facility.id;
    facilityCounts[facilityId] = (facilityCounts[facilityId] || 0) + 1;
  });

  // Count hours
  const hourCounts: Record<number, number> = {};
  runs.forEach((r: any) => {
    const hour = new Date(r.start_time).getHours();
    hourCounts[hour] = (hourCounts[hour] || 0) + 1;
  });

  // Count days
  const dayCounts: Record<number, number> = {};
  runs.forEach((r: any) => {
    const day = new Date(r.start_time).getDay();
    dayCounts[day] = (dayCounts[day] || 0) + 1;
  });

  // Get top preferences (items with > 20% of total)
  const threshold = runs.length * 0.2;

  const favoriteSportTypes = Object.entries(sportCounts)
    .filter(([_, count]) => count >= Math.max(threshold, 2))
    .sort((a, b) => b[1] - a[1])
    .map(([sport]) => sport);

  const favoriteFacilityIds = Object.entries(facilityCounts)
    .filter(([_, count]) => count >= Math.max(threshold, 2))
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  const preferredHours = Object.entries(hourCounts)
    .filter(([_, count]) => count >= Math.max(threshold, 2))
    .sort((a, b) => b[1] - a[1])
    .map(([hour]) => parseInt(hour));

  const preferredDays = Object.entries(dayCounts)
    .filter(([_, count]) => count >= Math.max(threshold, 2))
    .sort((a, b) => b[1] - a[1])
    .map(([day]) => parseInt(day));

  // Get user's skill level
  const { data: userData } = await supabase
    .from('users')
    .select('skill_level')
    .eq('id', userId)
    .single();

  // Get user's favorited facilities
  const { data: favorites } = await supabase
    .from('facility_favorites')
    .select('facility_id')
    .eq('user_id', userId);

  const favoritedFacilityIds = (favorites || []).map((f: any) => f.facility_id);

  return {
    favoriteSportTypes,
    favoriteFacilityIds: [...new Set([...favoriteFacilityIds, ...favoritedFacilityIds])],
    preferredHours,
    preferredDays,
    skillLevel: userData?.skill_level,
  };
}

/**
 * Gets upcoming runs with facility info
 */
async function getUpcomingRuns(excludeUserId: string): Promise<(Run & { facility?: Facility; participant_count?: number })[]> {
  const now = new Date().toISOString();
  const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('runs')
    .select(`
      *,
      facility:facilities(*),
      participants:run_participants(user_id)
    `)
    .eq('status', 'active')
    .gte('start_time', now)
    .lte('start_time', threeDaysFromNow)
    .order('start_time', { ascending: true })
    .limit(50);

  if (error) {
    console.error('Error fetching upcoming runs:', error);
    return [];
  }

  // Filter out runs user already joined and transform
  return (data || [])
    .filter((r: any) => {
      const participantIds = (r.participants || []).map((p: any) => p.user_id);
      return !participantIds.includes(excludeUserId);
    })
    .map((r: any) => ({
      ...r,
      participant_count: r.participants?.length || 0,
      participants: undefined, // Remove to avoid confusion
    }));
}

/**
 * Gets friends who are participating in a run
 */
async function getFriendsInRun(userId: string, runId: string, friendIds: string[]): Promise<User[]> {
  if (friendIds.length === 0) return [];

  const { data, error } = await supabase
    .from('run_participants')
    .select(`
      user:users(id, name, avatar_url, skill_level)
    `)
    .eq('run_id', runId)
    .in('user_id', friendIds);

  if (error) return [];

  return (data || []).map((p: any) => p.user).filter(Boolean);
}

/**
 * Generates reason text based on reasons
 */
function generateReasonText(reasons: SuggestionReason[], friendsGoing?: User[]): string {
  const parts: string[] = [];

  if (reasons.includes('friends_going') && friendsGoing && friendsGoing.length > 0) {
    if (friendsGoing.length === 1) {
      parts.push(`${friendsGoing[0].name || 'A friend'} is going`);
    } else if (friendsGoing.length === 2) {
      parts.push(`${friendsGoing[0].name || 'A friend'} and ${friendsGoing[1].name || 'another friend'} are going`);
    } else {
      parts.push(`${friendsGoing[0].name || 'A friend'} and ${friendsGoing.length - 1} others are going`);
    }
  }

  if (reasons.includes('favorite_facility')) {
    parts.push('At one of your favorite spots');
  }

  if (reasons.includes('preferred_sport')) {
    parts.push('Your preferred sport');
  }

  if (reasons.includes('preferred_time')) {
    parts.push('At your usual time');
  }

  if (reasons.includes('skill_match')) {
    parts.push('Matches your skill level');
  }

  if (reasons.includes('nearby')) {
    parts.push('Nearby');
  }

  if (reasons.includes('popular')) {
    parts.push('Popular run');
  }

  if (reasons.includes('new_facility')) {
    parts.push('Try somewhere new');
  }

  if (reasons.includes('good_weather')) {
    parts.push('Great weather for outdoor play');
  }

  return parts.slice(0, 2).join(' • ') || 'Recommended for you';
}

/**
 * Scores and ranks runs for a user
 */
export async function getSmartSuggestions(
  userId: string,
  userLocation?: { latitude: number; longitude: number },
  limit: number = 10
): Promise<RunSuggestion[]> {
  // Get user preferences
  const preferences = await analyzeUserPreferences(userId);
  
  // Get user's friends
  let friendIds: string[] = [];
  try {
    const friends = await getFriends(userId);
    friendIds = friends.map(f => f.id);
  } catch (err) {
    console.error('Error fetching friends:', err);
  }

  // Get upcoming runs
  const runs = await getUpcomingRuns(userId);

  if (runs.length === 0) {
    return [];
  }

  // Pre-fetch weather for all runs in parallel (cache helps for same facility)
  const weatherByRunId = new Map<string, { weatherCode: number; precipitationProbability?: number }>();
  await Promise.all(
    runs
      .filter((r) => r.facility)
      .map(async (run) => {
        try {
          const w = await getWeatherAtTime({
            lat: run.facility!.latitude,
            lon: run.facility!.longitude,
            timeISO: run.start_time,
          });
          weatherByRunId.set(run.id, {
            weatherCode: w.weatherCode,
            precipitationProbability: w.precipitationProbability,
          });
        } catch {
          // Skip on failure
        }
      })
  );

  // Score each run
  const suggestions: RunSuggestion[] = [];

  for (const run of runs) {
    let score = 0;
    const reasons: SuggestionReason[] = [];
    let friendsGoing: User[] = [];

    // Check for friends going
    if (friendIds.length > 0) {
      friendsGoing = await getFriendsInRun(userId, run.id, friendIds);
      if (friendsGoing.length > 0) {
        score += WEIGHTS.friends_going * Math.min(friendsGoing.length, 3); // Cap at 3 friends
        reasons.push('friends_going');
      }
    }

    // Check favorite facility
    if (run.facility && preferences.favoriteFacilityIds.includes(run.facility.id)) {
      score += WEIGHTS.favorite_facility;
      reasons.push('favorite_facility');
    }

    // Check preferred sport
    if (run.facility && preferences.favoriteSportTypes.includes(run.facility.sport_type)) {
      score += WEIGHTS.preferred_sport;
      reasons.push('preferred_sport');
    }

    // Check preferred time
    const runHour = new Date(run.start_time).getHours();
    if (preferences.preferredHours.includes(runHour)) {
      score += WEIGHTS.preferred_time;
      reasons.push('preferred_time');
    }

    // Check preferred day
    const runDay = new Date(run.start_time).getDay();
    if (preferences.preferredDays.includes(runDay)) {
      score += WEIGHTS.preferred_time / 2; // Half weight for day
    }

    // Check skill match
    if (preferences.skillLevel && run.skill_level) {
      if (run.skill_level === 'all' || run.skill_level === preferences.skillLevel) {
        score += WEIGHTS.skill_match;
        reasons.push('skill_match');
      }
    }

    // Check distance
    if (userLocation && run.facility) {
      const distance = calculateDistance(
        userLocation.latitude,
        userLocation.longitude,
        run.facility.latitude,
        run.facility.longitude
      );
      
      if (distance <= 5) {
        score += WEIGHTS.nearby;
        reasons.push('nearby');
      } else if (distance <= 10) {
        score += WEIGHTS.nearby / 2;
      }
    }

    // Check popularity (runs with more participants)
    const participantCount = (run as any).participant_count || 0;
    if (participantCount >= 3) {
      score += WEIGHTS.popular;
      reasons.push('popular');
    }

    // Bonus for new facilities (not in history)
    if (run.facility && !preferences.favoriteFacilityIds.includes(run.facility.id)) {
      // Only add as reason if no other strong reasons
      if (reasons.length === 0 || (reasons.length === 1 && reasons[0] === 'nearby')) {
        score += WEIGHTS.new_facility;
        reasons.push('new_facility');
      }
    }

    // Weather-aware boost: clear/partly cloudy, low chance of rain
    const weatherData = weatherByRunId.get(run.id);
    if (weatherData) {
      const precip = weatherData.precipitationProbability ?? 0;
      if (GOOD_WEATHER_CODES.includes(weatherData.weatherCode) && precip < MAX_PRECIP_FOR_GOOD_WEATHER) {
        score += WEIGHTS.good_weather;
        reasons.push('good_weather');
      }
    }

    // Only include runs with some relevance
    if (score > 0 || reasons.length > 0) {
      suggestions.push({
        run: run as Run & { facility?: Facility },
        score,
        reasons,
        friendsGoing: friendsGoing.length > 0 ? friendsGoing : undefined,
        reasonText: generateReasonText(reasons, friendsGoing),
      });
    }
  }

  // Sort by score (highest first) and limit
  return suggestions
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Gets a quick summary of why runs are suggested (for UI badges)
 */
export function getSuggestionBadge(suggestion: RunSuggestion): { icon: string; text: string; color: string } | null {
  if (suggestion.reasons.includes('friends_going') && suggestion.friendsGoing) {
    return {
      icon: 'people',
      text: suggestion.friendsGoing.length === 1 ? '1 friend going' : `${suggestion.friendsGoing.length} friends going`,
      color: '#34C759',
    };
  }

  if (suggestion.reasons.includes('favorite_facility')) {
    return {
      icon: 'heart',
      text: 'Favorite spot',
      color: '#FF3B30',
    };
  }

  if (suggestion.reasons.includes('skill_match')) {
    return {
      icon: 'fitness',
      text: 'Skill match',
      color: '#34C759',
    };
  }

  if (suggestion.reasons.includes('preferred_time')) {
    return {
      icon: 'time',
      text: 'Your usual time',
      color: '#5ac8fa',
    };
  }

  if (suggestion.reasons.includes('popular')) {
    return {
      icon: 'flame',
      text: 'Popular',
      color: '#FF9500',
    };
  }

  if (suggestion.reasons.includes('nearby')) {
    return {
      icon: 'location',
      text: 'Nearby',
      color: '#AF52DE',
    };
  }

  if (suggestion.reasons.includes('good_weather')) {
    return {
      icon: 'sunny',
      text: 'Great weather',
      color: '#FF9500',
    };
  }

  return null;
}
