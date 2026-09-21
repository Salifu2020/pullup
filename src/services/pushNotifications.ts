import { supabase } from './supabase';

/**
 * Client-side helpers to read device token rows from Supabase.
 * Actual delivery uses the Expo Push API from Edge Functions (see
 * `supabase/functions/send-waitlist-push`) after `device_tokens` is populated
 * by the app (`registerDeviceToken` in `notifications.ts`).
 * Covered types: waitlist auto-fill, run_starting, friend_hosted_run.
 */

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
}

/**
 * Get device tokens for a user
 */
export async function getUserDeviceTokens(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('device_tokens')
      .select('token')
      .eq('user_id', userId)
      .eq('enabled', true);

    if (error) throw error;

    return (data || []).map((row) => row.token);
  } catch (error) {
    console.error('Error fetching device tokens:', error);
    return [];
  }
}

/**
 * Get device tokens for multiple users
 */
export async function getUsersDeviceTokens(userIds: string[]): Promise<Map<string, string[]>> {
  try {
    const { data, error } = await supabase
      .from('device_tokens')
      .select('user_id, token')
      .in('user_id', userIds)
      .eq('enabled', true);

    if (error) throw error;

    const tokenMap = new Map<string, string[]>();
    (data || []).forEach((row) => {
      const tokens = tokenMap.get(row.user_id) || [];
      tokens.push(row.token);
      tokenMap.set(row.user_id, tokens);
    });

    return tokenMap;
  } catch (error) {
    console.error('Error fetching device tokens:', error);
    return new Map();
  }
}

/**
 * Get device tokens for run participants (excluding the sender)
 */
export async function getRunParticipantTokens(
  runId: string,
  excludeUserId?: string
): Promise<string[]> {
  try {
    // Get all participants for the run
    const { data: participants, error: participantsError } = await supabase
      .from('run_participants')
      .select('user_id')
      .eq('run_id', runId);

    if (participantsError) throw participantsError;

    const userIds = (participants || [])
      .map((p) => p.user_id)
      .filter((id) => id !== excludeUserId);

    if (userIds.length === 0) return [];

    // Get device tokens for all participants
    const { data: tokens, error: tokensError } = await supabase
      .from('device_tokens')
      .select('token')
      .in('user_id', userIds)
      .eq('enabled', true);

    if (tokensError) throw tokensError;

    return (tokens || []).map((row) => row.token);
  } catch (error) {
    console.error('Error fetching run participant tokens:', error);
    return [];
  }
}

