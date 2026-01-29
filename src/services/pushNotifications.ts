import { supabase } from './supabase';

/**
 * Send push notification to user(s)
 * This should be called from a Supabase Edge Function or backend service
 * For now, this is a placeholder that shows the structure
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

/**
 * NOTE: To actually send push notifications, you'll need to:
 * 
 * 1. Create a Supabase Edge Function or backend service
 * 2. Use Expo Push Notification API: https://docs.expo.dev/push-notifications/sending-notifications/
 * 
 * Example Edge Function structure:
 * 
 * ```typescript
 * import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
 * 
 * const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
 * 
 * serve(async (req) => {
 *   const { tokens, title, body, data } = await req.json();
 *   
 *   const messages = tokens.map(token => ({
 *     to: token,
 *     sound: 'default',
 *     title,
 *     body,
 *     data,
 *   }));
 *   
 *   const response = await fetch(EXPO_PUSH_URL, {
 *     method: 'POST',
 *     headers: {
 *       'Accept': 'application/json',
 *       'Accept-Encoding': 'gzip, deflate',
 *       'Content-Type': 'application/json',
 *     },
 *     body: JSON.stringify(messages),
 *   });
 *   
 *   return new Response(JSON.stringify(await response.json()), {
 *     headers: { 'Content-Type': 'application/json' },
 *   });
 * });
 * ```
 * 
 * Then call this function from database triggers or your app when events occur.
 */
