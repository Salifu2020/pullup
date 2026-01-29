import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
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
  getPreferenceLevelColor,
} from '../../src/services/positions';
import { UserPositionWithDetails } from '../../src/types';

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
      }
    }
  }, [userId, currentUser]);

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

      // Fetch all runs the player has joined
      const { data: allRuns, error } = await supabase
        .from('run_participants')
        .select('checked_in, run:runs(id, start_time, status)')
        .eq('user_id', userId);

      if (error) throw error;

      if (allRuns) {
        const totalRuns = allRuns.length;
        const checkIns = allRuns.filter((r: any) => r.checked_in).length;

        // Calculate upcoming and past runs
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
        // Send friend request
        const newConnection = await sendFriendRequest(currentUser.id, userId);
        setConnection(newConnection);
        successHaptic();
        Alert.alert('Success', 'Friend request sent!');
      } else if (connection.status === 'pending') {
        if (connection.user_id === currentUser.id) {
          // Cancel sent request
          await rejectFriendRequest(connection.id);
          setConnection(null);
          successHaptic();
          Alert.alert('Success', 'Friend request cancelled');
        } else {
          // Accept incoming request
          const accepted = await acceptFriendRequest(connection.id);
          setConnection(accepted);
          successHaptic();
          Alert.alert('Success', 'Friend request accepted!');
        }
      } else if (connection.status === 'accepted') {
        // Remove friend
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

  const getFriendButtonText = () => {
    if (!connection) return 'Add Friend';
    if (connection.status === 'pending') {
      return connection.user_id === currentUser?.id ? 'Cancel Request' : 'Accept Request';
    }
    if (connection.status === 'accepted') return 'Remove Friend';
    return 'Add Friend';
  };

  const renderRunItem = ({ item }: { item: RunWithFacility }) => {
    const status = getRunStatus(item);
    const statusInfo = getRunStatusInfo(status);
    const playerCount = item.participants?.length || 0;

    return (
      <TouchableOpacity
        style={styles.runCard}
        onPress={() => router.push(`/run-details?runId=${item.id}`)}
      >
        <View style={styles.runCardHeader}>
          <View style={styles.runCardInfo}>
            <Text style={styles.facilityName}>{item.facility?.name || 'Unknown Facility'}</Text>
            <Text style={styles.runFormat}>{item.format}</Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: statusInfo.color + '20' },
            ]}
          >
            <Ionicons name={statusInfo.icon as any} size={12} color={statusInfo.color} />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
        </View>

        <View style={styles.runCardDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={14} color="#666" />
            <Text style={styles.detailText}>
              {`${formatDate(item.start_time)} at ${formatTime(item.start_time)}`}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="people-outline" size={14} color="#666" />
            <Text style={styles.detailText}>
              {`${playerCount}/${item.max_players} players`}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!player) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Player Profile</Text>
        </View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Player not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Player Profile</Text>
        {isOwnProfile && (
          <TouchableOpacity
            onPress={() => router.push('/profile')}
            style={styles.editButton}
          >
            <Ionicons name="settings-outline" size={20} color="#007AFF" />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.content}>
        {/* Profile Section */}
        <View style={styles.profileSection}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={48} color="#666" />
            </View>
          </View>
          <View style={styles.playerHeaderRow}>
            <View style={styles.playerNameContainer}>
              <Text style={styles.name}>{player.name || 'Anonymous Player'}</Text>
              {isOwnProfile && <Text style={styles.email}>{player.email}</Text>}
            </View>
            {player.skill_level && (
              <View style={[styles.skillBadge, { backgroundColor: getSkillLevelColor(player.skill_level) + '20' }]}>
                <Ionicons name={getSkillLevelIcon(player.skill_level) as any} size={16} color={getSkillLevelColor(player.skill_level)} />
                <Text style={[styles.skillBadgeText, { color: getSkillLevelColor(player.skill_level) }]}>
                  {getSkillLevelLabel(player.skill_level)}
                </Text>
              </View>
            )}
          </View>
          {!isOwnProfile && currentUser && (
            <TouchableOpacity
              style={[
                styles.friendButton,
                connection?.status === 'accepted' && styles.friendButtonAccepted,
                connection?.status === 'pending' && connection.user_id === currentUser.id && styles.friendButtonPending,
              ]}
              onPress={handleFriendAction}
              disabled={connectionLoading}
            >
              {connectionLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons
                    name={
                      connection?.status === 'accepted'
                        ? 'checkmark-circle'
                        : connection?.status === 'pending' && connection.user_id === currentUser.id
                        ? 'close-circle'
                        : 'person-add'
                    }
                    size={18}
                    color="#fff"
                  />
                  <Text style={styles.friendButtonText}>{getFriendButtonText()}</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Preferred Positions */}
        {userPositions.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Preferred Positions</Text>
            {Object.entries(groupPositionsBySport(userPositions)).map(([sport, positions]) => (
              <View key={sport} style={styles.positionSportSection}>
                <Text style={styles.positionSportLabel}>{sport}</Text>
                <View style={styles.positionTagsRow}>
                  {positions.primary.map(pos => (
                    <View key={pos.id} style={[styles.positionTag, { backgroundColor: '#E8F5E9', borderColor: '#34C759' }]}>
                      <Text style={[styles.positionTagCode, { color: '#34C759' }]}>{pos.position_code}</Text>
                      <Text style={styles.positionTagName}>{pos.position_name}</Text>
                    </View>
                  ))}
                  {positions.secondary.map(pos => (
                    <View key={pos.id} style={[styles.positionTag, { backgroundColor: '#E3F2FD', borderColor: '#007AFF' }]}>
                      <Text style={[styles.positionTagCode, { color: '#007AFF' }]}>{pos.position_code}</Text>
                      <Text style={styles.positionTagName}>{pos.position_name}</Text>
                    </View>
                  ))}
                  {positions.canPlay.map(pos => (
                    <View key={pos.id} style={[styles.positionTag, { backgroundColor: '#FFF3E0', borderColor: '#FF9500' }]}>
                      <Text style={[styles.positionTagCode, { color: '#FF9500' }]}>{pos.position_code}</Text>
                      <Text style={styles.positionTagName}>{pos.position_name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Statistics Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Statistics</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.totalRuns}</Text>
              <Text style={styles.statLabel}>Total Runs</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.upcomingRuns}</Text>
              <Text style={styles.statLabel}>Upcoming</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.pastRuns}</Text>
              <Text style={styles.statLabel}>Past</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.checkIns}</Text>
              <Text style={styles.statLabel}>Check-ins</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.attendanceRate}%</Text>
              <Text style={styles.statLabel}>Attendance</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.currentStreak}</Text>
              <Text style={styles.statLabel}>Week Streak</Text>
            </View>
          </View>

          {/* Streaks */}
          {(stats.currentStreak > 0 || stats.longestStreak > 0) && (
            <View style={styles.streakContainer}>
              <View style={styles.streakItem}>
                <Ionicons name="flame" size={20} color="#FF9500" />
                <View style={styles.streakInfo}>
                  <Text style={styles.streakLabel}>Current Streak</Text>
                  <Text style={styles.streakValue}>{`${stats.currentStreak} weeks`}</Text>
                </View>
              </View>
              <View style={styles.streakItem}>
                <Ionicons name="trophy" size={20} color="#FFD700" />
                <View style={styles.streakInfo}>
                  <Text style={styles.streakLabel}>Longest Streak</Text>
                  <Text style={styles.streakValue}>{`${stats.longestStreak} weeks`}</Text>
                </View>
              </View>
            </View>
          )}

          {/* Sport Type Stats */}
          {stats.sportTypeStats.length > 0 && (
            <View style={styles.subSection}>
              <Text style={styles.subSectionTitle}>By Sport</Text>
              <View style={styles.sportStatsContainer}>
                {stats.sportTypeStats.slice(0, 4).map((sport) => (
                  <View key={sport.sportType} style={styles.sportStatItem}>
                    <Text style={styles.sportStatValue}>{sport.count}</Text>
                    <Text style={styles.sportStatLabel}>{sport.sportType}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* Ratings Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ratings</Text>
          <View style={styles.ratingSummaryCard}>
            <View style={styles.ratingSummaryHeader}>
              <Ionicons name="star" size={18} color="#FFD700" />
              <Text style={styles.ratingSummaryValue}>
                {ratingSummary.totalRatings > 0 ? ratingSummary.averageOverall.toFixed(1) : '—'}
              </Text>
              <Text style={styles.ratingSummaryLabel}>
                {ratingSummary.totalRatings > 0
                  ? `${ratingSummary.totalRatings} ratings`
                  : 'No ratings yet'}
              </Text>
            </View>
            <View style={styles.ratingSummaryDetails}>
              <View style={styles.ratingDetailItem}>
                <Text style={styles.ratingDetailLabel}>Sportsmanship</Text>
                <Text style={styles.ratingDetailValue}>
                  {ratingSummary.averageSportsmanship > 0 ? ratingSummary.averageSportsmanship.toFixed(1) : '—'}
                </Text>
              </View>
              <View style={styles.ratingDetailItem}>
                <Text style={styles.ratingDetailLabel}>Skill</Text>
                <Text style={styles.ratingDetailValue}>
                  {ratingSummary.averageSkill > 0 ? ratingSummary.averageSkill.toFixed(1) : '—'}
                </Text>
              </View>
              <View style={styles.ratingDetailItem}>
                <Text style={styles.ratingDetailLabel}>Punctuality</Text>
                <Text style={styles.ratingDetailValue}>
                  {ratingSummary.averagePunctuality > 0 ? ratingSummary.averagePunctuality.toFixed(1) : '—'}
                </Text>
              </View>
            </View>
          </View>

          {recentRatings.length > 0 && (
            <View style={styles.subSection}>
              <Text style={styles.subSectionTitle}>Recent Reviews</Text>
              <View style={styles.reviewsList}>
                {recentRatings.map((rating) => (
                  <View key={rating.id} style={styles.reviewCard}>
                    <View style={styles.reviewHeader}>
                      <Text style={styles.reviewAuthor}>
                        {rating.rater?.name || 'Anonymous'}
                      </Text>
                      <View style={styles.reviewRatingBadge}>
                        <Ionicons name="star" size={12} color="#FFD700" />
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
            </View>
          )}
        </View>

        {/* Recent Runs Section */}
        {recentRuns.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Runs</Text>
            <FlatList
              data={recentRuns}
              renderItem={renderRunItem}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingTop: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
  },
  editButton: {
    padding: 4,
  },
  content: {
    flex: 1,
  },
  profileSection: {
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#000',
  },
  email: {
    fontSize: 16,
    color: '#666',
  },
  playerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
  },
  playerNameContainer: {
    flex: 1,
  },
  skillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  skillBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#000',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8f8f8',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  runCard: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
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
  facilityName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 2,
  },
  runFormat: {
    fontSize: 12,
    color: '#666',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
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
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
  },
  streakContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  streakItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    padding: 12,
    borderRadius: 12,
    gap: 10,
  },
  streakInfo: {
    flex: 1,
  },
  streakLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  streakValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  subSection: {
    marginTop: 20,
  },
  subSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 12,
  },
  ratingSummaryCard: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
  },
  ratingSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  ratingSummaryValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#000',
  },
  ratingSummaryLabel: {
    fontSize: 14,
    color: '#666',
  },
  ratingSummaryDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ratingDetailItem: {
    flex: 1,
    alignItems: 'center',
  },
  ratingDetailLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  ratingDetailValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  reviewsList: {
    gap: 10,
  },
  reviewCard: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 12,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  reviewAuthor: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  reviewRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF8E1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  reviewRatingText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FF9500',
  },
  reviewComment: {
    fontSize: 13,
    color: '#666',
  },
  sportStatsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  sportStatItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8f8f8',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  sportStatValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  sportStatLabel: {
    fontSize: 12,
    color: '#666',
    textTransform: 'capitalize',
  },
  friendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginTop: 16,
    gap: 8,
  },
  friendButtonAccepted: {
    backgroundColor: '#34C759',
  },
  friendButtonPending: {
    backgroundColor: '#FF9500',
  },
  friendButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  positionSportSection: {
    marginBottom: 16,
  },
  positionSportLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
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
    color: '#666',
  },
});
