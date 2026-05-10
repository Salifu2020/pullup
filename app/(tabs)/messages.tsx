import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Alert,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../src/contexts/AuthContext';
import { useNotificationCenter } from '../../src/contexts/NotificationCenterContext';
import {
  getConversations,
  deleteConversation,
  Conversation,
} from '../../src/services/directMessages';
import { supabase } from '../../src/services/supabase';
import { EmptyState } from '../../src/components/EmptyState';
import { AnimatedPressable } from '../../src/components/AnimatedPressable';
import { AnimatedListItem, FadeInView } from '../../src/components/AnimatedList';
import { MessagesScreenSkeleton } from '../../src/components/SkeletonLoader';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { T, Colors, FontSize, FontWeight } from '../../src/styles/typography';
import { CHAT_PITCH_BASE } from '../../src/components/ChatPitchBackground';
import { isRunShareContent } from '../../src/utils/shareLinks';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const PINNED_STORAGE_KEY = '@pullup_pinned_conversations';

// ── Helpers ──────────────────────────────────────────────────

function timeAgo(dateString: string): string {
  const now = Date.now();
  const then = new Date(dateString).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return 'Now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Considers a user "active" if the last message was within 15 minutes */
function isRecentlyActive(lastMessageAt: string | undefined): boolean {
  if (!lastMessageAt) return false;
  const diff = Date.now() - new Date(lastMessageAt).getTime();
  return diff < 15 * 60 * 1000;
}

function formatLastMessage(msg: any, userId?: string): string {
  if (!msg) return 'No messages yet';
  const content = msg.content || '';
  if (content.startsWith('__IMG__|')) return '📷 Photo';
  if (content.startsWith('__VOICE__|')) return '🎤 Voice message';
  if (isRunShareContent(content)) return '⚽ Shared a run';
  const prefix = msg.sender_id === userId ? 'You: ' : '';
  return prefix + content;
}

// ── Notification Bell ────────────────────────────────────────

function NotificationBell() {
  const { unreadCount, openSheet } = useNotificationCenter();
  return (
    <TouchableOpacity
      onPress={openSheet}
      style={styles.notifBtn}
      accessibilityRole="button"
      accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
    >
      <Ionicons name="notifications-outline" size={18} color="rgba(255,255,255,0.6)" />
      {unreadCount > 0 && (
        <View style={styles.notifBadge}>
          <Text style={styles.notifBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── Swipeable Conversation Row ──────────────────────────────

function SwipeableRow({
  children,
  onDelete,
  onPin,
  isPinned,
}: {
  children: React.ReactNode;
  onDelete: () => void;
  onPin: () => void;
  isPinned: boolean;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const isOpen = useRef(false);

  const panResponderRef = useRef<{ startX: number; currentX: number }>({ startX: 0, currentX: 0 });

  const handleTouchStart = (e: any) => {
    panResponderRef.current.startX = e.nativeEvent.pageX;
    panResponderRef.current.currentX = e.nativeEvent.pageX;
  };

  const handleTouchMove = (e: any) => {
    const dx = e.nativeEvent.pageX - panResponderRef.current.startX;
    panResponderRef.current.currentX = e.nativeEvent.pageX;

    if (isOpen.current) {
      const newVal = Math.min(0, Math.max(-160, -160 + dx));
      translateX.setValue(newVal);
    } else {
      if (dx < -10) {
        const newVal = Math.min(0, Math.max(-160, dx));
        translateX.setValue(newVal);
      }
    }
  };

  const handleTouchEnd = () => {
    const dx = panResponderRef.current.currentX - panResponderRef.current.startX;

    if (isOpen.current) {
      if (dx > 40) {
        // Close
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, tension: 200, friction: 20 }).start();
        isOpen.current = false;
      } else {
        // Keep open
        Animated.spring(translateX, { toValue: -160, useNativeDriver: true, tension: 200, friction: 20 }).start();
      }
    } else {
      if (dx < -50) {
        // Open
        Animated.spring(translateX, { toValue: -160, useNativeDriver: true, tension: 200, friction: 20 }).start();
        isOpen.current = true;
      } else {
        // Snap back
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, tension: 200, friction: 20 }).start();
      }
    }
  };

  const close = () => {
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true, tension: 200, friction: 20 }).start();
    isOpen.current = false;
  };

  return (
    <View style={styles.swipeContainer}>
      {/* Background actions */}
      <View style={styles.swipeActionsRow}>
        <TouchableOpacity
          style={styles.swipePinAction}
          onPress={() => {
            close();
            onPin();
          }}
          activeOpacity={0.8}
        >
          <Ionicons name={isPinned ? 'pin-outline' : 'pin'} size={20} color="#fff" />
          <Text style={styles.swipeActionText}>{isPinned ? 'Unpin' : 'Pin'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.swipeDeleteAction}
          onPress={() => {
            close();
            onDelete();
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="trash" size={20} color="#fff" />
          <Text style={styles.swipeActionText}>Delete</Text>
        </TouchableOpacity>
      </View>

      {/* Foreground card */}
      <Animated.View
        style={{
          transform: [{ translateX }],
          backgroundColor: Colors.surfaceCard,
          borderRadius: 20,
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </Animated.View>
    </View>
  );
}

// ── Main Screen ──────────────────────────────────────────────

export default function MessagesTabScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());

  // ── Load pinned conversations from storage ────────────────
  useEffect(() => {
    AsyncStorage.getItem(PINNED_STORAGE_KEY)
      .then((val) => {
        if (val) {
          try {
            setPinnedIds(new Set(JSON.parse(val)));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  const savePinnedIds = useCallback(async (ids: Set<string>) => {
    setPinnedIds(ids);
    try {
      await AsyncStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
    } catch {}
  }, []);

  const fetchConversations = useCallback(async () => {
    if (!user) return;
    try {
      const data = await getConversations(user.id);
      setConversations(data);
    } catch (error) {
      console.error('Error fetching conversations:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // ── Realtime: refresh list when DMs change (new message, read receipt, unsend, etc.)
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel(`conversation-list-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          if (payload.new?.type === 'direct_message') {
            fetchConversations();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          if (payload.new?.type === 'direct_message') {
            fetchConversations();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          if (payload.old?.type === 'direct_message') {
            fetchConversations();
          }
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [user, fetchConversations]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchConversations();
  };

  // ── Filter & sort conversations ───────────────────────────

  const sortedConversations = useMemo(() => {
    let filtered = conversations;

    // Search filter
    const q = searchQuery.trim().toLowerCase();
    if (q.length > 0) {
      filtered = filtered.filter((c) => {
        const name = (c.other_user?.name || '').toLowerCase();
        const email = (c.other_user?.email || '').toLowerCase();
        return name.includes(q) || email.includes(q);
      });
    }

    // Sort: pinned first, then by last_message_at
    return [...filtered].sort((a, b) => {
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime();
    });
  }, [conversations, searchQuery, pinnedIds]);

  // ── Actions ───────────────────────────────────────────────

  const handleTogglePin = useCallback(
    (conversationId: string) => {
      mediumHaptic();
      const next = new Set(pinnedIds);
      if (next.has(conversationId)) {
        next.delete(conversationId);
      } else {
        next.add(conversationId);
      }
      savePinnedIds(next);
    },
    [pinnedIds, savePinnedIds]
  );

  const handleDelete = useCallback(
    (conversationId: string, friendName: string) => {
      Alert.alert(
        'Delete Conversation',
        `Delete your conversation with ${friendName}? This cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              try {
                await deleteConversation(conversationId);
                successHaptic();
                setConversations((prev) => prev.filter((c) => c.id !== conversationId));
                // Remove from pinned if needed
                if (pinnedIds.has(conversationId)) {
                  const next = new Set(pinnedIds);
                  next.delete(conversationId);
                  savePinnedIds(next);
                }
              } catch (error) {
                Alert.alert('Error', 'Failed to delete conversation.');
              }
            },
          },
        ]
      );
    },
    [pinnedIds, savePinnedIds]
  );

  const handleLongPress = useCallback(
    (conversation: Conversation) => {
      mediumHaptic();
      const isPinned = pinnedIds.has(conversation.id);
      const friendName = conversation.other_user?.name || 'Unknown';

      Alert.alert(friendName, '', [
        {
          text: isPinned ? 'Unpin Conversation' : 'Pin Conversation',
          onPress: () => handleTogglePin(conversation.id),
        },
        {
          text: 'Delete Conversation',
          style: 'destructive',
          onPress: () => handleDelete(conversation.id, friendName),
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    },
    [pinnedIds, handleTogglePin, handleDelete]
  );

  // ── Stats ─────────────────────────────────────────────────

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations]
  );

  // ── Render conversation card ──────────────────────────────

  const renderItem = ({ item, index }: { item: Conversation; index: number }) => {
    const hasUnread = (item.unread_count || 0) > 0;
    const isPinned = pinnedIds.has(item.id);
    const isActive = isRecentlyActive(item.last_message?.created_at);

    return (
      <AnimatedListItem index={index}>
        <SwipeableRow
          onDelete={() => handleDelete(item.id, item.other_user?.name || 'Unknown')}
          onPin={() => handleTogglePin(item.id)}
          isPinned={isPinned}
        >
          <AnimatedPressable
            style={[
              styles.conversationCard,
              hasUnread && styles.conversationCardUnread,
              isPinned && styles.conversationCardPinned,
            ]}
            onPress={() =>
              router.push({
                pathname: '/messages/[conversationId]',
                params: {
                  conversationId: item.id,
                  friendId: item.other_user?.id || '',
                  friendName: item.other_user?.name || 'Unknown',
                  friendAvatar: item.other_user?.avatar_url || '',
                },
              })
            }
            onLongPress={() => handleLongPress(item)}
          >
            {/* Avatar with online dot */}
            <View style={styles.avatarContainer}>
              {item.other_user?.avatar_url ? (
                <Image
                  source={{ uri: item.other_user.avatar_url }}
                  style={styles.avatar}
                  contentFit="cover"
                  transition={200}
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarInitial}>
                    {(item.other_user?.name || '?')[0].toUpperCase()}
                  </Text>
                </View>
              )}
              {isActive && <View style={styles.onlineDot} />}
            </View>

            {/* Content */}
            <View style={styles.conversationInfo}>
              <View style={styles.conversationTop}>
                <View style={styles.nameRow}>
                  {isPinned && (
                    <Ionicons name="pin" size={12} color="#34C759" style={{ marginRight: 4 }} />
                  )}
                  <Text
                    style={[styles.conversationName, hasUnread && styles.conversationNameUnread]}
                    numberOfLines={1}
                  >
                    {item.other_user?.name || item.other_user?.email || 'Unknown'}
                  </Text>
                </View>
                <View style={styles.timeRow}>
                  {item.last_message && (
                    <Text
                      style={[styles.conversationTime, hasUnread && styles.conversationTimeUnread]}
                    >
                      {timeAgo(item.last_message.created_at)}
                    </Text>
                  )}
                </View>
              </View>
              <View style={styles.conversationBottom}>
                <Text
                  style={[styles.lastMessage, hasUnread && styles.lastMessageUnread]}
                  numberOfLines={1}
                >
                  {formatLastMessage(item.last_message, user?.id)}
                </Text>
                {hasUnread && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadText}>
                      {item.unread_count! > 9 ? '9+' : item.unread_count}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </AnimatedPressable>
        </SwipeableRow>
      </AnimatedListItem>
    );
  };

  // ── Loading State ─────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Messages</Text>
          </View>
          <View style={styles.headerActions}>
            <NotificationBell />
          </View>
        </View>
        <View style={styles.loadingSkeletonWrap}>
          <MessagesScreenSkeleton />
        </View>
      </View>
    );
  }

  // ── Main Render ───────────────────────────────────────────

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Messages</Text>
          {totalUnread > 0 && (
            <Text style={styles.headerSubtitle}>
              {totalUnread} unread message{totalUnread !== 1 ? 's' : ''}
            </Text>
          )}
        </View>
        <View style={styles.headerActions}>
          <NotificationBell />
          <TouchableOpacity
            onPress={() => router.push('/discover-players')}
            style={styles.composeButton}
            accessibilityRole="button"
            accessibilityLabel="Find players to message"
          >
            <Ionicons name="create-outline" size={20} color="#34C759" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      {(conversations.length > 0 || searchQuery.length > 0) && (
        <FadeInView style={styles.searchContainer}>
          <View
            style={[styles.searchBar, searchFocused && styles.searchBarFocused]}
          >
            <Ionicons
              name="search"
              size={16}
              color={searchFocused ? '#34C759' : 'rgba(255,255,255,0.4)'}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Search conversations..."
              placeholderTextColor="rgba(255,255,255,0.35)"
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.4)" />
              </TouchableOpacity>
            )}
          </View>
        </FadeInView>
      )}

      {/* Pinned section label */}
      {pinnedIds.size > 0 && searchQuery.length === 0 && sortedConversations.some((c) => pinnedIds.has(c.id)) && (
        <View style={styles.sectionLabelRow}>
          <Ionicons name="pin" size={12} color="rgba(52,199,89,0.6)" />
          <Text style={styles.sectionLabel}>Pinned</Text>
        </View>
      )}

      {/* Conversation List */}
      <FlatList
        style={styles.listScroll}
        data={sortedConversations}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#ffffff"
            colors={['#ffffff']}
            progressBackgroundColor={CHAT_PITCH_BASE}
          />
        }
        contentContainerStyle={
          sortedConversations.length === 0 ? styles.emptyContainer : styles.listContent
        }
        ListEmptyComponent={
          searchQuery.length > 0 ? (
            <View style={styles.searchEmptyContainer}>
              <Ionicons name="search-outline" size={40} color="rgba(255,255,255,0.2)" />
              <Text style={styles.searchEmptyText}>No conversations found</Text>
              <Text style={styles.searchEmptySubtext}>
                Try a different name or start a new conversation
              </Text>
            </View>
          ) : (
            <EmptyState
              icon="chatbubbles-outline"
              title="No messages yet"
              subtitle="Find players and start a conversation! Your chats will appear here."
              action={{
                label: 'Discover Players',
                icon: 'search',
                onPress: () => router.push('/discover-players'),
              }}
            />
          )
        }
      />
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  listScroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingSkeletonWrap: {
    flex: 1,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 58,
    paddingBottom: 12,
  },
  headerTitle: {
    ...T.screenTitle,
  },
  headerSubtitle: {
    ...T.screenSubtitle,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  notifBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#FF3B30',
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  notifBadgeText: {
    ...T.badgeText,
  },
  composeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(52,199,89,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Search
  searchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 24,
    paddingHorizontal: 16,
    height: 48,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  searchBarFocused: {
    borderColor: 'rgba(52,199,89,0.4)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  searchInput: {
    flex: 1,
    color: Colors.textPrimary,
    ...T.body,
  },

  // Section labels
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 6,
  },
  sectionLabel: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: 'rgba(52,199,89,0.6)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // List
  listContent: {
    paddingHorizontal: 0,
    paddingTop: 8,
    paddingBottom: 24,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Swipeable
  swipeContainer: {
    marginBottom: 10,
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  swipeActionsRow: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
    width: 160,
  },
  swipePinAction: {
    flex: 1,
    backgroundColor: 'rgba(52,199,89,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  swipeDeleteAction: {
    flex: 1,
    backgroundColor: '#FF3B30',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  swipeActionText: {
    ...T.micro,
  },

  // Conversation Card — opaque surface so rows read clearly over pitch background
  conversationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: Colors.surfaceCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    gap: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
      },
      android: {
        elevation: 5,
      },
      default: {},
    }),
  },
  conversationCardUnread: {
    backgroundColor: '#152a1e',
    borderColor: 'rgba(52, 199, 89, 0.45)',
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#34C759',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.22,
        shadowRadius: 12,
      },
      android: {
        elevation: 6,
      },
      default: {},
    }),
  },
  conversationCardPinned: {
    backgroundColor: '#1a2218',
    borderColor: Colors.accentWarmBorder,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
      },
      android: {
        elevation: 5,
      },
      default: {},
    }),
  },

  // Avatar
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(52,199,89,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 20,
    fontWeight: FontWeight.extraBold,
    color: Colors.accent,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#34C759',
    borderWidth: 2.5,
    borderColor: Colors.surfaceCard,
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },

  // Conversation Info
  conversationInfo: {
    flex: 1,
  },
  conversationTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  conversationName: {
    ...T.cardTitleLarge,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: FontWeight.semiBold,
    flex: 1,
  },
  conversationNameUnread: {
    color: Colors.textPrimary,
    fontWeight: FontWeight.extraBold,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  conversationTime: {
    ...T.caption,
    color: Colors.textFaint,
  },
  conversationTimeUnread: {
    color: Colors.accent,
    fontWeight: FontWeight.semiBold,
  },
  conversationBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lastMessage: {
    ...T.body,
    color: Colors.textMuted,
    flex: 1,
    marginRight: 8,
  },
  lastMessageUnread: {
    color: Colors.textSecondary,
    fontWeight: FontWeight.semiBold,
  },
  unreadBadge: {
    backgroundColor: Colors.accent,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    ...T.micro,
  },

  // Search Empty
  searchEmptyContainer: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 60,
  },
  searchEmptyText: {
    ...T.emptyTitle,
    fontSize: FontSize.cardTitle + 1,
  },
  searchEmptySubtext: {
    ...T.emptySubtitle,
    paddingHorizontal: 40,
  },
});
