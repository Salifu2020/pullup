import { supabase } from './supabase';
import { Run, Facility, User } from '../types';
import { getFriends } from './userConnections';

export type FeedItemType =
  | 'friend_joined_run'
  | 'new_run_at_favorite'
  | 'run_happening_now'
  | 'league_update'
  | 'friend_created_run';

export interface FeedItem {
  id: string;
  type: FeedItemType;
  title: string;
  subtitle: string;
  timestamp: string;
  icon: string;
  iconColor: string;
  run?: Run & { facility?: Facility };
  user?: User;
  actionLabel?: string;
  runId?: string;
  facilityId?: string;
  facilityImageUrl?: string;
  likeCount?: number;
  likedByMe?: boolean;
}

export interface WeeklyDigest {
  runsJoined: number;
  checkIns: number;
  newFriends: number;
  weekLabel: string;
}

export interface FriendsPlayingRun {
  runId: string;
  format: string;
  startTime: string;
  facilityName: string;
  facilityImageUrl?: string;
  friends: User[];
  totalPlayers: number;
  maxPlayers: number;
  status: string;
}

/**
 * Get weekly digest stats for the current user
 */
export async function getWeeklyDigest(userId: string): Promise<WeeklyDigest> {
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  const weekStart = startOfWeek.toISOString();

  let runsJoined = 0;
  let checkIns = 0;
  let newFriends = 0;

  try {
    const { data: joins } = await supabase
      .from('run_participants')
      .select('id, checked_in, joined_at')
      .eq('user_id', userId)
      .gte('joined_at', weekStart);
    
    runsJoined = joins?.length || 0;
    checkIns = joins?.filter((j: any) => j.checked_in).length || 0;
  } catch {}

  try {
    const { data: friendships } = await supabase
      .from('user_connections')
      .select('id')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .eq('status', 'accepted')
      .gte('updated_at', weekStart);
    
    newFriends = friendships?.length || 0;
  } catch {}

  const weekLabel = `${startOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  return { runsJoined, checkIns, newFriends, weekLabel };
}

/**
 * Get runs that friends are currently playing or about to play
 */
export async function getFriendsPlayingNow(userId: string): Promise<FriendsPlayingRun[]> {
  let friendIds: string[] = [];
  try {
    const friends = await getFriends(userId);
    friendIds = friends.map(f => f.id);
  } catch {
    return [];
  }

  if (friendIds.length === 0) return [];

  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const fourHoursFromNow = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString();

  try {
    const { data: friendParticipations } = await supabase
      .from('run_participants')
      .select(`
        user_id,
        user:users!run_participants_user_id_fkey(id, name, avatar_url),
        run:runs(
          id, start_time, format, max_players, status,
          facility:facilities(id, name, image_url),
          participants:run_participants(id)
        )
      `)
      .in('user_id', friendIds)
      .not('run', 'is', null);

    if (!friendParticipations) return [];

    // Group by run
    const runMap = new Map<string, FriendsPlayingRun>();

    friendParticipations.forEach((p: any) => {
      if (!p.run || p.run.status === 'cancelled') return;
      const runStart = new Date(p.run.start_time);
      if (runStart < new Date(twoHoursAgo) || runStart > new Date(fourHoursFromNow)) return;

      const runId = p.run.id;
      if (!runMap.has(runId)) {
        runMap.set(runId, {
          runId,
          format: p.run.format,
          startTime: p.run.start_time,
          facilityName: p.run.facility?.name || 'Unknown',
          facilityImageUrl: p.run.facility?.image_url || undefined,
          friends: [],
          totalPlayers: p.run.participants?.length || 0,
          maxPlayers: p.run.max_players,
          status: p.run.status,
        });
      }

      const entry = runMap.get(runId)!;
      if (p.user && !entry.friends.some((f: User) => f.id === p.user.id)) {
        entry.friends.push(p.user);
      }
    });

    return Array.from(runMap.values())
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
      .slice(0, 5);
  } catch {
    return [];
  }
}

/**
 * Get activity feed items for a user
 */
export async function getActivityFeed(
  userId: string,
  limit: number = 30
): Promise<FeedItem[]> {
  const items: FeedItem[] = [];

  // Get friends
  let friendIds: string[] = [];
  try {
    const friends = await getFriends(userId);
    friendIds = friends.map(f => f.id);
  } catch (err) {
    // If friends fail, continue with other feed items
  }

  const now = new Date().toISOString();
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

  // 1. Friends joined runs (recent activity)
  if (friendIds.length > 0) {
    try {
      const { data: friendJoins } = await supabase
        .from('run_participants')
        .select(`
          id,
          joined_at,
          user_id,
          user:users!run_participants_user_id_fkey(id, name, avatar_url),
          run:runs(
            id, start_time, format, max_players, status,
            facility:facilities(id, name, sport_type, image_url)
          )
        `)
        .in('user_id', friendIds)
        .gte('joined_at', oneDayAgo)
        .order('joined_at', { ascending: false })
        .limit(15);

      (friendJoins || []).forEach((item: any) => {
        if (!item.run || !item.user || item.run.status === 'cancelled') return;
        const friendName = item.user.name || 'A friend';
        const facilityName = item.run.facility?.name || 'a facility';
        items.push({
          id: `fj-${item.id}`,
          type: 'friend_joined_run',
          title: `${friendName} joined a run`,
          subtitle: `${item.run.format} at ${facilityName}`,
          timestamp: item.joined_at,
          icon: 'people',
          iconColor: '#34C759',
          run: item.run,
          user: item.user,
          actionLabel: 'View Run',
          runId: item.run.id,
          facilityId: item.run.facility?.id,
          facilityImageUrl: item.run.facility?.image_url || undefined,
        });
      });
    } catch (err) {
      // Non-critical, continue
    }
  }

  // 2. Runs happening now or starting soon (nearby)
  try {
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const sixtyMinFromNow = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    const { data: liveRuns } = await supabase
      .from('runs')
      .select(`
        id, start_time, format, max_players, status, created_by,
        facility:facilities(id, name, sport_type, image_url, latitude, longitude),
        participants:run_participants(id)
      `)
      .in('status', ['active', 'in_progress'])
      .gte('start_time', fifteenMinAgo)
      .lte('start_time', sixtyMinFromNow)
      .order('start_time', { ascending: true })
      .limit(10);

    (liveRuns || []).forEach((run: any) => {
      const spotsFilled = run.participants?.length || 0;
      const facilityName = run.facility?.name || 'Unknown';
      items.push({
        id: `live-${run.id}`,
        type: 'run_happening_now',
        title: `Game starting soon`,
        subtitle: `${run.format} at ${facilityName} (${spotsFilled}/${run.max_players})`,
        timestamp: run.start_time,
        icon: 'flash',
        iconColor: '#FF9500',
        run: run,
        actionLabel: 'Join',
        runId: run.id,
        facilityId: run.facility?.id,
        facilityImageUrl: run.facility?.image_url || undefined,
      });
    });
  } catch (err) {
    // Non-critical
  }

  // 3. New runs at favorited facilities
  try {
    const { data: favorites } = await supabase
      .from('facility_favorites')
      .select('facility_id')
      .eq('user_id', userId);

    const favFacilityIds = (favorites || []).map((f: any) => f.facility_id);

    if (favFacilityIds.length > 0) {
      const { data: newRuns } = await supabase
        .from('runs')
        .select(`
          id, start_time, format, max_players, status, created_at, created_by,
          facility:facilities(id, name, sport_type, image_url),
          participants:run_participants(id)
        `)
        .in('facility_id', favFacilityIds)
        .eq('status', 'active')
        .gte('start_time', now)
        .lte('start_time', threeDaysFromNow)
        .gte('created_at', oneDayAgo)
        .order('created_at', { ascending: false })
        .limit(10);

      (newRuns || []).forEach((run: any) => {
        const facilityName = run.facility?.name || 'a facility';
        items.push({
          id: `fav-${run.id}`,
          type: 'new_run_at_favorite',
          title: `New run at ${facilityName}`,
          subtitle: `${run.format} — ${new Date(run.start_time).toLocaleDateString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`,
          timestamp: run.created_at,
          icon: 'heart',
          iconColor: '#FF3B30',
          run: run,
          actionLabel: 'View Run',
          runId: run.id,
          facilityId: run.facility?.id,
          facilityImageUrl: run.facility?.image_url || undefined,
        });
      });
    }
  } catch (err) {
    // Non-critical
  }

  // 4. Friends created runs
  if (friendIds.length > 0) {
    try {
      const { data: friendRuns } = await supabase
        .from('runs')
        .select(`
          id, start_time, format, max_players, status, created_at, created_by,
          facility:facilities(id, name, sport_type, image_url),
          creator:users!runs_created_by_fkey(id, name, avatar_url)
        `)
        .in('created_by', friendIds)
        .eq('status', 'active')
        .gte('start_time', now)
        .gte('created_at', oneDayAgo)
        .order('created_at', { ascending: false })
        .limit(10);

      (friendRuns || []).forEach((run: any) => {
        const creatorName = run.creator?.name || 'A friend';
        const facilityName = run.facility?.name || 'a facility';
        items.push({
          id: `fc-${run.id}`,
          type: 'friend_created_run',
          title: `${creatorName} created a run`,
          subtitle: `${run.format} at ${facilityName}`,
          timestamp: run.created_at,
          icon: 'add-circle',
          iconColor: '#34C759',
          run: run,
          user: run.creator,
          actionLabel: 'View Run',
          runId: run.id,
          facilityId: run.facility?.id,
          facilityImageUrl: run.facility?.image_url || undefined,
        });
      });
    } catch (err) {
      // Non-critical
    }
  }

  // Sort by timestamp (newest first) and deduplicate by runId
  const seen = new Set<string>();
  const deduped = items.filter((item) => {
    const key = item.runId || item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  deduped.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return deduped.slice(0, limit);
}
