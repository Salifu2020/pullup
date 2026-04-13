import React, { useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  interpolate,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

interface SkeletonLoaderProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}

export function SkeletonLoader({
  width = '100%',
  height = 20,
  borderRadius = 8,
  style,
}: SkeletonLoaderProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, {
        duration: 1500,
        easing: Easing.inOut(Easing.quad),
      }),
      -1,
      false
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => {
    // Sweep further across to accommodate a slanted edge feeling
    const translateX = interpolate(
      progress.value,
      [0, 1],
      [-SCREEN_WIDTH, SCREEN_WIDTH * 1.5]
    );

    return {
      transform: [{ translateX }],
    };
  });

  return (
    <View
      style={[
        styles.skeleton,
        { width, height, borderRadius, overflow: 'hidden' },
        style,
      ]}
    >
      <AnimatedLinearGradient
        colors={[
          'rgba(52, 199, 89, 0)',
          'rgba(52, 199, 89, 0.15)',
          'rgba(180, 255, 200, 0.1)',
          'rgba(52, 199, 89, 0)',
        ]}
        locations={[0, 0.4, 0.5, 1]}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 1, y: 0.8 }}
        style={[StyleSheet.absoluteFill, animatedStyle, { width: SCREEN_WIDTH * 1.5 }]}
      />
    </View>
  );
}

// ── Facility Card Skeleton ──────────────────────────────────────

export function FacilityCardSkeleton() {
  return (
    <View style={styles.cardContainer}>
      <SkeletonLoader width="100%" height={120} borderRadius={0} />
      <View style={styles.cardContent}>
        <SkeletonLoader width="70%" height={20} style={styles.titleSkeleton} />
        <SkeletonLoader width="40%" height={16} style={styles.subtitleSkeleton} />
        <SkeletonLoader width="30%" height={14} style={styles.distanceSkeleton} />
      </View>
    </View>
  );
}

// ── Run Card Skeleton ──────────────────────────────────────────

export function RunCardSkeleton() {
  return (
    <View style={styles.runCardContainer}>
      <View style={styles.runCardHeader}>
        <SkeletonLoader width={60} height={18} />
        <SkeletonLoader width={80} height={16} />
      </View>
      <SkeletonLoader width="50%" height={16} style={styles.runTimeSkeleton} />
      <SkeletonLoader width="40%" height={14} style={styles.runPlayersSkeleton} />
    </View>
  );
}

// ── Conversation Card Skeleton ─────────────────────────────────

export function ConversationCardSkeleton() {
  return (
    <View style={styles.conversationContainer}>
      <SkeletonLoader width={50} height={50} borderRadius={25} />
      <View style={styles.conversationContent}>
        <View style={styles.conversationTopRow}>
          <SkeletonLoader width="55%" height={16} />
          <SkeletonLoader width={30} height={12} />
        </View>
        <SkeletonLoader width="75%" height={14} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

// ── Feed Card Skeleton ─────────────────────────────────────────

export function FeedCardSkeleton() {
  return (
    <View style={styles.feedContainer}>
      <SkeletonLoader width={52} height={52} borderRadius={12} />
      <View style={styles.feedContent}>
        <View style={styles.feedTitleRow}>
          <SkeletonLoader width={20} height={20} borderRadius={10} />
          <SkeletonLoader width="60%" height={14} />
        </View>
        <SkeletonLoader width="85%" height={13} style={{ marginTop: 6 }} />
        <View style={styles.feedBottomRow}>
          <SkeletonLoader width={40} height={11} />
          <SkeletonLoader width={60} height={24} borderRadius={12} />
        </View>
      </View>
    </View>
  );
}

// ── Profile Header Skeleton ────────────────────────────────────

export function ProfileHeaderSkeleton() {
  return (
    <View style={styles.profileContainer}>
      <SkeletonLoader width={90} height={90} borderRadius={45} style={{ alignSelf: 'center', marginBottom: 12 }} />
      <SkeletonLoader width="45%" height={20} style={{ alignSelf: 'center', marginBottom: 6 }} />
      <SkeletonLoader width="30%" height={14} style={{ alignSelf: 'center', marginBottom: 16 }} />
      <View style={styles.profileStatsRow}>
        <SkeletonLoader width={70} height={60} borderRadius={12} />
        <SkeletonLoader width={70} height={60} borderRadius={12} />
        <SkeletonLoader width={70} height={60} borderRadius={12} />
        <SkeletonLoader width={70} height={60} borderRadius={12} />
      </View>
    </View>
  );
}

// ── Player Card Skeleton ───────────────────────────────────────

export function PlayerCardSkeleton() {
  return (
    <View style={styles.playerContainer}>
      <SkeletonLoader width={48} height={48} borderRadius={24} />
      <View style={styles.playerContent}>
        <SkeletonLoader width="50%" height={16} />
        <SkeletonLoader width="35%" height={12} style={{ marginTop: 4 }} />
      </View>
      <SkeletonLoader width={70} height={32} borderRadius={16} />
    </View>
  );
}

// ── Friends Playing Skeleton ───────────────────────────────────

export function FriendsPlayingSkeleton() {
  return (
    <View style={styles.friendsPlayingContainer}>
      <View style={styles.friendsPlayingHeader}>
        <SkeletonLoader width={8} height={8} borderRadius={4} />
        <SkeletonLoader width={120} height={15} />
      </View>
      <View style={styles.friendsPlayingScroll}>
        {[0, 1].map((i) => (
          <View key={i} style={styles.friendsPlayingCard}>
            <SkeletonLoader width={SCREEN_WIDTH * 0.6} height={160} borderRadius={16} />
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Home Screen Full Skeleton ──────────────────────────────────

export function HomeScreenSkeleton() {
  return (
    <View style={styles.homeScreenContainer}>
      {/* Quick Join skeleton */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeaderRow}>
          <SkeletonLoader width={18} height={18} borderRadius={4} />
          <SkeletonLoader width={80} height={17} />
        </View>
        <SkeletonLoader width="100%" height={80} borderRadius={16} />
      </View>
      {/* Facilities skeleton */}
      <View style={styles.sectionHeaderRow}>
        <SkeletonLoader width={18} height={18} borderRadius={4} />
        <SkeletonLoader width={70} height={17} />
      </View>
      <FacilityCardSkeleton />
      <FacilityCardSkeleton />
      <FacilityCardSkeleton />
    </View>
  );
}

// ── Feed Screen Full Skeleton ──────────────────────────────────

export function FeedScreenSkeleton() {
  return (
    <View style={styles.feedScreenContainer}>
      <FriendsPlayingSkeleton />
      {/* Digest skeleton */}
      <SkeletonLoader width="100%" height={100} borderRadius={16} style={{ marginBottom: 16 }} />
      {/* Feed cards */}
      <FeedCardSkeleton />
      <FeedCardSkeleton />
      <FeedCardSkeleton />
      <FeedCardSkeleton />
    </View>
  );
}

// ── Messages Screen Full Skeleton ──────────────────────────────

export function MessagesScreenSkeleton() {
  return (
    <View style={styles.messagesScreenContainer}>
      <ConversationCardSkeleton />
      <ConversationCardSkeleton />
      <ConversationCardSkeleton />
      <ConversationCardSkeleton />
      <ConversationCardSkeleton />
    </View>
  );
}

// ── Players List Skeleton ──────────────────────────────────────

export function PlayersListSkeleton() {
  return (
    <View style={styles.playersListContainer}>
      <PlayerCardSkeleton />
      <PlayerCardSkeleton />
      <PlayerCardSkeleton />
      <PlayerCardSkeleton />
      <PlayerCardSkeleton />
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: 'rgba(10, 26, 16, 0.6)',
    borderColor: 'rgba(52, 199, 89, 0.08)',
    borderWidth: 1,
  },
  // Facility Card
  cardContainer: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  cardContent: {
    padding: 12,
  },
  titleSkeleton: {
    marginBottom: 8,
  },
  subtitleSkeleton: {
    marginBottom: 6,
  },
  distanceSkeleton: {
    marginTop: 4,
  },
  // Run Card
  runCardContainer: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  runCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  runTimeSkeleton: {
    marginTop: 6,
  },
  runPlayersSkeleton: {
    marginTop: 6,
  },
  // Conversation Card
  conversationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  conversationContent: {
    flex: 1,
  },
  conversationTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  // Feed Card
  feedContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 12,
  },
  feedContent: {
    flex: 1,
  },
  feedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  feedBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  // Profile Header
  profileContainer: {
    paddingVertical: 20,
    paddingHorizontal: 16,
  },
  profileStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 12,
  },
  // Player Card
  playerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  playerContent: {
    flex: 1,
  },
  // Friends Playing
  friendsPlayingContainer: {
    marginBottom: 16,
  },
  friendsPlayingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  friendsPlayingScroll: {
    flexDirection: 'row',
    gap: 10,
  },
  friendsPlayingCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  // Home Screen
  homeScreenContainer: {
    paddingHorizontal: 12,
  },
  sectionBlock: {
    marginBottom: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingTop: 12,
    paddingBottom: 10,
  },
  // Feed Screen
  feedScreenContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  // Messages Screen
  messagesScreenContainer: {
    padding: 16,
  },
  // Players List
  playersListContainer: {
    paddingHorizontal: 16,
  },
});
