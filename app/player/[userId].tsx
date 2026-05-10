import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { User, Run, Facility } from '../../src/types';
import { getRunStatus, getRunStatusInfo } from '../../src/utils/runStatus';
import { getSkillLevelLabel, getSkillLevelColor, getSkillLevelIcon } from '../../src/services/skillLevel';
import { Image } from 'expo-image';
import { getUserStatistics, UserStatistics } from '../../src/services/userStatistics';
import {
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  getConnectionStatus,
  getFriends,
  UserConnection,
} from '../../src/services/userConnections';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import {
  getPlayerRatingSummary,
  getPlayerRatingsForUser,
  PlayerRatingSummary,
} from '../../src/services/playerRatings';
import {
  getUserPositions,
  groupPositionsBySport,
} from '../../src/services/positions';
import { UserPositionWithDetails } from '../../src/types';
import { getOrCreateConversation, MessagingUnavailableError } from '../../src/services/directMessages';
import { Colors } from '../../src/styles/typography';
import { ReportContentModal } from '../../src/components/ReportContentModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface RunWithFacility extends Run {
  facility?: Facility;
}

export default function PlayerProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { user: currentUser } = useAuth();
  const router = useRouter();
  const [player, setPlayer] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<UserStatistics>({
    totalRuns: 0,
    upcomingRuns: 0,
    pastRuns: 0,
    completedRuns: 0,
    cancelledRuns: 0,
    checkIns: 0,
    attendanceRate: 0,
    favoriteFacilities: [],
    sportTypeStats: [],
    mostPlayedTimes: [],
    currentStreak: 0,
    longestStreak: 0,
    totalWeeksPlayed: 0,
    averageRunsPerWeek: 0,
  });
  const [recentRuns, setRecentRuns] = useState<RunWithFacility[]>([]);
  const [connection, setConnection] = useState<UserConnection | null>(null);
  const [connectionLoading, setConnectionLoading] = useState(false);
  const [ratingSummary, setRatingSummary] = useState<PlayerRatingSummary>({
    averageOverall: 0,
    totalRatings: 0,
    averageSportsmanship: 0,
    averageSkill: 0,
    averagePunctuality: 0,
  });
  const [recentRatings, setRecentRatings] = useState<any[]>([]);
  const [userPositions, setUserPositions] = useState<UserPositionWithDetails[]>([]);
  const [mutualFriends, setMutualFriends] = useState<User[]>([]);
  const [sharedRuns, setSharedRuns] = useState<RunWithFacility[]>([]);
  const [messagingLoading, setMessagingLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const isOwnProfile = currentUser?.id === userId;

  useEffect(() => {
    if (userId) {
      fetchPlayerProfile();
      fetchStats();
      fetchRecentRuns();
      fetchRatings();
      fetchPositions();
      if (!isOwnProfile && currentUser) {
        fetchConnectionStatus();
        fetchMutualFriends();
        fetchSharedRuns();
      }
    }
  }, [userId, currentUser]);

  // Refetch connection when screen gains focus (e.g. after adding/accepting friend elsewhere)
  useFocusEffect(
    React.useCallback(() => {
      if (userId && !isOwnProfile && currentUser) {
        fetchConnectionStatus();
      }
    }, [userId, isOwnProfile, currentUser?.id])
  );

  const fetchPositions = async () => {
    if (!userId) return;
    try {
      const positions = await getUserPositions(userId);
      setUserPositions(positions);
    } catch (error: any) {
      console.error('Error fetching positions:', error);
    }
  };

  const fetchRatings = async () => {
    if (!userId) return;
    try {
      const [summary, ratings] = await Promise.all([
        getPlayerRatingSummary(userId),
        getPlayerRatingsForUser(userId, 5),
      ]);
      setRatingSummary(summary);
      setRecentRatings(ratings);
    } catch (error: any) {
      console.error('Error fetching player ratings:', error);
    }
  };

  const fetchConnectionStatus = async () => {
    if (!currentUser || !userId) return;
    try {
      const conn = await getConnectionStatus(currentUser.id, userId);
      setConnection(conn);
    } catch (error: any) {
      console.error('Error fetching connection status:', error);
    }
  };

  const fetchMutualFriends = async () => {
    if (!currentUser || !userId) return;
    try {
      const [myFriends, theirFriends] = await Promise.all([
        getFriends(currentUser.id),
        getFriends(userId),
      ]);
      const theirFriendIds = new Set(theirFriends.map(f => f.id));
      const mutual = myFriends.filter(f => theirFriendIds.has(f.id));
      setMutualFriends(mutual);
    } catch (error: any) {
      console.error('Error fetching mutual friends:', error);
    }
  };

  const fetchSharedRuns = async () => {
    if (!currentUser || !userId) return;
    try {
      // Fetch runs where both users participated
      const { data: myRunIds } = await supabase
        .from('run_participants')
        .select('run_id')
        .eq('user_id', currentUser.id);

      const { data: theirRunIds } = await supabase
        .from('run_participants')
        .select('run_id')
        .eq('user_id', userId);

      if (!myRunIds || !theirRunIds) return;

      const myRunIdSet = new Set(myRunIds.map((r: any) => r.run_id));
      const sharedRunIds = theirRunIds
        .map((r: any) => r.run_id)
        .filter((id: string) => myRunIdSet.has(id));

      if (sharedRunIds.length === 0) return;

      const { data: runs } = await supabase
        .from('runs')
        .select('*, facility:facilities(*), participants:run_participants(id)')
        .in('id', sharedRunIds.slice(0, 5))
        .order('start_time', { ascending: false });

      if (runs) {
        setSharedRuns(runs as RunWithFacility[]);
      }
    } catch (error: any) {
      console.error('Error fetching shared runs:', error);
    }
  };

  const fetchPlayerProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;
      setPlayer(data as User);
    } catch (error: any) {
      console.error('Error fetching player profile:', error);
      Alert.alert('Error', 'Failed to load player profile');
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const now = new Date().toISOString();

      const { data: allRuns, error } = await supabase
        .from('run_participants')
        .select('checked_in, run:runs(id, start_time, status)')
        .eq('user_id', userId);

      if (error) throw error;

      if (allRuns) {
        const totalRuns = allRuns.length;
        const checkIns = allRuns.filter((r: any) => r.checked_in).length;
        const upcomingRuns = allRuns.filter((r: any) => {
          const run = r.run;
          return run && new Date(run.start_time) > new Date(now) && run.status !== 'cancelled';
        });
        const pastRuns = allRuns.filter((r: any) => {
          const run = r.run;
          return run && new Date(run.start_time) <= new Date(now);
        });

        setStats({
          totalRuns,
          upcomingRuns: upcomingRuns.length,
          pastRuns: pastRuns.length,
          checkIns,
        });
      }
    } catch (error: any) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchRecentRuns = async () => {
    try {
      const { data, error } = await supabase
        .from('run_participants')
        .select(
          `
          joined_at,
          run:runs(
            id,
            facility_id,
            start_time,
            format,
            max_players,
            created_by,
            status,
            created_at,
            facility:facilities(
              id,
              name,
              sport_type,
              latitude,
              longitude,
              address,
              image_url,
              created_at
            ),
            participants:run_participants(id)
          )
        `
        )
        .eq('user_id', userId)
        .order('joined_at', { ascending: false })
        .limit(10);

      if (error) throw error;

      const transformedRuns: RunWithFacility[] =
        data
          ?.filter((item: any) => item.run)
          .map((item: any) => ({
            ...item.run,
            participants: item.run.participants || [],
          })) || [];

      setRecentRuns(transformedRuns);
    } catch (error: any) {
      console.error('Error fetching recent runs:', error);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const handleFriendAction = async () => {
    if (!currentUser || !userId || isOwnProfile) return;

    setConnectionLoading(true);
    try {
      if (!connection) {
        await sendFriendRequest(currentUser.id, userId);
        const updated = await getConnectionStatus(currentUser.id, userId);
        setConnection(updated);
        successHaptic();
        Alert.alert('Success', updated?.status === 'accepted' ? 'You are now friends!' : 'Friend request sent!');
      } else if (connection.status === 'pending') {
        if (connection.user_id === currentUser.id) {
          await rejectFriendRequest(connection.id);
          setConnection(null);
          successHaptic();
          Alert.alert('Success', 'Friend request cancelled');
        } else {
          await acceptFriendRequest(connection.id);
          const updated = await getConnectionStatus(currentUser.id, userId);
          setConnection(updated);
          successHaptic();
          Alert.alert('Success', 'Friend request accepted!');
        }
      } else if (connection.status === 'accepted') {
        Alert.alert(
          'Remove Friend',
          'Are you sure you want to remove this friend?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: async () => {
                await removeFriend(currentUser.id, userId);
                setConnection(null);
                successHaptic();
                Alert.alert('Success', 'Friend removed');
              },
            },
          ]
        );
      }
    } catch (error: any) {
      console.error('Error handling friend action:', error);
      Alert.alert('Error', error.message || 'Failed to update connection');
    } finally {
      setConnectionLoading(false);
    }
  };

  const handleMessage = async () => {
    if (!currentUser || !userId) return;
    setMessagingLoading(true);
    mediumHaptic();
    try {
      const conversation = await getOrCreateConversation(currentUser.id, userId);
      router.push(`/messages/${conversation.id}`);
    } catch (error: any) {
      console.error('Error opening conversation:', error);
      const message = error instanceof MessagingUnavailableError
        ? error.message
        : 'Failed to open conversation';
      Alert.alert('Cannot open conversation', message);
    } finally {
      setMessagingLoading(false);
    }
  };

  const handleReport = () => {
    mediumHaptic();
    setReportOpen(true);
  };

  const getFriendButtonConfig = () => {
    if (!connection) return { text: 'Add Friend', icon: 'person-add' as const, style: 'primary' as const };
    if (connection.status === 'pending') {
      return connection.user_id === currentUser?.id
        ? { text: 'Cancel Request', icon: 'close-circle' as const, style: 'warning' as const }
        : { text: 'Accept Request', icon: 'checkmark-circle' as const, style: 'primary' as const };
    }
    if (connection.status === 'accepted') return { text: 'Friends', icon: 'checkmark-circle' as const, style: 'accepted' as const };
    return { text: 'Add Friend', icon: 'person-add' as const, style: 'primary' as const };
  };

  // Rating bar width calculations
  const ratingCategories = useMemo(() => [
    {
      label: 'Sportsmanship',
      value: ratingSummary.averageSportsmanship,
      icon: 'heart' as const,
      color: '#FF6B6B',
    },
    {
      label: 'Skill',
      value: ratingSummary.averageSkill,
      icon: 'flash' as const,
      color: '#5ac8fa',
    },
    {
      label: 'Punctuality',
      value: ratingSummary.averagePunctuality,
      icon: 'time' as const,
      color: '#FF9500',
    },
  ], [ratingSummary]);

  const attendancePct = Math.min(100, Math.max(0, stats.attendanceRate || (stats.totalRuns > 0 ? Math.round((stats.checkIns / stats.totalRuns) * 100) : 0)));

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  if (!player) {
    return (
      <View style={styles.container}>
        <View style={styles.headerBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerBarTitle}>Player Profile</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="person-outline" size={48} color={Colors.textIconMuted} />
          <Text style={styles.emptyText}>Player not found</Text>
        </View>
      </View>
    );
  }

  const friendBtnConfig = getFriendButtonConfig();

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* ── Hero Section ────────────────────────────── */}
        <LinearGradient
          colors={['rgba(52,199,89,0.18)', 'rgba(52,199,89,0.05)', '#0a1a10']}
          style={styles.heroGradient}
        >
          {/* Floating Header */}
          <View style={styles.heroHeaderRow}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={styles.heroHeaderActions}>
              {isOwnProfile && (
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/profile')}
                  style={styles.heroHeaderBtn}
                >
                  <Ionicons name="settings-outline" size={18} color="rgba(255,255,255,0.6)" />
                </TouchableOpacity>
              )}
              {!isOwnProfile && currentUser && (
                <TouchableOpacity onPress={handleReport} style={styles.heroHeaderBtn}>
                  <Ionicons name="flag-outline" size={18} color="rgba(255,255,255,0.6)" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Avatar */}
          <View style={styles.heroAvatarWrap}>
            {player.avatar_url ? (
              <Image source={{ uri: player.avatar_url }} style={styles.heroAvatar} contentFit="cover" />
            ) : (
              <View style={styles.heroAvatar}>
                <Ionicons name="person" size={48} color="rgba(255,255,255,0.35)" />
              </View>
            )}
          </View>

          {/* Name + Badges */}
          <Text style={styles.heroName}>{player.name || 'Anonymous Player'}</Text>
          {isOwnProfile && <Text style={styles.heroEmail}>{player.email}</Text>}

          <View style={styles.heroBadgesRow}>
            {player.skill_level && (
              <View style={[styles.heroBadge, { backgroundColor: getSkillLevelColor(player.skill_level) + '20' }]}>
                <Ionicons name={getSkillLevelIcon(player.skill_level) as any} size={13} color={getSkillLevelColor(player.skill_level)} />
                <Text style={[styles.heroBadgeText, { color: getSkillLevelColor(player.skill_level) }]}>
                  {getSkillLevelLabel(player.skill_level)}
                </Text>
              </View>
            )}
            {ratingSummary.totalRatings > 0 && (
              <View style={styles.heroBadge}>
                <Ionicons name="star" size={13} color="#FFD700" />
                <Text style={[styles.heroBadgeText, { color: '#FFD700' }]}>
                  {ratingSummary.averageOverall.toFixed(1)}
                </Text>
                <Text style={styles.heroBadgeSubtext}>({ratingSummary.totalRatings})</Text>
              </View>
            )}
            {connection?.status === 'accepted' && (
              <View style={[styles.heroBadge, { backgroundColor: 'rgba(52,199,89,0.15)' }]}>
                <Ionicons name="people" size={13} color="#34C759" />
                <Text style={[styles.heroBadgeText, { color: '#34C759' }]}>Friends</Text>
              </View>
            )}
          </View>

          {/* Mutual Friends Badge */}
          {!isOwnProfile && mutualFriends.length > 0 && (
            <View style={styles.mutualFriendsRow}>
              <View style={styles.mutualAvatarStack}>
                {mutualFriends.slice(0, 3).map((f, i) => (
                  <View key={f.id} style={[styles.mutualAvatarWrap, { marginLeft: i > 0 ? -8 : 0, zIndex: 3 - i }]}>
                    {f.avatar_url ? (
                      <Image source={{ uri: f.avatar_url }} style={styles.mutualAvatarImg} contentFit="cover" />
                    ) : (
                      <View style={styles.mutualAvatarPlaceholder}>
                        <Text style={styles.mutualAvatarInitial}>{(f.name || '?')[0].toUpperCase()}</Text>
                      </View>
                    )}
                  </View>
                ))}
              </View>
              <Text style={styles.mutualFriendsText}>
                {mutualFriends.length} mutual {mutualFriends.length === 1 ? 'friend' : 'friends'}
              </Text>
            </View>
          )}

          {/* Quick Action Row */}
          {!isOwnProfile && currentUser && (
            <View style={styles.quickActionRow}>
              <TouchableOpacity
                style={styles.quickActionBtn}
                onPress={handleMessage}
                disabled={messagingLoading}
              >
                {messagingLoading ? (
                  <ActivityIndicator color="#34C759" size="small" />
                ) : (
                  <Ionicons name="chatbubble-outline" size={20} color="#34C759" />
                )}
                <Text style={styles.quickActionLabel}>Message</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.quickActionBtnFill,
                  friendBtnConfig.style === 'warning' && styles.quickActionBtnWarning,
                  friendBtnConfig.style === 'accepted' && styles.quickActionBtnAccepted,
                ]}
                onPress={handleFriendAction}
                disabled={connectionLoading}
              >
                {connectionLoading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name={friendBtnConfig.icon} size={18} color="#fff" />
                    <Text style={styles.quickActionFillLabel}>{friendBtnConfig.text}</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.quickActionBtn} onPress={handleReport}>
                <Ionicons name="flag-outline" size={20} color="#FF3B30" />
                <Text style={[styles.quickActionLabel, { color: '#FF3B30' }]}>Report</Text>
              </TouchableOpacity>
            </View>
          )}
        </LinearGradient>

        {/* ── Stats Overview ───────────────────────────── */}
        <View style={styles.statsSection}>
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Ionicons name="football-outline" size={20} color="#34C759" />
              <Text style={styles.statBoxValue}>{stats.totalRuns}</Text>
              <Text style={styles.statBoxLabel}>Runs</Text>
            </View>
            <View style={styles.statBox}>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FF9500" />
              <Text style={styles.statBoxValue}>{stats.checkIns}</Text>
              <Text style={styles.statBoxLabel}>Check-ins</Text>
            </View>
            <View style={styles.statBox}>
              <Ionicons name="flame-outline" size={20} color="#FF3B30" />
              <Text style={styles.statBoxValue}>{stats.currentStreak}</Text>
              <Text style={styles.statBoxLabel}>Streak</Text>
            </View>
            <View style={styles.statBox}>
              <Ionicons name="trending-up-outline" size={20} color="#5ac8fa" />
              <Text style={styles.statBoxValue}>{attendancePct}%</Text>
              <Text style={styles.statBoxLabel}>Attendance</Text>
            </View>
          </View>

          {/* Streaks */}
          {(stats.currentStreak > 0 || stats.longestStreak > 0) && (
            <View style={styles.streakRow}>
              <View style={styles.streakCard}>
                <Ionicons name="flame" size={22} color="#FF9500" />
                <Text style={styles.streakCardValue}>{stats.currentStreak}</Text>
                <Text style={styles.streakCardLabel}>Current</Text>
              </View>
              <View style={styles.streakCard}>
                <Ionicons name="trophy" size={22} color="#FFD700" />
                <Text style={styles.streakCardValue}>{stats.longestStreak}</Text>
                <Text style={styles.streakCardLabel}>Best</Text>
              </View>
              <View style={styles.streakCard}>
                <Ionicons name="calendar-outline" size={22} color="#5ac8fa" />
                <Text style={styles.streakCardValue}>{stats.totalWeeksPlayed}</Text>
                <Text style={styles.streakCardLabel}>Weeks</Text>
              </View>
            </View>
          )}

          {/* Sport Type Stats */}
          {stats.sportTypeStats && stats.sportTypeStats.length > 0 && (
            <View style={styles.sportStatsContainer}>
              {stats.sportTypeStats.slice(0, 4).map((sport) => (
                <View key={sport.sportType} style={styles.sportStatItem}>
                  <Text style={styles.sportStatValue}>{sport.count}</Text>
                  <Text style={styles.sportStatLabel}>{sport.sportType}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* ── Rating Cards ─────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ratings</Text>

          {/* Overall Rating */}
          <View style={styles.overallRatingCard}>
            <View style={styles.overallRatingLeft}>
              <Text style={styles.overallRatingBig}>
                {ratingSummary.totalRatings > 0 ? ratingSummary.averageOverall.toFixed(1) : '—'}
              </Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Ionicons
                    key={star}
                    name={star <= Math.round(ratingSummary.averageOverall) ? 'star' : 'star-outline'}
                    size={14}
                    color={star <= Math.round(ratingSummary.averageOverall) ? '#FFD700' : 'rgba(255,255,255,0.15)'}
                  />
                ))}
              </View>
              <Text style={styles.overallRatingCount}>
                {ratingSummary.totalRatings > 0 ? `${ratingSummary.totalRatings} ratings` : 'No ratings yet'}
              </Text>
            </View>
            <View style={styles.overallRatingRight}>
              {ratingCategories.map((cat) => (
                <View key={cat.label} style={styles.ratingBarRow}>
                  <View style={styles.ratingBarLabelWrap}>
                    <Ionicons name={cat.icon} size={13} color={cat.color} />
                    <Text style={styles.ratingBarLabel}>{cat.label}</Text>
                  </View>
                  <View style={styles.ratingBarTrack}>
                    <View
                      style={[
                        styles.ratingBarFill,
                        {
                          width: `${cat.value > 0 ? (cat.value / 5) * 100 : 0}%`,
                          backgroundColor: cat.color,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.ratingBarValue}>
                    {cat.value > 0 ? cat.value.toFixed(1) : '—'}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Recent Reviews */}
          {recentRatings.length > 0 && (
            <View style={styles.reviewsContainer}>
              <Text style={styles.subSectionTitle}>Recent Reviews</Text>
              {recentRatings.map((rating) => (
                <View key={rating.id} style={styles.reviewCard}>
                  <View style={styles.reviewHeader}>
                    <View style={styles.reviewAuthorRow}>
                      {rating.rater?.avatar_url ? (
                        <Image source={{ uri: rating.rater.avatar_url }} style={styles.reviewAuthorAvatar} contentFit="cover" />
                      ) : (
                        <View style={styles.reviewAuthorAvatarPlaceholder}>
                          <Text style={styles.reviewAuthorInitial}>
                            {(rating.rater?.name || '?')[0].toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.reviewAuthor}>
                        {rating.rater?.name || 'Anonymous'}
                      </Text>
                    </View>
                    <View style={styles.reviewRatingBadge}>
                      <Ionicons name="star" size={11} color="#FFD700" />
                      <Text style={styles.reviewRatingText}>
                        {rating.overall_rating?.toFixed(1) || '—'}
                      </Text>
                    </View>
                  </View>
                  {rating.comment ? (
                    <Text style={styles.reviewComment}>{rating.comment}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>

        {/* ── Preferred Positions ──────────────────────── */}
        {userPositions.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Preferred Positions</Text>
            {Object.entries(groupPositionsBySport(userPositions)).map(([sport, positions]) => (
              <View key={sport} style={styles.positionSportSection}>
                <Text style={styles.positionSportLabel}>{sport}</Text>
                <View style={styles.positionTagsRow}>
                  {positions.primary.map(pos => (
                    <View key={pos.id} style={[styles.positionTag, { backgroundColor: 'rgba(52,199,89,0.12)', borderColor: 'rgba(52,199,89,0.3)' }]}>
                      <Text style={[styles.positionTagCode, { color: '#34C759' }]}>{pos.position_code}</Text>
                      <Text style={styles.positionTagName}>{pos.position_name}</Text>
                    </View>
                  ))}
                  {positions.secondary.map(pos => (
                    <View key={pos.id} style={[styles.positionTag, { backgroundColor: 'rgba(90,200,250,0.12)', borderColor: 'rgba(90,200,250,0.3)' }]}>
                      <Text style={[styles.positionTagCode, { color: '#5ac8fa' }]}>{pos.position_code}</Text>
                      <Text style={styles.positionTagName}>{pos.position_name}</Text>
                    </View>
                  ))}
                  {positions.canPlay.map(pos => (
                    <View key={pos.id} style={[styles.positionTag, { backgroundColor: 'rgba(255,149,0,0.12)', borderColor: 'rgba(255,149,0,0.3)' }]}>
                      <Text style={[styles.positionTagCode, { color: '#FF9500' }]}>{pos.position_code}</Text>
                      <Text style={styles.positionTagName}>{pos.position_name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── Recent Runs Together ─────────────────────── */}
        {!isOwnProfile && sharedRuns.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="git-merge-outline" size={18} color="#34C759" />
              <Text style={styles.sectionTitle}>Runs Together</Text>
              <View style={styles.sharedRunsCount}>
                <Text style={styles.sharedRunsCountText}>{sharedRuns.length}</Text>
              </View>
            </View>
            {sharedRuns.map((run) => {
              const runStatus = getRunStatus(run);
              const statusInfo = getRunStatusInfo(runStatus);
              return (
                <TouchableOpacity
                  key={run.id}
                  style={styles.sharedRunCard}
                  onPress={() => router.push(`/run-details?runId=${run.id}`)}
                >
                  <View style={styles.sharedRunLeft}>
                    <Text style={styles.sharedRunFacility}>{run.facility?.name || 'Unknown'}</Text>
                    <Text style={styles.sharedRunDate}>
                      {formatDate(run.start_time)} · {run.format}
                    </Text>
                  </View>
                  <View style={[styles.sharedRunStatusBadge, { backgroundColor: statusInfo.color + '20' }]}>
                    <Ionicons name={statusInfo.icon as any} size={11} color={statusInfo.color} />
                    <Text style={[styles.sharedRunStatusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* ── Recent Runs ──────────────────────────────── */}
        {recentRuns.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Runs</Text>
            {recentRuns.map((item) => {
              const status = getRunStatus(item);
              const statusInfo = getRunStatusInfo(status);
              const playerCount = item.participants?.length || 0;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.runCard}
                  onPress={() => router.push(`/run-details?runId=${item.id}`)}
                >
                  <View style={styles.runCardHeader}>
                    <View style={styles.runCardInfo}>
                      <Text style={styles.runFacilityName}>{item.facility?.name || 'Unknown Facility'}</Text>
                      <Text style={styles.runFormat}>{item.format}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
                      <Ionicons name={statusInfo.icon as any} size={11} color={statusInfo.color} />
                      <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
                    </View>
                  </View>
                  <View style={styles.runCardDetails}>
                    <View style={styles.detailRow}>
                      <Ionicons name="calendar-outline" size={13} color={Colors.textIconMuted} />
                      <Text style={styles.detailText}>
                        {`${formatDate(item.start_time)} at ${formatTime(item.start_time)}`}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Ionicons name="people-outline" size={13} color={Colors.textIconMuted} />
                      <Text style={styles.detailText}>
                        {`${playerCount}/${item.max_players} players`}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {!isOwnProfile && userId ? (
        <ReportContentModal
          visible={reportOpen}
          onClose={() => setReportOpen(false)}
          title="Report player"
          subtitle="Tell us what happened. We review every report."
          targetType="user"
          targetId={userId}
          subjectUserId={userId}
          onSubmitted={() =>
            Alert.alert(
              'Thanks',
              'Your report was submitted. Our team will review it.'
            )
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  scrollView: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a1a10',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
  // Hero
  heroGradient: {
    paddingTop: 54,
    paddingBottom: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  heroHeaderActions: {
    flexDirection: 'row',
    gap: 8,
  },
  heroHeaderBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarWrap: {
    marginBottom: 14,
  },
  heroAvatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  heroName: {
    fontSize: 24,
    fontWeight: '900',
    color: Colors.textLight,
    marginBottom: 2,
    textAlign: 'center',
  },
  heroEmail: {
    fontSize: 13,
    color: Colors.textIconMuted,
    marginBottom: 6,
  },
  heroBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textGreenMid,
  },
  heroBadgeSubtext: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textIconMuted,
  },
  // Mutual Friends
  mutualFriendsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.08)',
  },
  mutualAvatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mutualAvatarWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#0a1a10',
    overflow: 'hidden',
  },
  mutualAvatarImg: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  mutualAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mutualAvatarInitial: {
    fontSize: 10,
    fontWeight: '800',
    color: '#34C759',
  },
  mutualFriendsText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#34C759',
  },
  // Quick Action Row
  quickActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    width: '100%',
  },
  quickActionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  quickActionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textGreenMid,
  },
  quickActionBtnFill: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#34C759',
  },
  quickActionBtnWarning: {
    backgroundColor: '#FF9500',
  },
  quickActionBtnAccepted: {
    backgroundColor: 'rgba(52,199,89,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  quickActionFillLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
  // Stats Section
  statsSection: {
    padding: 16,
    gap: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 4,
  },
  statBoxValue: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textLight,
  },
  statBoxLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textIconMuted,
  },
  streakRow: {
    flexDirection: 'row',
    gap: 10,
  },
  streakCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 4,
  },
  streakCardValue: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.textLight,
  },
  streakCardLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textIconMuted,
  },
  sportStatsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  sportStatItem: {
    flex: 1,
    minWidth: '45%',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  sportStatValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#34C759',
    marginBottom: 2,
  },
  sportStatLabel: {
    fontSize: 11,
    color: Colors.textIconMuted,
    textTransform: 'capitalize',
    fontWeight: '600',
  },
  // Sections
  section: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(52,199,89,0.08)',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textLight,
    marginBottom: 14,
  },
  subSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textGreenMid,
    marginBottom: 10,
  },
  // Rating Cards
  overallRatingCard: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 16,
  },
  overallRatingLeft: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 80,
  },
  overallRatingBig: {
    fontSize: 36,
    fontWeight: '900',
    color: Colors.textLight,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
    marginVertical: 4,
  },
  overallRatingCount: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textIconMuted,
  },
  overallRatingRight: {
    flex: 1,
    justifyContent: 'center',
    gap: 10,
  },
  ratingBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ratingBarLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 100,
  },
  ratingBarLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textIconMuted,
  },
  ratingBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  ratingBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  ratingBarValue: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textGreenMid,
    width: 28,
    textAlign: 'right',
  },
  // Reviews
  reviewsContainer: {
    marginTop: 16,
  },
  reviewCard: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  reviewAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewAuthorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  reviewAuthorAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewAuthorInitial: {
    fontSize: 10,
    fontWeight: '800',
    color: '#34C759',
  },
  reviewAuthor: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textGreenMid,
  },
  reviewRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,215,0,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  reviewRatingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFD700',
  },
  reviewComment: {
    fontSize: 13,
    color: Colors.textGreenMuted,
    lineHeight: 18,
  },
  // Positions
  positionSportSection: {
    marginBottom: 14,
  },
  positionSportLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textIconMuted,
    marginBottom: 8,
    textTransform: 'capitalize',
  },
  positionTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  positionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  positionTagCode: {
    fontSize: 13,
    fontWeight: '700',
  },
  positionTagName: {
    fontSize: 12,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
  // Shared Runs
  sharedRunsCount: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharedRunsCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#34C759',
  },
  sharedRunCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    marginBottom: 8,
  },
  sharedRunLeft: {
    flex: 1,
  },
  sharedRunFacility: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textLight,
    marginBottom: 2,
  },
  sharedRunDate: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textIconMuted,
  },
  sharedRunStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  sharedRunStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  // Run Cards
  runCard: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  runCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  runCardInfo: {
    flex: 1,
  },
  runFacilityName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textLight,
    marginBottom: 2,
  },
  runFormat: {
    fontSize: 12,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  runCardDetails: {
    gap: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: 12,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
});
