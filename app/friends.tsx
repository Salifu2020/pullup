import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { User } from '../src/types';
import {
  getFriends,
  getPendingFriendRequests,
  getSentFriendRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
} from '../src/services/userConnections';
import { Image as ExpoImage } from 'expo-image';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';
import { EmptyState } from '../src/components/EmptyState';
import { AnimatedPressable } from '../src/components/AnimatedPressable';
import { AnimatedListItem } from '../src/components/AnimatedList';
import { PlayersListSkeleton } from '../src/components/SkeletonLoader';
import { Colors, FontSize, FontWeight } from '../src/styles/typography';

type TabType = 'friends' | 'requests' | 'sent';

export default function FriendsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('friends');
  const [friends, setFriends] = useState<User[]>([]);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [sentRequests, setSentRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user, activeTab]);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      if (activeTab === 'friends') {
        const friendsList = await getFriends(user.id);
        setFriends(friendsList);
      } else if (activeTab === 'requests') {
        const requests = await getPendingFriendRequests(user.id);
        setPendingRequests(requests);
      } else if (activeTab === 'sent') {
        const sent = await getSentFriendRequests(user.id);
        setSentRequests(sent);
      }
    } catch (error: any) {
      console.error('Error fetching friends data:', error);
      Alert.alert('Error', 'Failed to load friends');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptRequest = async (connectionId: string) => {
    if (!user) return;
    setActionLoading(connectionId);
    try {
      await acceptFriendRequest(connectionId);
      successHaptic();
      Alert.alert('Success', 'Friend request accepted!');
      fetchData();
    } catch (error: any) {
      console.error('Error accepting request:', error);
      Alert.alert('Error', 'Failed to accept friend request');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectRequest = async (connectionId: string) => {
    if (!user) return;
    setActionLoading(connectionId);
    try {
      await rejectFriendRequest(connectionId);
      successHaptic();
      fetchData();
    } catch (error: any) {
      console.error('Error rejecting request:', error);
      Alert.alert('Error', 'Failed to reject friend request');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemoveFriend = async (friendId: string) => {
    if (!user) return;
    Alert.alert(
      'Remove Friend',
      'Are you sure you want to remove this friend?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(friendId);
            try {
              await removeFriend(user.id, friendId);
              successHaptic();
              fetchData();
            } catch (error: any) {
              console.error('Error removing friend:', error);
              Alert.alert('Error', 'Failed to remove friend');
            } finally {
              setActionLoading(null);
            }
          },
        },
      ]
    );
  };

  const renderFriendItem = ({ item, index }: { item: User; index: number }) => (
    <AnimatedListItem index={index}>
      <AnimatedPressable
        style={styles.friendItem}
        onPress={() => router.push(`/player/${item.id}`)}
        disabled={actionLoading === item.id}
      >
        <View style={styles.friendInfo}>
          {item.avatar_url ? (
            <ExpoImage
              source={{ uri: item.avatar_url }}
              style={styles.avatar}
              contentFit="cover"
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={24} color={Colors.textMuted} />
            </View>
          )}
          <View style={styles.friendDetails}>
            <Text style={styles.friendName}>{item.name || 'Anonymous'}</Text>
            <Text style={styles.friendEmail}>{item.email}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.removeButton}
          onPress={() => handleRemoveFriend(item.id)}
          disabled={actionLoading === item.id}
        >
          {actionLoading === item.id ? (
            <ActivityIndicator size="small" color={Colors.error} />
          ) : (
            <Ionicons name="close-circle" size={24} color={Colors.error} />
          )}
        </TouchableOpacity>
      </AnimatedPressable>
    </AnimatedListItem>
  );

  const renderRequestItem = ({ item }: { item: any }) => (
    <View style={styles.friendItem}>
      <TouchableOpacity
        style={styles.friendInfo}
        onPress={() => router.push(`/player/${item.user.id}`)}
      >
        {item.user.avatar_url ? (
          <ExpoImage
            source={{ uri: item.user.avatar_url }}
            style={styles.avatar}
            contentFit="cover"
          />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Ionicons name="person" size={24} color={Colors.textMuted} />
          </View>
        )}
        <View style={styles.friendDetails}>
          <Text style={styles.friendName}>{item.user.name || 'Anonymous'}</Text>
          <Text style={styles.friendEmail}>{item.user.email}</Text>
        </View>
      </TouchableOpacity>
      <View style={styles.requestActions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.acceptButton]}
          onPress={() => handleAcceptRequest(item.id)}
          disabled={actionLoading === item.id}
        >
          {actionLoading === item.id ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark" size={18} color="#fff" />
              <Text style={styles.actionButtonText}>Accept</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.rejectButton]}
          onPress={() => handleRejectRequest(item.id)}
          disabled={actionLoading === item.id}
        >
          <Ionicons name="close" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderSentRequestItem = ({ item }: { item: any }) => (
    <View style={styles.friendItem}>
      <TouchableOpacity
        style={styles.friendInfo}
        onPress={() => router.push(`/player/${item.friend.id}`)}
      >
        {item.friend.avatar_url ? (
          <ExpoImage
            source={{ uri: item.friend.avatar_url }}
            style={styles.avatar}
            contentFit="cover"
          />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Ionicons name="person" size={24} color={Colors.textMuted} />
          </View>
        )}
        <View style={styles.friendDetails}>
          <Text style={styles.friendName}>{item.friend.name || 'Anonymous'}</Text>
          <Text style={styles.friendEmail}>{item.friend.email}</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.cancelButton}
        onPress={() => handleRejectRequest(item.id)}
        disabled={actionLoading === item.id}
      >
        {actionLoading === item.id ? (
          <ActivityIndicator size="small" color={Colors.warning} />
        ) : (
          <>
            <Ionicons name="close-circle" size={20} color={Colors.warning} />
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      icon={activeTab === 'friends' ? 'people-outline' : activeTab === 'requests' ? 'mail-outline' : 'paper-plane-outline'}
      title={
        activeTab === 'friends'
          ? 'No friends yet'
          : activeTab === 'requests'
          ? 'No pending requests'
          : 'No sent requests'
      }
      subtitle={
        activeTab === 'friends'
          ? 'Discover players and send friend requests to build your squad!'
          : activeTab === 'requests'
          ? 'When someone sends you a friend request, it will appear here.'
          : "You haven't sent any friend requests yet."
      }
      action={
        activeTab === 'friends'
          ? { label: 'Discover Players', icon: 'search-outline', onPress: () => router.push('/discover-players') }
          : undefined
      }
    />
  );

  return (
    <View style={styles.container}>
      <ScreenHeader title="Friends" />

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'friends' && styles.tabActive]}
          onPress={() => {
            mediumHaptic();
            setActiveTab('friends');
          }}
        >
          <Text style={[styles.tabText, activeTab === 'friends' && styles.tabTextActive]}>
            Friends
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'requests' && styles.tabActive]}
          onPress={() => {
            mediumHaptic();
            setActiveTab('requests');
          }}
        >
          <Text style={[styles.tabText, activeTab === 'requests' && styles.tabTextActive]}>
            Requests
          </Text>
          {pendingRequests.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pendingRequests.length}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'sent' && styles.tabActive]}
          onPress={() => {
            mediumHaptic();
            setActiveTab('sent');
          }}
        >
          <Text style={[styles.tabText, activeTab === 'sent' && styles.tabTextActive]}>
            Sent
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {loading ? (
        <PlayersListSkeleton />
      ) : (
        <FlatList
          data={
            activeTab === 'friends'
              ? friends
              : activeTab === 'requests'
              ? pendingRequests
              : sentRequests
          }
          renderItem={
            activeTab === 'friends'
              ? renderFriendItem
              : activeTab === 'requests'
              ? renderRequestItem
              : renderSentRequestItem
          }
          keyExtractor={(item) => item.id}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={styles.listContent}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: Colors.accent,
  },
  tabText: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  tabTextActive: {
    color: Colors.accent,
    fontWeight: FontWeight.bold,
  },
  badge: {
    backgroundColor: Colors.error,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  listContent: {
    padding: 16,
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  friendInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },
  avatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  friendDetails: {
    flex: 1,
  },
  friendName: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  friendEmail: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  removeButton: {
    padding: 8,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 4,
  },
  acceptButton: {
    backgroundColor: Colors.accent,
  },
  rejectButton: {
    backgroundColor: Colors.error,
    paddingHorizontal: 10,
  },
  actionButtonText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 4,
  },
  cancelButtonText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.warning,
  },
});
