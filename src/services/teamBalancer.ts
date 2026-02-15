import { supabase } from './supabase';

export interface TeamPlayer {
  id: string;
  name: string;
  avatar_url?: string;
  skill_level?: string;
  positions?: string[]; // position codes
}

export interface Team {
  name: string;
  players: TeamPlayer[];
  averageSkill: number;
}

const SKILL_VALUES: Record<string, number> = {
  pro: 4,
  advanced: 3,
  intermediate: 2,
  beginner: 1,
};

function getSkillValue(level?: string): number {
  if (!level) return 2; // default to intermediate
  return SKILL_VALUES[level] ?? 2;
}

/**
 * Fetch participants with their skill levels and preferred positions for a given run.
 */
export async function getRunParticipants(runId: string): Promise<TeamPlayer[]> {
  const { data, error } = await supabase
    .from('run_participants')
    .select('user_id, user:users(id, name, avatar_url, skill_level)')
    .eq('run_id', runId);

  if (error || !data) return [];

  const players: TeamPlayer[] = [];
  for (const row of data as any[]) {
    const u = row.user;
    if (!u) continue;

    // Fetch preferred positions for this user
    let positions: string[] = [];
    try {
      const { data: posData } = await supabase
        .from('user_positions')
        .select('position:sport_positions(position_code)')
        .eq('user_id', u.id)
        .order('preference_level', { ascending: true });
      if (posData) {
        positions = (posData as any[])
          .map((p) => p.position?.position_code)
          .filter(Boolean);
      }
    } catch {
      // positions remain empty
    }

    players.push({
      id: u.id,
      name: u.name || 'Player',
      avatar_url: u.avatar_url,
      skill_level: u.skill_level,
      positions,
    });
  }

  return players;
}

/**
 * Generate N balanced teams from a list of players.
 * Uses a greedy "snake draft" approach sorted by skill.
 */
export function generateBalancedTeams(
  players: TeamPlayer[],
  teamCount: number = 2
): Team[] {
  if (players.length === 0 || teamCount < 2) return [];

  // Sort by skill descending
  const sorted = [...players].sort(
    (a, b) => getSkillValue(b.skill_level) - getSkillValue(a.skill_level)
  );

  // Initialize teams
  const teams: Team[] = Array.from({ length: teamCount }, (_, i) => ({
    name: `Team ${String.fromCharCode(65 + i)}`, // A, B, C, ...
    players: [],
    averageSkill: 0,
  }));

  // Snake draft: round 1 → 0,1,2...N-1; round 2 → N-1,...,1,0; etc.
  let forward = true;
  let teamIdx = 0;

  for (const player of sorted) {
    teams[teamIdx].players.push(player);

    if (forward) {
      teamIdx++;
      if (teamIdx >= teamCount) {
        teamIdx = teamCount - 1;
        forward = false;
      }
    } else {
      teamIdx--;
      if (teamIdx < 0) {
        teamIdx = 0;
        forward = true;
      }
    }
  }

  // Compute average skill
  for (const team of teams) {
    if (team.players.length > 0) {
      const total = team.players.reduce((sum, p) => sum + getSkillValue(p.skill_level), 0);
      team.averageSkill = Math.round((total / team.players.length) * 10) / 10;
    }
  }

  return teams;
}

/**
 * Shuffle players and re-balance. Useful for a "re-roll" action.
 */
export function shuffleAndBalance(
  players: TeamPlayer[],
  teamCount: number = 2
): Team[] {
  const shuffled = [...players].sort(() => Math.random() - 0.5);
  // Add slight randomisation within skill tiers
  return generateBalancedTeams(shuffled, teamCount);
}
