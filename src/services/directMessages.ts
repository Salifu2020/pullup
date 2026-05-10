import { supabase } from './supabase';
import { User } from '../types';
import { getConnectionStatus } from './userConnections';

export interface Conversation {
  id: string;
  user_a: string;
  user_b: string;
  last_message_at: string;
  created_at: string;
  other_user?: User;
  last_message?: DirectMessage;
  unread_count?: number;
}

export interface DirectMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  read_at: string | null;
  delivered_at: string | null;
  created_at: string;
  edited_at?: string | null;
  reactions?: Record<string, string[]>;
  sender?: User;
}

/** Client-only status for optimistic/failed messages */
export type LocalMessageStatus = 'sending' | 'failed';

export interface LocalMessage extends DirectMessage {
  _localStatus?: LocalMessageStatus;
}

/** Delivery status for sent messages: Sent → Delivered → Seen */
export type DeliveryStatus = 'sent' | 'delivered' | 'seen';

export function getDeliveryStatus(msg: DirectMessage): DeliveryStatus | null {
  if (msg.read_at) return 'seen';
  if (msg.delivered_at) return 'delivered';
  return 'sent';
}

/** Error thrown when messaging fails. */
export class MessagingUnavailableError extends Error {
  constructor(message: string = 'Messaging is not available right now. Please try again later.') {
    super(message);
    this.name = 'MessagingUnavailableError';
  }
}

/** Stable key for a conversation between two users. */
function conversationKey(userA: string, userB: string): string {
  return userA < userB ? `${userA}_${userB}` : `${userB}_${userA}`;
}

async function assertNotBlocked(senderId: string, recipientId: string): Promise<void> {
  const connection = await getConnectionStatus(senderId, recipientId);
  if (connection?.status === 'blocked') {
    throw new MessagingUnavailableError('You cannot message this user.');
  }
}

/**
 * Get or create a conversation between two users.
 * Uses notifications table (option 6) - no DB insert, returns virtual conversation.
 */
export async function getOrCreateConversation(
  userId: string,
  friendId: string
): Promise<Conversation> {
  const [userA, userB] = userId < friendId ? [userId, friendId] : [friendId, userId];
  const key = conversationKey(userA, userB);
  return {
    id: key,
    user_a: userA,
    user_b: userB,
    last_message_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };
}

/**
 * Get all conversations for a user. Uses notifications table (visible to PostgREST).
 */
export async function getConversations(userId: string): Promise<Conversation[]> {
  const { data: rows, error } = await supabase
    .from('notifications')
    .select('id, message, read, created_at, data')
    .eq('user_id', userId)
    .eq('type', 'direct_message')
    .order('created_at', { ascending: false });

  if (error) return [];
  if (!rows?.length) return [];

  const byKey = new Map<string, { last: any; unread: number; otherId: string }>();
  for (const r of rows as any[]) {
    const key = r.data?.conversation_key;
    if (!key) continue;
    const otherId = r.data?.sender_id === userId ? r.data?.recipient_id : r.data?.sender_id;
    const existing = byKey.get(key);
    const isFromOther = r.data?.sender_id !== userId;
    const unread = isFromOther && !r.read ? 1 : 0;
    if (!existing) {
      const readAt = r.data?.sender_id === userId
        ? (r.data?.read_by_recipient_at || null)
        : (r.read ? r.created_at : null);
      const deliveredAt = r.data?.sender_id === userId ? (r.data?.delivered_at || null) : null;
      byKey.set(key, {
        last: {
          id: r.id,
          message: r.message,
          created_at: r.created_at,
          sender_id: r.data?.sender_id,
          read_at: readAt,
          delivered_at: deliveredAt,
        },
        unread,
        otherId: otherId || '',
      });
    } else {
      existing.unread += unread;
    }
  }

  const enriched: Conversation[] = [];
  for (const [key, v] of byKey) {
    const [ua, ub] = key.split('_');
    const otherId = v.otherId || (ua === userId ? ub : ua);
    const { data: otherUser } = await supabase
      .from('users')
      .select('id, name, email, avatar_url, skill_level')
      .eq('id', otherId)
      .single();

    enriched.push({
      id: key,
      user_a: ua,
      user_b: ub,
      last_message_at: v.last?.created_at || new Date().toISOString(),
      created_at: v.last?.created_at || new Date().toISOString(),
      other_user: otherUser as User | undefined,
      last_message: v.last
        ? {
            id: v.last.id,
            conversation_id: key,
            sender_id: v.last.sender_id,
            content: v.last.message,
            read_at: v.last.read_at ?? null,
            delivered_at: v.last.delivered_at ?? null,
            created_at: v.last.created_at,
          }
        : undefined,
      unread_count: v.unread,
    });
  }
  enriched.sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime());
  return enriched;
}

/**
 * Get messages for a conversation.
 */
export async function getMessages(
  conversationId: string,
  limit: number = 50,
  before?: string
): Promise<DirectMessage[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from('notifications')
    .select('id, message, read, created_at, data')
    .eq('user_id', user.id)
    .eq('type', 'direct_message')
    .contains('data', { conversation_key: conversationId })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (before) query = query.lt('created_at', before);

  const { data: rows, error } = await query;
  if (error) return [];
  if (!rows?.length) return [];

  const senderIds = [...new Set((rows as any[]).map((r) => r.data?.sender_id).filter(Boolean))];
  const senders: Record<string, User> = {};
  for (const sid of senderIds) {
    const { data: u } = await supabase.from('users').select('id, name, avatar_url').eq('id', sid).single();
    if (u) senders[sid] = u as User;
  }

  const msgs = (rows as any[])
    .reverse()
    .map((r) => {
      const isFromMe = r.data?.sender_id === user.id;
      const readAt = isFromMe
        ? (r.data?.read_by_recipient_at || null)
        : (r.read ? r.created_at : null);
      const deliveredAt = isFromMe ? (r.data?.delivered_at || null) : null;
      const editedAt = r.data?.edited_at || null;
      const reactions = (r.data?.reactions || {}) as Record<string, string[]>;
      return {
        id: r.id,
        conversation_id: conversationId,
        sender_id: r.data?.sender_id || '',
        content: r.message || '',
        read_at: readAt,
        delivered_at: deliveredAt,
        created_at: r.created_at,
        edited_at: editedAt,
        reactions,
        sender: senders[r.data?.sender_id],
      };
    });
  return msgs;
}

/**
 * Send a direct message. Inserts sender's copy; trigger creates recipient's copy.
 */
export async function sendMessage(
  conversationId: string,
  senderId: string,
  content: string
): Promise<DirectMessage> {
  const [userA, userB] = conversationId.split('_');
  const recipientId = userA === senderId ? userB : userA;

  await assertNotBlocked(senderId, recipientId);

  const { data: row, error } = await supabase
    .from('notifications')
    .insert({
      user_id: senderId,
      type: 'direct_message',
      title: 'You',
      message: content.trim(),
      data: {
        conversation_key: conversationId,
        sender_id: senderId,
        recipient_id: recipientId,
      },
      read: true,
    })
    .select('id, message, created_at, data')
    .single();

  if (error) throw new MessagingUnavailableError(error.message);

  const r = row as any;
  const { data: sender } = await supabase.from('users').select('id, name, avatar_url').eq('id', senderId).single();
  return {
    id: r.id,
    conversation_id: conversationId,
    sender_id: senderId,
    content: r.message,
    read_at: null,
    delivered_at: r.data?.delivered_at || null, // Trigger sets this when recipient copy is created
    created_at: r.created_at,
    reactions: (r.data?.reactions || {}) as Record<string, string[]>,
    sender: sender as User | undefined,
  };
}

/**
 * Toggle a reaction on a message (adds if missing, removes if already reacted).
 * Keeps sender/recipient copies in sync via RPC.
 */
export async function toggleReaction(messageId: string, emoji: string): Promise<void> {
  const { error } = await supabase.rpc('toggle_message_reaction', {
    p_notification_id: messageId,
    p_emoji: emoji,
  });
  if (error) throw new MessagingUnavailableError(error.message);
}

/**
 * Mark messages as read.
 */
export async function markMessagesAsRead(
  conversationId: string,
  userId: string
): Promise<void> {
  await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId)
    .eq('type', 'direct_message')
    .contains('data', { conversation_key: conversationId })
    .eq('read', false);
}

/**
 * Delete a message (user's view only - removes only current user's copy).
 */
export async function deleteMessage(messageId: string): Promise<void> {
  await supabase.from('notifications').delete().eq('id', messageId);
}

/**
 * Unsend a message (deletes for both sender and recipient).
 * Only the sender can unsend.
 */
export async function unsendMessage(messageId: string, senderId: string): Promise<void> {
  const { error } = await supabase.rpc('unsend_direct_message', {
    p_notification_id: messageId,
  });
  if (error) throw new MessagingUnavailableError(error.message);
}

/**
 * Edit a message (updates for both sender and recipient).
 * Only the sender can edit; text messages only (no images/voice).
 */
export async function updateMessage(
  messageId: string,
  senderId: string,
  newContent: string
): Promise<DirectMessage> {
  const { error } = await supabase.rpc('edit_direct_message', {
    p_notification_id: messageId,
    p_new_content: newContent.trim(),
  });
  if (error) throw new MessagingUnavailableError(error.message);

  const { data: sender } = await supabase.from('users').select('id, name, avatar_url').eq('id', senderId).single();
  return {
    id: messageId,
    conversation_id: '', // Caller should merge with existing
    sender_id: senderId,
    content: newContent.trim(),
    read_at: null,
    delivered_at: null,
    created_at: '', // Original preserved in UI
    edited_at: new Date().toISOString(),
    sender: sender as User | undefined,
  };
}

/**
 * Delete a conversation (all of user's messages in it).
 */
export async function deleteConversation(conversationId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from('notifications')
    .delete()
    .eq('user_id', user.id)
    .eq('type', 'direct_message')
    .contains('data', { conversation_key: conversationId });
}

/**
 * Get total unread count.
 */
export async function getTotalUnreadCount(userId: string): Promise<number> {
  const { data: rows, error } = await supabase
    .from('notifications')
    .select('id, data')
    .eq('user_id', userId)
    .eq('type', 'direct_message')
    .eq('read', false);

  if (error) return 0;
  return ((rows || []) as any[]).filter((r) => r.data?.sender_id !== userId).length;
}
