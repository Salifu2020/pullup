import { supabase } from './supabase';
import { RunMessage } from '../types';

/**
 * Fetch messages for a run
 */
export async function getRunMessages(runId: string): Promise<RunMessage[]> {
  try {
    const { data, error } = await supabase
      .from('run_messages')
      .select(`
        *,
        user:users!run_messages_user_id_fkey(id, name, email, avatar_url)
      `)
      .eq('run_id', runId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data || []) as RunMessage[];
  } catch (error: any) {
    console.error('Error fetching run messages:', error);
    throw error;
  }
}

/**
 * Send a message to a run chat
 */
export async function sendRunMessage(
  runId: string,
  userId: string,
  content: string
): Promise<RunMessage | null> {
  try {
    if (!content.trim()) {
      throw new Error('Message cannot be empty');
    }

    const { data, error } = await supabase
      .from('run_messages')
      .insert({
        run_id: runId,
        user_id: userId,
        content: content.trim(),
      })
      .select(`
        *,
        user:users!run_messages_user_id_fkey(id, name, email, avatar_url)
      `)
      .single();

    if (error) throw error;
    return data as RunMessage;
  } catch (error: any) {
    console.error('Error sending message:', error);
    throw error;
  }
}

/**
 * Delete a message
 */
export async function deleteRunMessage(messageId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('run_messages')
      .delete()
      .eq('id', messageId);

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error deleting message:', error);
    throw error;
  }
}
