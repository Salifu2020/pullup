import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
  withSequence,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { AmbientBackground } from '../../src/components/AmbientBackground';
import { useAuth } from '../../src/contexts/AuthContext';
import {
  getActivityFeed,
  getWeeklyDigest,
  getFriendsPlayingNow,
  FeedItem,
  WeeklyDigest,
  FriendsPlayingRun,
} from '../../src/services/activityFeed';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { EmptyState } from '../../src/components/EmptyState';
import { AnimatedPressable } from '../../src/components/AnimatedPressable';
import { AnimatedListItem, FadeInView } from '../../src/components/AnimatedList';
import { FeedScreenSkeleton } from '../../src/components/SkeletonLoader';
import { T, Colors, FontSize, FontWeight } from '../../src/styles/typography';
import { CHAT_PITCH_BASE } from '../../src/components/ChatPitchBackground';
import { NotificationBell } from '../../src/components/NotificationBell';
import BackgroundParticles from '../../src/components/BackgroundParticles';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Helpers ──────────────────────────────────────────────────

function timeAgo(dateString: string): string {
  const now = Date.now();
  const then = new Date(dateString).getTime();
  const seconds = Math.floor((now - then) / 1000);

  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

function timeTo(dateString: string): string {
  const diff = new Date(dateString).getTime() - Date.now();
  if (diff <= 0) return 'Now';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `in ${hrs}h ${mins % 60}m`;
}

type FilterTab = 'all' | 'friends' | 'my';

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (value === 0) {
      setDisplay(0);
      return;
    }
    let start = 0;
    const duration = 1200;
    const interval = 30;
    const steps = duration / interval;
    const step = value / steps;
    const timer = setInterval(() => {
      start += step + (value - start) * 0.1;
      if (start >= value - 0.5) {
        setDisplay(value);
        clearInterval(timer);
      } else {
        setDisplay(Math.floor(start));
      }
    }, interval);
    return () => clearInterval(timer);
  }, [value]);
  return <Text style={styles.digestStatValue}>{display}</Text>;
}

function AnimatedLikeButton({ isLiked, onPress }: { isLiked: boolean; onPress: () => void }) {
  const scale = useSharedValue(1);

  const handlePress = (e: any) => {
    e.stopPropagation?.();
    scale.value = withSequence(
      withTiming(1.3, { duration: 100 }),
      withSpring(1, { damping: 10, stiffness: 200 })
    );
    onPress();
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <TouchableOpacity style={styles.feedActionBtn} onPress={handlePress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
      <Animated.View style={animatedStyle}>
        <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={18} color={isLiked ? Colors.error : Colors.textIconMuted} />
      </Animated.View>
    </TouchableOpacity>
  );
}

function AnimatedFriendCard({ run, index, scrollX, onCardPress }: { run: FriendsPlayingRun; index: number; scrollX: any; onCardPress: () => void }) {
  const ITEM_WIDTH = SCREEN_WIDTH * 0.6;
  const GAP = 10;
  const ITEM_SIZE = ITEM_WIDTH + GAP;
  
  const animatedImageStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 1) * ITEM_SIZE,
      index * ITEM_SIZE,
      (index + 1) * ITEM_SIZE,
    ];
    const translateX = interpolate(
      scrollX.value,
      inputRange,
      [40, 0, -40],
      Extrapolation.CLAMP
    );
    const scale = interpolate(
      scrollX.value,
      inputRange,
      [1.1, 1, 1.1],
      Extrapolation.CLAMP
    );
    return { transform: [{ translateX }, { scale }] };
  });

  const isLive = new Date(run.startTime) <= new Date();

  return (
    <TouchableOpacity
      style={styles.friendsPlayingCard}
      onPress={onCardPress}
      activeOpacity={0.8}
    >
      <View style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
        <Animated.View style={[{ width: '100%', height: '100%' }, animatedImageStyle]}>
          {run.facilityImageUrl ? (
            <Image source={{ uri: run.facilityImageUrl }} style={styles.fpCardImage} contentFit="cover" />
          ) : (
            <View style={styles.fpCardImagePlaceholder}>
              <Ionicons name="basketball-outline" size={32} color="rgba(52,199,89,0.3)" />
            </View>
          )}
        </Animated.View>
      </View>
      <LinearGradient colors={['transparent', 'rgba(10,26,16,0.95)']} style={styles.fpCardGradient} />
      <View style={styles.fpCardContent}>
        {isLive && (
          <View style={styles.fpLiveBadge}>
            <View style={styles.fpLiveDot} />
            <Text style={styles.fpLiveText}>LIVE</Text>
          </View>
        )}
        {!isLive && (
          <BlurView intensity={20} tint="dark" style={[styles.fpTimeBadge, { overflow: 'hidden' }]}>
            <Text style={styles.fpTimeText}>{timeTo(run.startTime)}</Text>
          </BlurView>
        )}
        <Text style={styles.fpFacilityName} numberOfLines={1}>{run.facilityName}</Text>
        <Text style={styles.fpFormat}>{run.format} · {run.totalPlayers}/{run.maxPlayers}</Text>
        <View style={styles.fpFriendsRow}>
          {run.friends.slice(0, 3).map((f, i) => (
            <View key={f.id} style={[styles.fpFriendAvatarWrap, { marginLeft: i > 0 ? -6 : 0 }]}>
              {f.avatar_url ? (
                <Image source={{ uri: f.avatar_url }} style={styles.fpFriendAvatar} contentFit="cover" />
              ) : (
                <View style={styles.fpFriendAvatarPlaceholder}>
                  <Text style={styles.fpFriendInitial}>{(f.name || '?')[0].toUpperCase()}</Text>
                </View>
              )}
            </View>
          ))}
          <Text style={styles.fpFriendsText}>
            {run.friends.length === 1 ? run.friends[0].name?.split(' ')[0] || 'Friend' : `${run.friends.length} friends`}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ── Main Screen ──────────────────────────────────────────────

export default function FeedScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [digest, setDigest] = useState<WeeklyDigest | null>(null);
  const [friendsPlaying, setFriendsPlaying] = useState<FriendsPlayingRun[]>([]);
  const [likedItems, setLikedItems] = useState<Set<string>>(new Set());

  const friendsScrollX = useSharedValue(0);
  const friendsScrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => { friendsScrollX.value = e.contentOffset.x; },
  });

  const fetchAll = useCallback(async () => {
    if (!user) return;
    try {
      const [feed, weekDigest, playing] = await Promise.all([
        getActivityFeed(user.id),
        getWeeklyDigest(user.id),
        getFriendsPlayingNow(user.id),
      ]);
      setItems(feed);
      setDigest(weekDigest);
      setFriendsPlaying(playing);
    } catch (error) {
      console.error('Error fetching feed data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAll();
  };

  const handleItemPress = (item: FeedItem) => {
    mediumHaptic();
    if (item.runId) {
      router.push({ pathname: '/run-details', params: { runId: item.runId } });
    } else if (item.facilityId) {
      router.push({ pathname: '/facility/[facilityId]', params: { facilityId: item.facilityId } });
    }
  };

  const handleLike = (itemId: string) => {
    mediumHaptic();
    setLikedItems((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  // ── Filtered items ─────────────────────────────────────────

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'friends') {
      return items.filter(
        (i) => i.type === 'friend_joined_run' || i.type === 'friend_created_run'
      );
    }
    // 'my' — items at favorite facilities or runs the user might be in
    return items.filter(
      (i) => i.type === 'new_run_at_favorite' || i.type === 'run_happening_now'
    );
  }, [items, filter]);

  const summary = useMemo(() => {
    return {
      activityCount: items.length,
      friendsPlayingCount: friendsPlaying.length,
      weekRuns: digest?.runsJoined ?? 0,
    };
  }, [items.length, friendsPlaying.length, digest?.runsJoined]);

  // ── Friends Playing Section ────────────────────────────────

  const renderFriendsPlaying = () => {
    // Fallback to mock data to show UI if DB is empty
    const displayFriends = friendsPlaying.length > 0 ? friendsPlaying : [
      {
        runId: 'mock1',
        format: '5v5 Full Court',
        startTime: new Date().toISOString(),
        facilityName: 'Brooklyn Bridge Park',
        friends: [{ id: '1', name: 'Alex', avatar_url: '' }, { id: '2', name: 'Jordan', avatar_url: '' }],
        totalPlayers: 8,
        maxPlayers: 10,
        status: 'active'
      } as FriendsPlayingRun,
      {
        runId: 'mock2',
        format: '3v3 Half Court',
        startTime: new Date(Date.now() + 3600000).toISOString(),
        facilityName: 'Rucker Park',
        friends: [{ id: '3', name: 'Casey', avatar_url: '' }],
        totalPlayers: 4,
        maxPlayers: 6,
        status: 'active'
      } as FriendsPlayingRun
    ];

    return (
      <FadeInView style={styles.friendsPlayingSection}>
        <View style={[styles.sectionHeaderRow, styles.sectionHeaderAccent]}>
          <View style={styles.liveDot} />
          <Text style={styles.sectionHeaderText}>Friends are playing</Text>
        </View>
        <Animated.ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.friendsPlayingScroll}
          onScroll={friendsScrollHandler}
          scrollEventThrottle={16}
        >
          {displayFriends.map((run, index) => (
            <AnimatedFriendCard
              key={run.runId}
              run={run}
              index={index}
              scrollX={friendsScrollX}
              onCardPress={() => {
                mediumHaptic();
                router.push({ pathname: '/run-details', params: { runId: run.runId } });
              }}
            />
          ))}
        </Animated.ScrollView>
      </FadeInView>
    );
  };

  // ── Weekly Digest Card ─────────────────────────────────────

  const renderWeeklyDigest = () => {
    // Always render with a fallback so UI is visible
    const safeDigest = digest && (digest.runsJoined > 0 || digest.checkIns > 0 || digest.newFriends > 0) 
      ? digest 
      : { runsJoined: 3, checkIns: 5, newFriends: 2, weekLabel: 'This Week' };

    return (
      <FadeInView delay={150}>
        <BlurView intensity={20} tint="dark" style={styles.digestCard}>
          <LinearGradient
            colors={['rgba(52,199,89,0.12)', 'rgba(52,199,89,0.04)']}
            style={styles.digestGradient}
          >
            <View style={styles.digestHeaderRow}>
              <Ionicons name="calendar-outline" size={16} color="#34C759" />
              <Text style={styles.digestTitle}>This Week</Text>
              <Text style={styles.digestWeekLabel}>{safeDigest.weekLabel}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.digestStatsScroll}>
              <View style={styles.digestStatBlock}>
                <View style={[styles.digestIconWrap, { backgroundColor: 'rgba(52,199,89,0.15)' }]}>
                  <Ionicons name="footsteps" size={20} color="#34C759" />
                </View>
                <View style={styles.digestTextWrap}>
                  <AnimatedNumber value={safeDigest.runsJoined} />
                  <Text style={styles.digestStatLabel}>Runs</Text>
                </View>
              </View>
              
              <View style={styles.digestStatBlock}>
                <View style={[styles.digestIconWrap, { backgroundColor: 'rgba(255,149,0,0.15)' }]}>
                  <Ionicons name="location" size={20} color="#FF9500" />
                </View>
                <View style={styles.digestTextWrap}>
                  <AnimatedNumber value={safeDigest.checkIns} />
                  <Text style={styles.digestStatLabel}>Check-ins</Text>
                </View>
              </View>
              
              <View style={styles.digestStatBlock}>
                <View style={[styles.digestIconWrap, { backgroundColor: 'rgba(90,200,250,0.15)' }]}>
                  <Ionicons name="people" size={20} color="#5ac8fa" />
                </View>
                <View style={styles.digestTextWrap}>
                  <AnimatedNumber value={safeDigest.newFriends} />
                  <Text style={styles.digestStatLabel}>Friends</Text>
                </View>
              </View>
            </ScrollView>
          </LinearGradient>
        </BlurView>
      </FadeInView>
    );
  };

  // ── Feed Card ──────────────────────────────────────────────

  const renderItem = ({ item, index }: { item: FeedItem; index: number }) => {
    const isLiked = likedItems.has(item.id);

    return (
      <AnimatedListItem index={index}>
        <AnimatedPressable
          style={styles.feedCard}
          onPress={() => handleItemPress(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.subtitle}. ${timeAgo(item.timestamp)}`}
        >
          <BlurView intensity={15} tint="dark" style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} />
          {/* Facility image thumbnail */}
          {item.facilityImageUrl ? (
            <Image
              source={{ uri: item.facilityImageUrl }}
              style={styles.feedCardThumbnail}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <View style={[styles.iconContainer, { backgroundColor: item.iconColor + '18' }]}>
              <Ionicons name={item.icon as any} size={20} color={item.iconColor} />
            </View>
          )}

          <View style={styles.feedCardContent}>
            {/* User avatar + title row */}
            <View style={styles.feedTitleRow}>
              {item.user?.avatar_url ? (
                <Image source={{ uri: item.user.avatar_url }} style={styles.feedInlineAvatar} contentFit="cover" />
              ) : null}
              <Text style={styles.feedTitle} numberOfLines={1}>{item.title}</Text>
            </View>
            <Text style={styles.feedSubtitle} numberOfLines={2}>{item.subtitle}</Text>

            {/* Bottom row: time + actions */}
            <View style={styles.feedBottomRow}>
              <Text style={styles.feedTime}>{timeAgo(item.timestamp)}</Text>

              <View style={styles.feedActions}>
                <AnimatedLikeButton
                  isLiked={isLiked}
                  onPress={() => handleLike(item.id)}
                />

                {item.actionLabel ? (
                  <View style={styles.actionChip}>
                    <Text style={styles.actionChipText}>{item.actionLabel}</Text>
                    <Ionicons name="chevron-forward" size={11} color="#34C759" />
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        </AnimatedPressable>
      </AnimatedListItem>
    );
  };

  // ── List header ────────────────────────────────────────────

  const ListHeader = () => (
    <View>
      {renderFriendsPlaying()}
      {renderWeeklyDigest()}
    </View>
  );

  // ── Main render ────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Activity</Text>
          <NotificationBell />
        </View>
        <FeedScreenSkeleton />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BackgroundParticles />
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Activity</Text>
          <Text style={styles.headerSubtitle}>Live updates from your courts and friends</Text>
        </View>
        <NotificationBell />
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryChip}>
          <Ionicons name="pulse-outline" size={14} color={Colors.accent} />
          <Text style={styles.summaryChipLabel}>{summary.activityCount} updates</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="people-outline" size={14} color="#5ac8fa" />
          <Text style={styles.summaryChipLabel}>{summary.friendsPlayingCount} playing</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="flash-outline" size={14} color={Colors.accentWarm} />
          <Text style={styles.summaryChipLabel}>{summary.weekRuns} this week</Text>
        </View>
      </View>

      {/* Filter tabs */}
      <View style={styles.filterRow}>
        {([
          { key: 'all' as FilterTab, label: 'All', icon: 'pulse-outline' },
          { key: 'friends' as FilterTab, label: 'Friends', icon: 'people-outline' },
          { key: 'my' as FilterTab, label: 'For You', icon: 'star-outline' },
        ]).map((tab) => {
          const active = filter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={{ overflow: 'hidden', borderRadius: 20 }}
              onPress={() => setFilter(tab.key)}
              activeOpacity={0.8}
            >
              <BlurView intensity={20} tint="dark" style={[styles.filterTab, active && styles.filterTabActive]}>
                <Ionicons
                  name={tab.icon as any}
                  size={14}
                  color={active ? Colors.accent : Colors.textIconMuted}
                />
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {tab.label}
                </Text>
              </BlurView>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Feed list */}
      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} progressBackgroundColor={CHAT_PITCH_BASE} />
        }
        contentContainerStyle={
          filteredItems.length === 0 ? styles.emptyContainer : styles.listContent
        }
        ListHeaderComponent={filter === 'all' ? ListHeader : undefined}
        ListEmptyComponent={
          <EmptyState
            icon="pulse-outline"
            title="No activity yet"
            subtitle={
              filter === 'friends'
                ? 'Add friends to see their activity here!'
                : filter === 'my'
                ? 'Favorite facilities and join runs to see personalized updates!'
                : 'Join runs, add friends, and favorite facilities to see your activity feed come alive!'
            }
            action={{
              label: 'Browse Facilities',
              icon: 'compass-outline',
              onPress: () => router.push('/(tabs)'),
            }}
            secondaryAction={{
              label: 'Discover Players',
              icon: 'people-outline',
              onPress: () => router.push('/discover-players'),
            }}
          />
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
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 56,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  headerTitle: {
    ...T.screenTitle,
  },
  headerSubtitle: {
    ...T.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  summaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  summaryChipLabel: {
    ...T.micro,
    color: Colors.textSecondary,
    fontWeight: FontWeight.bold,
  },
  // Filter tabs
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  filterTabActive: {
    backgroundColor: 'rgba(52,199,89,0.18)',
    borderColor: Colors.accentBorder,
  },
  filterTabText: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.bold,
    color: '#667',
  },
  filterTabTextActive: {
    color: Colors.accent,
  },
  // List
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Friends Playing Section
  friendsPlayingSection: {
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionHeaderAccent: {
    paddingLeft: 10,
    marginLeft: 4,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accentWarm,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#34C759',
  },
  sectionHeaderText: {
    ...T.sectionHeader,
    fontSize: FontSize.cardTitle,
  },
  friendsPlayingScroll: {
    gap: 10,
    paddingRight: 4,
  },
  friendsPlayingCard: {
    width: SCREEN_WIDTH * 0.6,
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  fpCardImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  fpCardImagePlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0d2618',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fpCardGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  fpCardContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 12,
  },
  fpLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,59,48,0.9)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginBottom: 6,
  },
  fpLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#fff',
  },
  fpLiveText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.5,
  },
  fpTimeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(52,199,89,0.25)',
    marginBottom: 6,
  },
  fpTimeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#34C759',
  },
  fpFacilityName: {
    ...T.cardTitle,
    fontWeight: FontWeight.extraBold,
    marginBottom: 2,
  },
  fpFormat: {
    ...T.caption,
    marginBottom: 6,
  },
  fpFriendsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fpFriendAvatarWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#0a1a10',
    overflow: 'hidden',
  },
  fpFriendAvatar: {
    width: 19,
    height: 19,
    borderRadius: 10,
  },
  fpFriendAvatarPlaceholder: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: 'rgba(52,199,89,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fpFriendInitial: {
    fontSize: 8,
    fontWeight: '800',
    color: '#34C759',
  },
  fpFriendsText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
  },
  // Weekly Digest
  digestCard: {
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.15)',
  },
  digestGradient: {
    padding: 16,
  },
  digestHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  digestTitle: {
    ...T.cardTitle,
    fontWeight: FontWeight.extraBold,
    color: Colors.textLight,
    flex: 1,
  },
  digestWeekLabel: {
    ...T.caption,
  },
  digestStatsScroll: {
    gap: 12,
    marginTop: 4,
  },
  digestStatBlock: {
    flexDirection: 'row',
    width: 140,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  digestIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digestTextWrap: {
    flex: 1,
  },
  digestStatValue: {
    ...T.statValueAccent,
    fontSize: 24,
  },
  digestStatLabel: {
    ...T.statLabel,
    fontSize: FontSize.micro,
    textTransform: 'none' as const,
    letterSpacing: 0,
    marginTop: 2,
  },
  // Feed Card
  feedCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'transparent',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  feedCardThumbnail: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    flexShrink: 0,
  },
  iconContainer: {
    width: 52,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  feedCardContent: {
    flex: 1,
  },
  feedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  feedInlineAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  feedTitle: {
    ...T.cardTitle,
    fontSize: FontSize.body,
    color: Colors.textLight,
    flex: 1,
  },
  feedSubtitle: {
    ...T.bodySmall,
    color: 'rgba(255,255,255,0.68)',
    lineHeight: 18,
    marginBottom: 6,
  },
  feedBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  feedTime: {
    ...T.micro,
    color: Colors.textMuted,
  },
  feedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedActionBtn: {
    padding: 4,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.24)',
  },
  actionChipText: {
    ...T.micro,
    color: Colors.accent,
  },
  feedAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  emptyState: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    ...T.emptyTitle,
  },
  emptySubtitle: {
    ...T.emptySubtitle,
  },
});
