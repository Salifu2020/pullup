import { supabase } from './supabase';
import {
  League,
  LeagueMember,
  LeagueStanding,
  LeagueRun,
  LeagueInvite,
  LeagueStatus,
  LeagueMemberRole,
  LeagueMatchType,
  User,
  Run,
} from '../types';

// ============ League CRUD ============

export interface CreateLeagueInput {
  name: string;
  description?: string;
  sport_type: string;
  image_url?: string;
  is_private?: boolean;
  max_members?: number;
  points_per_win?: number;
  points_per_draw?: number;
  points_per_loss?: number;
  points_per_attendance?: number;
  season_name?: string;
  season_start_date?: string;
  season_end_date?: string;
}

export async function createLeague(
  userId: string,
  input: CreateLeagueInput
): Promise<League> {
  // Create the league
  const { data: league, error: leagueError } = await supabase
    .from('leagues')
    .insert({
      ...input,
      created_by: userId,
      status: 'active',
    })
    .select('*')
    .single();

  if (leagueError) throw leagueError;

  // Add creator as owner
  const { error: memberError } = await supabase
    .from('league_members')
    .insert({
      league_id: league.id,
      user_id: userId,
      role: 'owner',
      status: 'active',
    });

  if (memberError) throw memberError;

  // Initialize standings for the owner
  const { error: standingsError } = await supabase
    .from('league_standings')
    .insert({
      league_id: league.id,
      user_id: userId,
      season_name: input.season_name || null,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      games_played: 0,
      attendance_count: 0,
      rank: 1,
    });

  if (standingsError) {
    console.warn('Failed to create initial standings:', standingsError);
  }

  return league as League;
}

export async function getLeague(leagueId: string): Promise<League | null> {
  const { data, error } = await supabase
    .from('leagues')
    .select(`
      *,
      creator:users!leagues_created_by_fkey(*),
      members:league_members(count)
    `)
    .eq('id', leagueId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  return {
    ...data,
    member_count: data.members?.[0]?.count || 0,
  } as League;
}

export async function getLeagues(options?: {
  sport_type?: string;
  status?: LeagueStatus;
  userId?: string;
  limit?: number;
  includePrivate?: boolean;
}): Promise<League[]> {
  let query = supabase
    .from('leagues')
    .select(`
      *,
      creator:users!leagues_created_by_fkey(id, name, avatar_url),
      members:league_members(count)
    `)
    .order('created_at', { ascending: false });

  if (options?.sport_type) {
    query = query.eq('sport_type', options.sport_type);
  }

  if (options?.status) {
    query = query.eq('status', options.status);
  }

  if (!options?.includePrivate) {
    query = query.eq('is_private', false);
  }

  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []).map((league: any) => ({
    ...league,
    member_count: league.members?.[0]?.count || 0,
  })) as League[];
}

export async function getUserLeagues(userId: string): Promise<League[]> {
  const { data, error } = await supabase
    .from('league_members')
    .select(`
      league:leagues(
        *,
        creator:users!leagues_created_by_fkey(id, name, avatar_url),
        members:league_members(count)
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'active');

  if (error) throw error;

  return (data || [])
    .filter((item: any) => item.league)
    .map((item: any) => ({
      ...item.league,
      member_count: item.league.members?.[0]?.count || 0,
    })) as League[];
}

export async function updateLeague(
  leagueId: string,
  updates: Partial<CreateLeagueInput> & { status?: LeagueStatus }
): Promise<League> {
  const { data, error } = await supabase
    .from('leagues')
    .update(updates)
    .eq('id', leagueId)
    .select('*')
    .single();

  if (error) throw error;
  return data as League;
}

export async function deleteLeague(leagueId: string): Promise<void> {
  const { error } = await supabase
    .from('leagues')
    .delete()
    .eq('id', leagueId);

  if (error) throw error;
}

// ============ League Members ============

export async function getLeagueMembers(
  leagueId: string,
  options?: { status?: string }
): Promise<LeagueMember[]> {
  let query = supabase
    .from('league_members')
    .select(`
      *,
      user:users(*)
    `)
    .eq('league_id', leagueId)
    .order('joined_at', { ascending: true });

  if (options?.status) {
    query = query.eq('status', options.status);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []) as LeagueMember[];
}

export async function joinLeague(
  leagueId: string,
  userId: string
): Promise<LeagueMember> {
  // Check if already a member
  const { data: existing } = await supabase
    .from('league_members')
    .select('*')
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .single();

  if (existing) {
    if (existing.status === 'active') {
      throw new Error('Already a member of this league');
    }
    // Reactivate membership
    const { data, error } = await supabase
      .from('league_members')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select('*')
      .single();
    if (error) throw error;
    return data as LeagueMember;
  }

  // Check league capacity
  const { data: league } = await supabase
    .from('leagues')
    .select('max_members, season_name')
    .eq('id', leagueId)
    .single();

  if (league) {
    const { count } = await supabase
      .from('league_members')
      .select('*', { count: 'exact', head: true })
      .eq('league_id', leagueId)
      .eq('status', 'active');

    if (count && count >= league.max_members) {
      throw new Error('League is full');
    }
  }

  // Join league
  const { data, error } = await supabase
    .from('league_members')
    .insert({
      league_id: leagueId,
      user_id: userId,
      role: 'member',
      status: 'active',
    })
    .select('*')
    .single();

  if (error) throw error;

  // Initialize standings
  await supabase.from('league_standings').insert({
    league_id: leagueId,
    user_id: userId,
    season_name: league?.season_name || null,
    points: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    games_played: 0,
    attendance_count: 0,
  });

  return data as LeagueMember;
}

export async function leaveLeague(
  leagueId: string,
  userId: string
): Promise<void> {
  const { error } = await supabase
    .from('league_members')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .eq('league_id', leagueId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function updateMemberRole(
  leagueId: string,
  userId: string,
  role: LeagueMemberRole
): Promise<void> {
  const { error } = await supabase
    .from('league_members')
    .update({ role, updated_at: new Date().toISOString() })
    .eq('league_id', leagueId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function removeMember(
  leagueId: string,
  userId: string
): Promise<void> {
  const { error } = await supabase
    .from('league_members')
    .update({ status: 'banned', updated_at: new Date().toISOString() })
    .eq('league_id', leagueId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function isLeagueMember(
  leagueId: string,
  userId: string
): Promise<LeagueMember | null> {
  const { data, error } = await supabase
    .from('league_members')
    .select('*')
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  return data as LeagueMember;
}

// ============ Standings ============

export async function getLeagueStandings(
  leagueId: string,
  seasonName?: string
): Promise<LeagueStanding[]> {
  let query = supabase
    .from('league_standings')
    .select(`
      *,
      user:users(id, name, avatar_url, skill_level)
    `)
    .eq('league_id', leagueId)
    .order('rank', { ascending: true });

  if (seasonName) {
    query = query.eq('season_name', seasonName);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []) as LeagueStanding[];
}

export async function getUserLeagueStanding(
  leagueId: string,
  userId: string,
  seasonName?: string
): Promise<LeagueStanding | null> {
  let query = supabase
    .from('league_standings')
    .select('*')
    .eq('league_id', leagueId)
    .eq('user_id', userId);

  if (seasonName) {
    query = query.eq('season_name', seasonName);
  }

  const { data, error } = await query.single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  return data as LeagueStanding;
}

export async function updateStandings(
  leagueId: string,
  userId: string,
  updates: {
    wins?: number;
    draws?: number;
    losses?: number;
    points?: number;
  }
): Promise<void> {
  const { data: current } = await supabase
    .from('league_standings')
    .select('*')
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .single();

  if (!current) {
    throw new Error('Standing not found');
  }

  const newWins = (current.wins || 0) + (updates.wins || 0);
  const newDraws = (current.draws || 0) + (updates.draws || 0);
  const newLosses = (current.losses || 0) + (updates.losses || 0);
  const newGamesPlayed = newWins + newDraws + newLosses;
  const winRate = newGamesPlayed > 0 ? (newWins / newGamesPlayed) * 100 : 0;

  const { error } = await supabase
    .from('league_standings')
    .update({
      wins: newWins,
      draws: newDraws,
      losses: newLosses,
      games_played: newGamesPlayed,
      points: (current.points || 0) + (updates.points || 0),
      win_rate: Math.round(winRate * 100) / 100,
      updated_at: new Date().toISOString(),
    })
    .eq('id', current.id);

  if (error) throw error;

  // Recalculate ranks
  await recalculateRanks(leagueId, current.season_name);
}

async function recalculateRanks(
  leagueId: string,
  seasonName?: string
): Promise<void> {
  // Get all standings ordered by points
  let query = supabase
    .from('league_standings')
    .select('id, points, games_played')
    .eq('league_id', leagueId)
    .order('points', { ascending: false })
    .order('games_played', { ascending: false });

  if (seasonName) {
    query = query.eq('season_name', seasonName);
  }

  const { data: standings, error } = await query;
  if (error) throw error;

  // Update ranks
  for (let i = 0; i < (standings || []).length; i++) {
    const standing = standings![i];
    await supabase
      .from('league_standings')
      .update({
        previous_rank: standing.rank,
        rank: i + 1,
      })
      .eq('id', standing.id);
  }
}

// ============ League Runs ============

export async function getLeagueRuns(
  leagueId: string,
  options?: { match_type?: LeagueMatchType; limit?: number }
): Promise<LeagueRun[]> {
  let query = supabase
    .from('league_runs')
    .select(`
      *,
      run:runs(
        *,
        facility:facilities(*),
        participants:run_participants(*, user:users(*))
      )
    `)
    .eq('league_id', leagueId)
    .order('created_at', { ascending: false });

  if (options?.match_type) {
    query = query.eq('match_type', options.match_type);
  }

  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []) as LeagueRun[];
}

export async function addRunToLeague(
  leagueId: string,
  runId: string,
  matchType: LeagueMatchType = 'regular'
): Promise<LeagueRun> {
  const { data, error } = await supabase
    .from('league_runs')
    .insert({
      league_id: leagueId,
      run_id: runId,
      match_type: matchType,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as LeagueRun;
}

export async function removeRunFromLeague(
  leagueId: string,
  runId: string
): Promise<void> {
  const { error } = await supabase
    .from('league_runs')
    .delete()
    .eq('league_id', leagueId)
    .eq('run_id', runId);

  if (error) throw error;
}

export async function updateRunScore(
  leagueRunId: string,
  teamAScore: number,
  teamBScore: number
): Promise<void> {
  const { error } = await supabase
    .from('league_runs')
    .update({
      team_a_score: teamAScore,
      team_b_score: teamBScore,
    })
    .eq('id', leagueRunId);

  if (error) throw error;
}

// ============ Invites ============

export async function createLeagueInvite(
  leagueId: string,
  invitedBy: string,
  options?: { userId?: string; expiresInDays?: number }
): Promise<LeagueInvite> {
  const expiresAt = options?.expiresInDays
    ? new Date(Date.now() + options.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  // Generate invite code if no specific user
  let inviteCode: string | null = null;
  if (!options?.userId) {
    inviteCode = generateInviteCode();
  }

  const { data, error } = await supabase
    .from('league_invites')
    .insert({
      league_id: leagueId,
      invited_user_id: options?.userId || null,
      invite_code: inviteCode,
      invited_by: invitedBy,
      expires_at: expiresAt,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as LeagueInvite;
}

export async function getLeagueInvites(leagueId: string): Promise<LeagueInvite[]> {
  const { data, error } = await supabase
    .from('league_invites')
    .select(`
      *,
      invited_user:users!league_invites_invited_user_id_fkey(*),
      inviter:users!league_invites_invited_by_fkey(*)
    `)
    .eq('league_id', leagueId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []) as LeagueInvite[];
}

export async function getUserInvites(userId: string): Promise<LeagueInvite[]> {
  const { data, error } = await supabase
    .from('league_invites')
    .select(`
      *,
      league:leagues(*),
      inviter:users!league_invites_invited_by_fkey(*)
    `)
    .eq('invited_user_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []) as LeagueInvite[];
}

export async function acceptInvite(inviteId: string, userId: string): Promise<void> {
  const { data: invite, error: fetchError } = await supabase
    .from('league_invites')
    .select('*')
    .eq('id', inviteId)
    .single();

  if (fetchError) throw fetchError;
  if (!invite) throw new Error('Invite not found');

  // Check expiry
  if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
    throw new Error('Invite has expired');
  }

  // Update invite status
  const { error: updateError } = await supabase
    .from('league_invites')
    .update({ status: 'accepted' })
    .eq('id', inviteId);

  if (updateError) throw updateError;

  // Join league
  await joinLeague(invite.league_id, userId);
}

export async function declineInvite(inviteId: string): Promise<void> {
  const { error } = await supabase
    .from('league_invites')
    .update({ status: 'declined' })
    .eq('id', inviteId);

  if (error) throw error;
}

export async function joinLeagueByCode(
  inviteCode: string,
  userId: string
): Promise<League> {
  const { data: invite, error: fetchError } = await supabase
    .from('league_invites')
    .select('*, league:leagues(*)')
    .eq('invite_code', inviteCode)
    .eq('status', 'pending')
    .single();

  if (fetchError || !invite) {
    throw new Error('Invalid or expired invite code');
  }

  // Check expiry
  if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
    throw new Error('Invite code has expired');
  }

  // Join league
  await joinLeague(invite.league_id, userId);

  return invite.league as League;
}

// ============ Helpers ============

function generateInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function getRankChange(standing: LeagueStanding): 'up' | 'down' | 'same' {
  if (!standing.previous_rank) return 'same';
  if (standing.rank < standing.previous_rank) return 'up';
  if (standing.rank > standing.previous_rank) return 'down';
  return 'same';
}

export function getRankChangeAmount(standing: LeagueStanding): number {
  if (!standing.previous_rank) return 0;
  return standing.previous_rank - standing.rank;
}
