import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { mediumHaptic } from '../src/utils/haptics';
import {
  getRunParticipants,
  generateBalancedTeams,
  shuffleAndBalance,
  Team,
  TeamPlayer,
} from '../src/services/teamBalancer';

const TEAM_COLORS = ['#34C759', '#34C759', '#FF9500', '#AF52DE', '#FF3B30', '#5ac8fa'];

export default function TeamBalancerScreen() {
  const router = useRouter();
  const { runId } = useLocalSearchParams<{ runId: string }>();
  const [players, setPlayers] = useState<TeamPlayer[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamCount, setTeamCount] = useState(2);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (runId) fetchPlayers();
  }, [runId]);

  const fetchPlayers = async () => {
    try {
      const p = await getRunParticipants(runId!);
      setPlayers(p);
      if (p.length >= 2) {
        setTeams(generateBalancedTeams(p, teamCount));
      }
    } catch (err) {
      console.error('Error fetching participants:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = () => {
    mediumHaptic();
    if (players.length >= 2) {
      setTeams(shuffleAndBalance(players, teamCount));
    }
  };

  const handleTeamCountChange = (count: number) => {
    mediumHaptic();
    setTeamCount(count);
    if (players.length >= count) {
      setTeams(generateBalancedTeams(players, count));
    }
  };

  const getSkillBadge = (level?: string) => {
    switch (level) {
      case 'pro': return { label: 'Pro', color: '#FFD700' };
      case 'advanced': return { label: 'Adv', color: '#FF9500' };
      case 'intermediate': return { label: 'Int', color: '#34C759' };
      case 'beginner': return { label: 'Beg', color: '#5ac8fa' };
      default: return { label: '?', color: 'rgba(255,255,255,0.3)' };
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Team Balancer"
        actions={[{ icon: 'shuffle', onPress: handleRegenerate, color: '#34C759' }]}
      />

      {players.length < 2 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="people-outline" size={48} color="rgba(255,255,255,0.3)" />
          <Text style={styles.emptyTitle}>Not enough players</Text>
          <Text style={styles.emptySubtitle}>
            At least 2 participants are needed to generate teams.
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {/* Team Count Selector */}
          <View style={styles.teamCountSection}>
            <Text style={styles.sectionLabel}>Number of Teams</Text>
            <View style={styles.teamCountRow}>
              {[2, 3, 4].map((count) => (
                <TouchableOpacity
                  key={count}
                  style={[styles.teamCountChip, teamCount === count && styles.teamCountChipActive]}
                  onPress={() => handleTeamCountChange(count)}
                >
                  <Text style={[styles.teamCountText, teamCount === count && styles.teamCountTextActive]}>
                    {count} Teams
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Teams */}
          {teams.map((team, idx) => (
            <View key={idx} style={styles.teamCard}>
              <View style={styles.teamHeader}>
                <View style={[styles.teamColorDot, { backgroundColor: TEAM_COLORS[idx % TEAM_COLORS.length] }]} />
                <Text style={styles.teamName}>{team.name}</Text>
                <View style={styles.teamMeta}>
                  <Text style={styles.teamMetaText}>{team.players.length} players</Text>
                  <Text style={styles.teamSkillText}>Avg: {team.averageSkill}</Text>
                </View>
              </View>
              {team.players.map((player) => {
                const badge = getSkillBadge(player.skill_level);
                return (
                  <View key={player.id} style={styles.playerRow}>
                    {player.avatar_url ? (
                      <Image source={{ uri: player.avatar_url }} style={styles.playerAvatar} contentFit="cover" />
                    ) : (
                      <View style={styles.playerAvatarPlaceholder}>
                        <Ionicons name="person" size={16} color="rgba(255,255,255,0.4)" />
                      </View>
                    )}
                    <Text style={styles.playerName} numberOfLines={1}>{player.name}</Text>
                    <View style={[styles.skillBadge, { backgroundColor: badge.color + '25' }]}>
                      <Text style={[styles.skillBadgeText, { color: badge.color }]}>{badge.label}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}

          {/* Balance Indicator */}
          {teams.length >= 2 && (
            <View style={styles.balanceCard}>
              <Ionicons name="analytics-outline" size={20} color="#5ac8fa" />
              <Text style={styles.balanceText}>
                Skill difference: {Math.abs(teams[0].averageSkill - teams[teams.length - 1].averageSkill).toFixed(1)}
              </Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1a10' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a10' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 40 },
  emptyTitle: { color: 'rgba(255,255,255,0.7)', fontSize: 18, fontWeight: '700' },
  emptySubtitle: { color: 'rgba(255,255,255,0.4)', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  content: { flex: 1 },
  contentContainer: { padding: 16, paddingBottom: 40 },
  teamCountSection: { marginBottom: 20 },
  sectionLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  teamCountRow: { flexDirection: 'row', gap: 10 },
  teamCountChip: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  teamCountChipActive: { backgroundColor: '#34C759', borderColor: '#34C759' },
  teamCountText: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600' },
  teamCountTextActive: { color: '#fff' },
  teamCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 16,
    marginBottom: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  teamHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  teamColorDot: { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
  teamName: { color: '#fff', fontSize: 17, fontWeight: '700', flex: 1 },
  teamMeta: { alignItems: 'flex-end' },
  teamMetaText: { color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: '600' },
  teamSkillText: { color: '#5ac8fa', fontSize: 12, fontWeight: '600', marginTop: 2 },
  playerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 },
  playerAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)' },
  playerAvatarPlaceholder: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  playerName: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  skillBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  skillBadgeText: { fontSize: 11, fontWeight: '700' },
  balanceCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14,
    backgroundColor: 'rgba(90,200,250,0.1)', borderRadius: 12, marginTop: 6,
    borderWidth: 1, borderColor: 'rgba(90,200,250,0.2)',
  },
  balanceText: { color: '#5ac8fa', fontSize: 14, fontWeight: '600' },
});
