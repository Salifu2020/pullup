import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Share,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import {
  League,
  LeagueMember,
  LeagueStanding,
  LeagueRun,
} from '../../src/types';
import {
  getLeague,
  getLeagueMembers,
  getLeagueStandings,
  getLeagueRuns,
  joinLeague,
  leaveLeague,
  isLeagueMember,
  createLeagueInvite,
  getRankChange,
  getRankChangeAmount,
} from '../../src/services/leagues';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';

type TabType = 'standings' | 'runs' | 'members';

export default function LeagueDetailsScreen() {
  const { leagueId } = useLocalSearchParams<{ leagueId: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [league, setLeague] = useState<League | null>(null);
  const [standings, setStandings] = useState<LeagueStanding[]>([]);
  const [members, setMembers] = useState<LeagueMember[]>([]);
  const [runs, setRuns] = useState<LeagueRun[]>([]);
  const [membership, setMembership] = useState<LeagueMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('standings');

  const fetchData = useCallback(async () => {
    if (!leagueId) return;

    try {
      const [leagueData, standingsData, membersData, runsData] = await Promise.all([
        getLeague(leagueId),
        getLeagueStandings(leagueId),
        getLeagueMembers(leagueId, { status: 'active' }),
        getLeagueRuns(leagueId, { limit: 10 }),
      ]);

      setLeague(leagueData);
      setStandings(standingsData);
      setMembers(membersData);
      setRuns(runsData);

      if (user && leagueData) {
        const memberStatus = await isLeagueMember(leagueId, user.id);
        setMembership(memberStatus);
      }
    } catch (error) {
      console.error('Error fetching league data:', error);
      Alert.alert('Error', 'Failed to load league details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [leagueId, user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleJoin = async () => {
    if (!user || !league) return;

    setJoining(true);
    mediumHaptic();

    try {
      await joinLeague(league.id, user.id);
      successHaptic();
      Alert.alert('Joined!', `You've joined ${league.name}`);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to join league');
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (!user || !league) return;

    Alert.alert(
      'Leave League',
      `Are you sure you want to leave ${league.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            try {
              await leaveLeague(league.id, user.id);
              successHaptic();
              fetchData();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to leave league');
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    if (!league) return;

    try {
      const inviteResult = await createLeagueInvite(league.id, user!.id, {
        expiresInDays: 7,
      });

      await Share.share({
        title: `Join ${league.name} on PullUp`,
        message: `Join my league "${league.name}" on PullUp!\n\nUse invite code: ${inviteResult.invite_code}`,
      });
    } catch (error: any) {
      console.error('Error sharing:', error);
    }
  };

  const renderStandingRow = (standing: LeagueStanding, index: number) => {
    const rankChange = getRankChange(standing);
    const changeAmount = getRankChangeAmount(standing);
    const isCurrentUser = standing.user_id === user?.id;

    return (
      <TouchableOpacity
        key={standing.id}
        style={[styles.standingRow, isCurrentUser && styles.standingRowHighlight]}
        onPress={() => router.push(`/player/${standing.user_id}`)}
      >
        <View style={styles.rankContainer}>
          <Text style={[styles.rank, index < 3 && styles.rankTop]}>
            {standing.rank}
          </Text>
          {rankChange !== 'same' && (
            <View style={styles.rankChange}>
              <Ionicons
                name={rankChange === 'up' ? 'caret-up' : 'caret-down'}
                size={10}
                color={rankChange === 'up' ? '#34C759' : '#FF3B30'}
              />
              <Text
                style={[
                  styles.rankChangeText,
                  { color: rankChange === 'up' ? '#34C759' : '#FF3B30' },
                ]}
              >
                {Math.abs(changeAmount)}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.playerInfo}>
          {standing.user?.avatar_url ? (
            <Image
              source={{ uri: standing.user.avatar_url }}
              style={styles.playerAvatar}
              contentFit="cover"
            />
          ) : (
            <View style={styles.playerAvatarPlaceholder}>
              <Ionicons name="person" size={16} color="#999" />
            </View>
          )}
          <View style={styles.playerDetails}>
            <Text style={styles.playerName} numberOfLines={1}>
              {standing.user?.name || 'Anonymous'}
              {isCurrentUser && ' (You)'}
            </Text>
            <Text style={styles.playerStats}>
              {standing.games_played} games • {standing.wins}W {standing.draws}D {standing.losses}L
            </Text>
          </View>
        </View>

        <View style={styles.pointsContainer}>
          <Text style={styles.points}>{standing.points}</Text>
          <Text style={styles.pointsLabel}>pts</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderMemberCard = (member: LeagueMember) => {
    const isCurrentUser = member.user_id === user?.id;

    return (
      <TouchableOpacity
        key={member.id}
        style={styles.memberCard}
        onPress={() => router.push(`/player/${member.user_id}`)}
      >
        {member.user?.avatar_url ? (
          <Image
            source={{ uri: member.user.avatar_url }}
            style={styles.memberAvatar}
            contentFit="cover"
          />
        ) : (
          <View style={styles.memberAvatarPlaceholder}>
            <Ionicons name="person" size={20} color="#999" />
          </View>
        )}
        <Text style={styles.memberName} numberOfLines={1}>
          {member.user?.name || 'Anonymous'}
          {isCurrentUser && ' (You)'}
        </Text>
        {member.role !== 'member' && (
          <View style={[styles.roleBadge, member.role === 'owner' && styles.roleBadgeOwner]}>
            <Text style={styles.roleBadgeText}>
              {member.role === 'owner' ? 'Owner' : 'Admin'}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderRunCard = (leagueRun: LeagueRun) => {
    const run = leagueRun.run;
    if (!run) return null;

    const date = new Date(run.start_time);
    const isPast = date < new Date();

    return (
      <TouchableOpacity
        key={leagueRun.id}
        style={styles.runCard}
        onPress={() => router.push(`/run-details?runId=${run.id}`)}
      >
        <View style={styles.runDate}>
          <Text style={styles.runDateDay}>{date.getDate()}</Text>
          <Text style={styles.runDateMonth}>
            {date.toLocaleDateString('en-US', { month: 'short' })}
          </Text>
        </View>
        <View style={styles.runInfo}>
          <Text style={styles.runTitle} numberOfLines={1}>
            {run.facility?.name || 'Unknown Facility'}
          </Text>
          <Text style={styles.runSubtitle}>
            {run.format} • {run.participants?.length || 0}/{run.max_players} players
          </Text>
        </View>
        <View style={styles.runMeta}>
          {leagueRun.match_type !== 'regular' && (
            <View style={[styles.matchTypeBadge, styles[`matchType_${leagueRun.match_type}`]]}>
              <Text style={styles.matchTypeBadgeText}>
                {leagueRun.match_type.charAt(0).toUpperCase() + leagueRun.match_type.slice(1)}
              </Text>
            </View>
          )}
          <View style={[styles.statusBadge, isPast ? styles.statusPast : styles.statusUpcoming]}>
            <Text style={styles.statusBadgeText}>{isPast ? 'Completed' : 'Upcoming'}</Text>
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

  if (!league) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>League not found</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.errorLink}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isOwner = league.created_by === user?.id;
  const isAdmin = membership?.role === 'admin' || isOwner;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={styles.headerActions}>
          {membership && (
            <TouchableOpacity onPress={handleShare} style={styles.headerButton}>
              <Ionicons name="share-outline" size={22} color="#fff" />
            </TouchableOpacity>
          )}
          {isAdmin && (
            <TouchableOpacity
              onPress={() => router.push(`/leagues/edit?leagueId=${league.id}`)}
              style={styles.headerButton}
            >
              <Ionicons name="settings-outline" size={22} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* League Info */}
        <View style={styles.leagueHeader}>
          <View style={styles.leagueImageContainer}>
            {league.image_url ? (
              <Image
                source={{ uri: league.image_url }}
                style={styles.leagueImage}
                contentFit="cover"
              />
            ) : (
              <View style={styles.leagueImagePlaceholder}>
                <Ionicons name="trophy" size={48} color="rgba(255,255,255,0.5)" />
              </View>
            )}
          </View>
          <Text style={styles.leagueName}>{league.name}</Text>
          {league.description && (
            <Text style={styles.leagueDescription}>{league.description}</Text>
          )}

          <View style={styles.leagueStats}>
            <View style={styles.leagueStat}>
              <Text style={styles.leagueStatValue}>{league.member_count || 0}</Text>
              <Text style={styles.leagueStatLabel}>Members</Text>
            </View>
            <View style={styles.leagueStatDivider} />
            <View style={styles.leagueStat}>
              <Text style={styles.leagueStatValue}>{runs.length}</Text>
              <Text style={styles.leagueStatLabel}>Runs</Text>
            </View>
            <View style={styles.leagueStatDivider} />
            <View style={styles.leagueStat}>
              <Text style={styles.leagueStatValue}>{league.sport_type}</Text>
              <Text style={styles.leagueStatLabel}>Sport</Text>
            </View>
          </View>

          {league.season_name && (
            <View style={styles.seasonBadge}>
              <Ionicons name="calendar" size={14} color="#007AFF" />
              <Text style={styles.seasonBadgeText}>{league.season_name}</Text>
            </View>
          )}

          {/* Join/Leave Button */}
          {user && !membership && (
            <TouchableOpacity
              style={styles.joinButton}
              onPress={handleJoin}
              disabled={joining}
            >
              {joining ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="enter-outline" size={20} color="#fff" />
                  <Text style={styles.joinButtonText}>Join League</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {membership && !isOwner && (
            <TouchableOpacity style={styles.leaveButton} onPress={handleLeave}>
              <Ionicons name="exit-outline" size={20} color="#FF3B30" />
              <Text style={styles.leaveButtonText}>Leave League</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {(['standings', 'runs', 'members'] as TabType[]).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => {
                mediumHaptic();
                setActiveTab(tab);
              }}
            >
              <Ionicons
                name={
                  tab === 'standings'
                    ? 'podium'
                    : tab === 'runs'
                    ? 'basketball'
                    : 'people'
                }
                size={18}
                color={activeTab === tab ? '#007AFF' : '#666'}
              />
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab Content */}
        <View style={styles.tabContent}>
          {activeTab === 'standings' && (
            <View style={styles.standingsContainer}>
              {standings.length === 0 ? (
                <View style={styles.emptyTab}>
                  <Ionicons name="podium-outline" size={48} color="#ccc" />
                  <Text style={styles.emptyTabText}>No standings yet</Text>
                  <Text style={styles.emptyTabSubtext}>
                    Check in to runs to earn points!
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.standingsHeader}>
                    <Text style={styles.standingsHeaderText}>Rank</Text>
                    <Text style={[styles.standingsHeaderText, { flex: 1 }]}>Player</Text>
                    <Text style={styles.standingsHeaderText}>Points</Text>
                  </View>
                  {standings.map((standing, index) => renderStandingRow(standing, index))}
                </>
              )}
            </View>
          )}

          {activeTab === 'runs' && (
            <View style={styles.runsContainer}>
              {runs.length === 0 ? (
                <View style={styles.emptyTab}>
                  <Ionicons name="basketball-outline" size={48} color="#ccc" />
                  <Text style={styles.emptyTabText}>No league runs yet</Text>
                  {isAdmin && (
                    <Text style={styles.emptyTabSubtext}>
                      Add runs to this league from the run details screen
                    </Text>
                  )}
                </View>
              ) : (
                runs.map(renderRunCard)
              )}
            </View>
          )}

          {activeTab === 'members' && (
            <View style={styles.membersContainer}>
              {members.length === 0 ? (
                <View style={styles.emptyTab}>
                  <Ionicons name="people-outline" size={48} color="#ccc" />
                  <Text style={styles.emptyTabText}>No members yet</Text>
                </View>
              ) : (
                <View style={styles.membersGrid}>
                  {members.map(renderMemberCard)}
                </View>
              )}
            </View>
          )}
        </View>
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 10,
  },
  errorLink: {
    fontSize: 16,
    color: '#007AFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#007AFF',
  },
  backButton: {
    padding: 4,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  leagueHeader: {
    padding: 20,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  leagueImageContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  leagueImage: {
    width: '100%',
    height: '100%',
  },
  leagueImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leagueName: {
    fontSize: 24,
    fontWeight: '700',
    color: '#000',
    textAlign: 'center',
    marginBottom: 8,
  },
  leagueDescription: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  leagueStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  leagueStat: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  leagueStatValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#007AFF',
    textTransform: 'capitalize',
  },
  leagueStatLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  leagueStatDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#eee',
  },
  seasonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#007AFF15',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 16,
  },
  seasonBadgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
  },
  joinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#34C759',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    width: '100%',
  },
  joinButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  leaveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FF3B3015',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    width: '100%',
  },
  leaveButtonText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: '600',
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#007AFF',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  tabTextActive: {
    color: '#007AFF',
  },
  tabContent: {
    padding: 16,
  },
  emptyTab: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTabText: {
    fontSize: 16,
    color: '#666',
    marginTop: 12,
  },
  emptyTabSubtext: {
    fontSize: 13,
    color: '#999',
    marginTop: 4,
    textAlign: 'center',
  },
  standingsContainer: {},
  standingsHeader: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    marginBottom: 8,
  },
  standingsHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#999',
    textTransform: 'uppercase',
    width: 60,
  },
  standingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  standingRowHighlight: {
    backgroundColor: '#007AFF08',
    borderColor: '#007AFF30',
  },
  rankContainer: {
    width: 50,
    alignItems: 'center',
  },
  rank: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  rankTop: {
    color: '#FFD700',
  },
  rankChange: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  rankChangeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  playerInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  playerAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerDetails: {
    flex: 1,
  },
  playerName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#000',
  },
  playerStats: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  pointsContainer: {
    alignItems: 'center',
    width: 50,
  },
  points: {
    fontSize: 20,
    fontWeight: '700',
    color: '#007AFF',
  },
  pointsLabel: {
    fontSize: 10,
    color: '#999',
  },
  runsContainer: {},
  runCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  runDate: {
    width: 50,
    alignItems: 'center',
  },
  runDateDay: {
    fontSize: 20,
    fontWeight: '700',
    color: '#007AFF',
  },
  runDateMonth: {
    fontSize: 11,
    color: '#666',
    textTransform: 'uppercase',
  },
  runInfo: {
    flex: 1,
    marginLeft: 12,
  },
  runTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#000',
  },
  runSubtitle: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  runMeta: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 4,
  },
  matchTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  matchType_playoff: {
    backgroundColor: '#FF950020',
  },
  matchType_final: {
    backgroundColor: '#FFD70020',
  },
  matchType_friendly: {
    backgroundColor: '#34C75920',
  },
  matchTypeBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#666',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusUpcoming: {
    backgroundColor: '#007AFF20',
  },
  statusPast: {
    backgroundColor: '#f0f0f0',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#666',
  },
  membersContainer: {},
  membersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  memberCard: {
    width: '47%',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
  },
  memberAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginBottom: 8,
  },
  memberAvatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
    textAlign: 'center',
  },
  roleBadge: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    backgroundColor: '#007AFF20',
    borderRadius: 10,
  },
  roleBadgeOwner: {
    backgroundColor: '#FFD70030',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#007AFF',
  },
});
