import { supabase } from './supabase';
import { SportPosition, UserPosition, UserPositionWithDetails, PreferenceLevel } from '../types';

/**
 * Get all available sport types that have positions defined
 */
export async function getSportTypesWithPositions(): Promise<string[]> {
  const { data, error } = await supabase
    .from('sport_positions')
    .select('sport_type')
    .order('sport_type');

  if (error) {
    console.error('Error fetching sport types:', error);
    throw error;
  }

  // Get unique sport types
  const sportTypes = [...new Set((data || []).map((d: any) => d.sport_type))];
  return sportTypes;
}

/**
 * Get all positions for a specific sport
 */
export async function getPositionsForSport(sportType: string): Promise<SportPosition[]> {
  const { data, error } = await supabase
    .from('sport_positions')
    .select('*')
    .eq('sport_type', sportType)
    .order('display_order');

  if (error) {
    console.error('Error fetching positions:', error);
    throw error;
  }

  return (data || []) as SportPosition[];
}

/**
 * Get all positions grouped by sport
 */
export async function getAllPositionsBySport(): Promise<Record<string, SportPosition[]>> {
  const { data, error } = await supabase
    .from('sport_positions')
    .select('*')
    .order('sport_type')
    .order('display_order');

  if (error) {
    console.error('Error fetching positions:', error);
    throw error;
  }

  const grouped: Record<string, SportPosition[]> = {};
  (data || []).forEach((pos: SportPosition) => {
    if (!grouped[pos.sport_type]) {
      grouped[pos.sport_type] = [];
    }
    grouped[pos.sport_type].push(pos);
  });

  return grouped;
}

/**
 * Get a user's preferred positions
 */
export async function getUserPositions(userId: string): Promise<UserPositionWithDetails[]> {
  const { data, error } = await supabase
    .from('user_positions')
    .select(`
      *,
      position:sport_positions(*)
    `)
    .eq('user_id', userId)
    .order('sport_type')
    .order('preference_level');

  if (error) {
    console.error('Error fetching user positions:', error);
    throw error;
  }

  return (data || []) as UserPositionWithDetails[];
}

/**
 * Get a user's positions for a specific sport
 */
export async function getUserPositionsForSport(
  userId: string,
  sportType: string
): Promise<UserPositionWithDetails[]> {
  const { data, error } = await supabase
    .from('user_positions')
    .select(`
      *,
      position:sport_positions(*)
    `)
    .eq('user_id', userId)
    .eq('sport_type', sportType)
    .order('preference_level');

  if (error) {
    console.error('Error fetching user positions for sport:', error);
    throw error;
  }

  return (data || []) as UserPositionWithDetails[];
}

/**
 * Set a user's position preference
 */
export async function setUserPosition(
  userId: string,
  positionId: string,
  sportType: string,
  preferenceLevel: PreferenceLevel
): Promise<UserPosition> {
  const { data, error } = await supabase
    .from('user_positions')
    .upsert({
      user_id: userId,
      position_id: positionId,
      sport_type: sportType,
      preference_level: preferenceLevel,
    }, {
      onConflict: 'user_id,sport_type,position_id',
    })
    .select()
    .single();

  if (error) {
    console.error('Error setting user position:', error);
    throw error;
  }

  return data as UserPosition;
}

/**
 * Remove a user's position preference
 */
export async function removeUserPosition(
  userId: string,
  positionId: string
): Promise<void> {
  const { error } = await supabase
    .from('user_positions')
    .delete()
    .eq('user_id', userId)
    .eq('position_id', positionId);

  if (error) {
    console.error('Error removing user position:', error);
    throw error;
  }
}

/**
 * Update multiple positions for a user in a sport at once
 */
export async function setUserPositionsForSport(
  userId: string,
  sportType: string,
  positions: Array<{ positionId: string; preferenceLevel: PreferenceLevel }>
): Promise<void> {
  // First, delete existing positions for this sport
  const { error: deleteError } = await supabase
    .from('user_positions')
    .delete()
    .eq('user_id', userId)
    .eq('sport_type', sportType);

  if (deleteError) {
    console.error('Error deleting existing positions:', deleteError);
    throw deleteError;
  }

  // Then insert new positions
  if (positions.length > 0) {
    const { error: insertError } = await supabase
      .from('user_positions')
      .insert(
        positions.map(p => ({
          user_id: userId,
          sport_type: sportType,
          position_id: p.positionId,
          preference_level: p.preferenceLevel,
        }))
      );

    if (insertError) {
      console.error('Error inserting positions:', insertError);
      throw insertError;
    }
  }
}

/**
 * Get formatted positions for display
 */
export function formatUserPositions(positions: UserPositionWithDetails[]): string {
  if (positions.length === 0) return '';
  
  const primary = positions.filter(p => p.preference_level === 1);
  const secondary = positions.filter(p => p.preference_level === 2);
  
  const parts: string[] = [];
  
  if (primary.length > 0) {
    parts.push(primary.map(p => p.position.position_code).join('/'));
  }
  
  if (secondary.length > 0) {
    parts.push(`(${secondary.map(p => p.position.position_code).join('/')})`);
  }
  
  return parts.join(' ');
}

/**
 * Get positions by sport for a user, formatted for display
 */
export function groupPositionsBySport(
  positions: UserPositionWithDetails[]
): Record<string, { primary: SportPosition[]; secondary: SportPosition[]; canPlay: SportPosition[] }> {
  const grouped: Record<string, { primary: SportPosition[]; secondary: SportPosition[]; canPlay: SportPosition[] }> = {};
  
  positions.forEach(pos => {
    if (!grouped[pos.sport_type]) {
      grouped[pos.sport_type] = { primary: [], secondary: [], canPlay: [] };
    }
    
    if (pos.preference_level === 1) {
      grouped[pos.sport_type].primary.push(pos.position);
    } else if (pos.preference_level === 2) {
      grouped[pos.sport_type].secondary.push(pos.position);
    } else {
      grouped[pos.sport_type].canPlay.push(pos.position);
    }
  });
  
  return grouped;
}

/**
 * Get preference level label
 */
export function getPreferenceLevelLabel(level: PreferenceLevel): string {
  switch (level) {
    case 1: return 'Primary';
    case 2: return 'Secondary';
    case 3: return 'Can Play';
    default: return '';
  }
}

/**
 * Get preference level color
 */
export function getPreferenceLevelColor(level: PreferenceLevel): string {
  switch (level) {
    case 1: return '#34C759'; // Green
    case 2: return '#007AFF'; // Blue
    case 3: return '#FF9500'; // Orange
    default: return '#999';
  }
}
