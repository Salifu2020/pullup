import { supabase } from './supabase';
import type { CarpoolRole } from '../types';

export interface CarpoolParticipant {
  id: string;
  run_id: string;
  user_id: string;
  carpool_role: CarpoolRole;
  carpool_seats?: number | null;
  carpool_notes?: string | null;
  user?: {
    id: string;
    name?: string;
    avatar_url?: string;
  };
}

/**
 * Set or clear carpool role for the current user on a run.
 * Only callable by run participants.
 */
export async function setCarpoolRole(
  runId: string,
  userId: string,
  role: CarpoolRole | null,
  options?: { seats?: number; notes?: string }
): Promise<{ error: Error | null }> {
  const updates: Record<string, unknown> = {
    carpool_role: role,
    carpool_seats: role === 'driver' && options?.seats != null ? options.seats : null,
    carpool_notes: options?.notes?.trim() || null,
  };

  const { error } = await supabase
    .from('run_participants')
    .update(updates)
    .eq('run_id', runId)
    .eq('user_id', userId);

  return { error: error || null };
}

/**
 * Get drivers and passengers for a run.
 */
export async function getCarpoolParticipants(runId: string): Promise<{
  drivers: CarpoolParticipant[];
  passengers: CarpoolParticipant[];
}> {
  const { data, error } = await supabase
    .from('run_participants')
    .select(`
      id, run_id, user_id, carpool_role, carpool_seats, carpool_notes,
      user:users(id, name, avatar_url)
    `)
    .eq('run_id', runId)
    .not('carpool_role', 'is', null);

  if (error) {
    console.error('Error fetching carpool participants:', error);
    return { drivers: [], passengers: [] };
  }

  const drivers = (data || []).filter((p) => p.carpool_role === 'driver') as CarpoolParticipant[];
  const passengers = (data || []).filter((p) => p.carpool_role === 'passenger') as CarpoolParticipant[];

  return { drivers, passengers };
}
