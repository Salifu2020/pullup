import { supabase } from './supabase';
import { WaitlistParticipant } from '../types';

export interface WaitlistInfo {
  waitlist: WaitlistParticipant[];
  count: number;
  userPosition: number | null;
}

/**
 * Get waitlist for a run
 */
export async function getRunWaitlist(runId: string): Promise<WaitlistParticipant[]> {
  try {
    const { data, error } = await supabase
      .from('run_waitlist')
      .select(`
        *,
        user:users(id, name, email, avatar_url)
      `)
      .eq('run_id', runId)
      .order('position', { ascending: true });

    if (error) throw error;
    return (data || []) as WaitlistParticipant[];
  } catch (error: any) {
    console.error('Error fetching waitlist:', error);
    throw error;
  }
}

/**
 * Get waitlist count for a run
 */
export async function getWaitlistCount(runId: string): Promise<number> {
  try {
    const { count, error } = await supabase
      .from('run_waitlist')
      .select('*', { count: 'exact', head: true })
      .eq('run_id', runId);

    if (error) throw error;
    return count || 0;
  } catch (error: any) {
    console.error('Error fetching waitlist count:', error);
    throw error;
  }
}

/**
 * Get comprehensive waitlist info for a run including user's position
 */
export async function getWaitlistInfo(runId: string, userId?: string): Promise<WaitlistInfo> {
  try {
    const waitlist = await getRunWaitlist(runId);
    const count = waitlist.length;
    
    let userPosition: number | null = null;
    if (userId) {
      const userEntry = waitlist.find(w => w.user_id === userId);
      userPosition = userEntry?.position || null;
    }
    
    return {
      waitlist,
      count,
      userPosition,
    };
  } catch (error: any) {
    console.error('Error fetching waitlist info:', error);
    throw error;
  }
}

/**
 * Check if user is on waitlist for a run
 */
export async function isUserOnWaitlist(runId: string, userId: string): Promise<WaitlistParticipant | null> {
  try {
    const { data, error } = await supabase
      .from('run_waitlist')
      .select(`
        *,
        user:users(id, name, email, avatar_url)
      `)
      .eq('run_id', runId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    return data as WaitlistParticipant | null;
  } catch (error: any) {
    console.error('Error checking waitlist status:', error);
    throw error;
  }
}

/**
 * Join waitlist for a run
 */
export async function joinWaitlist(runId: string, userId: string): Promise<WaitlistParticipant> {
  try {
    const { data, error } = await supabase
      .from('run_waitlist')
      .insert({
        run_id: runId,
        user_id: userId,
      })
      .select(`
        *,
        user:users(id, name, email, avatar_url)
      `)
      .single();

    if (error) throw error;
    return data as WaitlistParticipant;
  } catch (error: any) {
    console.error('Error joining waitlist:', error);
    throw error;
  }
}

/**
 * Leave waitlist for a run
 */
export async function leaveWaitlist(runId: string, userId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('run_waitlist')
      .delete()
      .eq('run_id', runId)
      .eq('user_id', userId);

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error leaving waitlist:', error);
    throw error;
  }
}

/**
 * Get next user from waitlist (for auto-join when spot opens)
 */
export async function getNextWaitlistUser(runId: string): Promise<WaitlistParticipant | null> {
  try {
    const { data, error } = await supabase
      .from('run_waitlist')
      .select(`
        *,
        user:users(id, name, email, avatar_url)
      `)
      .eq('run_id', runId)
      .order('position', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data as WaitlistParticipant | null;
  } catch (error: any) {
    console.error('Error getting next waitlist user:', error);
    throw error;
  }
}

/**
 * Manually trigger auto-fill from waitlist for a run
 * This calls the database function that fills available spots from the waitlist
 * respecting position order
 * @returns The number of spots that were filled
 */
export async function triggerAutoFillFromWaitlist(runId: string): Promise<number> {
  try {
    const { data, error } = await supabase
      .rpc('auto_fill_from_waitlist', { p_run_id: runId });

    if (error) throw error;
    return data || 0;
  } catch (error: any) {
    console.error('Error triggering auto-fill from waitlist:', error);
    throw error;
  }
}

/**
 * Promote a specific user from waitlist to participant
 * This removes them from waitlist and adds them to participants
 */
export async function promoteFromWaitlist(
  runId: string,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // First, check if the user is on the waitlist
    const waitlistEntry = await isUserOnWaitlist(runId, userId);
    if (!waitlistEntry) {
      return { success: false, error: 'User is not on the waitlist' };
    }

    // Check if there's space in the run
    const { data: run, error: runError } = await supabase
      .from('runs')
      .select('max_players, status')
      .eq('id', runId)
      .single();

    if (runError) throw runError;
    if (!run) {
      return { success: false, error: 'Run not found' };
    }

    if (run.status !== 'active') {
      return { success: false, error: 'Run is not active' };
    }

    // Get current participant count
    const { count: participantCount, error: countError } = await supabase
      .from('run_participants')
      .select('*', { count: 'exact', head: true })
      .eq('run_id', runId);

    if (countError) throw countError;

    if ((participantCount || 0) >= run.max_players) {
      return { success: false, error: 'Run is full' };
    }

    // Add to participants
    const { error: insertError } = await supabase
      .from('run_participants')
      .insert({
        run_id: runId,
        user_id: userId,
        checked_in: false,
      });

    if (insertError) {
      if (insertError.code === '23505') {
        // Unique constraint violation - already a participant
        return { success: false, error: 'User is already a participant' };
      }
      throw insertError;
    }

    // Remove from waitlist (this will trigger position updates via the existing trigger)
    await leaveWaitlist(runId, userId);

    // Create notification
    await supabase.from('notifications').insert({
      user_id: userId,
      type: 'participant_joined',
      title: 'Spot Available!',
      message: 'A spot opened up in a run you were waiting for. You\'ve been automatically added!',
      data: {
        run_id: runId,
        waitlist_position: waitlistEntry.position,
        auto_filled: true,
      },
    });

    return { success: true };
  } catch (error: any) {
    console.error('Error promoting from waitlist:', error);
    return { success: false, error: error.message || 'Failed to promote from waitlist' };
  }
}

/**
 * Subscribe to waitlist changes for a run
 */
export function subscribeToWaitlistChanges(
  runId: string,
  callback: (waitlist: WaitlistParticipant[]) => void
) {
  const channel = supabase
    .channel(`waitlist_${runId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'run_waitlist',
        filter: `run_id=eq.${runId}`,
      },
      async () => {
        // Fetch updated waitlist
        try {
          const waitlist = await getRunWaitlist(runId);
          callback(waitlist);
        } catch (error) {
          console.error('Error fetching waitlist on change:', error);
        }
      }
    )
    .subscribe();

  return () => {
    channel.unsubscribe();
  };
}
