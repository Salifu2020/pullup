import { supabase } from './supabase';
import { UserConnection, ConnectionStatus, User } from '../types';

/**
 * Send a friend request to another user
 */
export async function sendFriendRequest(userId: string, friendId: string): Promise<UserConnection> {
  if (userId === friendId) {
    throw new Error('Cannot send friend request to yourself');
  }

  // Check if connection already exists
  const { data: existing, error: checkError } = await supabase
    .from('user_connections')
    .select('*')
    .or(`and(user_id.eq.${userId},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${userId})`)
    .single();

  if (checkError && checkError.code !== 'PGRST116') {
    // PGRST116 is "no rows returned", which is fine
    throw checkError;
  }

  if (existing) {
    if (existing.status === 'accepted') {
      throw new Error('Already friends with this user');
    }
    if (existing.status === 'pending' && existing.user_id === userId) {
      throw new Error('Friend request already sent');
    }
    if (existing.status === 'pending' && existing.friend_id === userId) {
      // Accept the existing request
      return acceptFriendRequest(existing.id);
    }
    if (existing.status === 'blocked') {
      throw new Error('Cannot send friend request to blocked user');
    }
  }

  const { data, error } = await supabase
    .from('user_connections')
    .insert({
      user_id: userId,
      friend_id: friendId,
      status: 'pending',
    })
    .select()
    .single();

  if (error) throw error;
  return data as UserConnection;
}

/**
 * Accept a friend request
 */
export async function acceptFriendRequest(connectionId: string): Promise<UserConnection> {
  const { data, error } = await supabase
    .from('user_connections')
    .update({ status: 'accepted' })
    .eq('id', connectionId)
    .select()
    .single();

  if (error) throw error;
  return data as UserConnection;
}

/**
 * Reject or cancel a friend request
 */
export async function rejectFriendRequest(connectionId: string): Promise<void> {
  const { error } = await supabase
    .from('user_connections')
    .delete()
    .eq('id', connectionId);

  if (error) throw error;
}

/**
 * Remove a friend (unfriend)
 */
export async function removeFriend(userId: string, friendId: string): Promise<void> {
  const { error } = await supabase
    .from('user_connections')
    .delete()
    .or(`and(user_id.eq.${userId},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${userId})`);

  if (error) throw error;
}

/**
 * Block a user
 */
export async function blockUser(userId: string, friendId: string): Promise<UserConnection> {
  // First, delete any existing connections
  await removeFriend(userId, friendId);

  // Create a blocked connection
  const { data, error } = await supabase
    .from('user_connections')
    .insert({
      user_id: userId,
      friend_id: friendId,
      status: 'blocked',
    })
    .select()
    .single();

  if (error) throw error;
  return data as UserConnection;
}

/**
 * Unblock a user
 */
export async function unblockUser(userId: string, friendId: string): Promise<void> {
  const { error } = await supabase
    .from('user_connections')
    .delete()
    .eq('user_id', userId)
    .eq('friend_id', friendId)
    .eq('status', 'blocked');

  if (error) throw error;
}

/**
 * Get connection status between two users
 */
export async function getConnectionStatus(
  userId: string,
  friendId: string
): Promise<UserConnection | null> {
  const { data, error } = await supabase
    .from('user_connections')
    .select('*')
    .or(`and(user_id.eq.${userId},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${userId})`)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      // No connection found
      return null;
    }
    throw error;
  }

  return data as UserConnection;
}

/**
 * Get all friends for a user
 */
export async function getFriends(userId: string): Promise<User[]> {
  const { data, error } = await supabase
    .from('user_connections')
    .select(`
      friend:users!user_connections_friend_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'accepted');

  if (error) throw error;

  // Also get connections where user is the friend
  const { data: data2, error: error2 } = await supabase
    .from('user_connections')
    .select(`
      user:users!user_connections_user_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `)
    .eq('friend_id', userId)
    .eq('status', 'accepted');

  if (error2) throw error2;

  const friends1 = (data || []).map((item: any) => item.friend).filter(Boolean);
  const friends2 = (data2 || []).map((item: any) => item.user).filter(Boolean);

  // Combine and deduplicate
  const allFriends = [...friends1, ...friends2];
  const uniqueFriends = Array.from(
    new Map(allFriends.map((friend: User) => [friend.id, friend])).values()
  );

  return uniqueFriends as User[];
}

/**
 * Get pending friend requests (incoming)
 */
export async function getPendingFriendRequests(userId: string): Promise<(UserConnection & { user: User })[]> {
  const { data, error } = await supabase
    .from('user_connections')
    .select(`
      *,
      user:users!user_connections_user_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `)
    .eq('friend_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []) as (UserConnection & { user: User })[];
}

/**
 * Get sent friend requests (outgoing)
 */
export async function getSentFriendRequests(userId: string): Promise<(UserConnection & { friend: User })[]> {
  const { data, error } = await supabase
    .from('user_connections')
    .select(`
      *,
      friend:users!user_connections_friend_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []) as (UserConnection & { friend: User })[];
}

/**
 * Get friends count for a user
 */
export async function getFriendsCount(userId: string): Promise<number> {
  const friends = await getFriends(userId);
  return friends.length;
}

/**
 * Check if two users are friends
 */
export async function areFriends(userId: string, friendId: string): Promise<boolean> {
  const connection = await getConnectionStatus(userId, friendId);
  return connection?.status === 'accepted' || false;
}

/**
 * Get friends who are going to a specific run
 */
export async function getFriendsGoingToRun(userId: string, runId: string): Promise<User[]> {
  // Get all friends
  const friends = await getFriends(userId);
  const friendIds = friends.map(f => f.id);

  if (friendIds.length === 0) {
    return [];
  }

  // Get participants of the run who are also friends
  const { data, error } = await supabase
    .from('run_participants')
    .select(`
      user:users!run_participants_user_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `)
    .eq('run_id', runId)
    .in('user_id', friendIds);

  if (error) throw error;

  return (data || []).map((item: any) => item.user).filter(Boolean) as User[];
}
