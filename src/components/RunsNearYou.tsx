import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../services/supabase';
import { Run, Facility } from '../types';
import { calculateDistance } from '../utils/distance';
import { formatDistance } from '../utils/formatDistance';
import { mediumHaptic, successHaptic } from '../utils/haptics';

interface RunWithFacility extends Run {
  facility: Facility;
  participant_count: number;
  distance?: number;
}

interface RunsNearYouProps {
  userId: string;
  userLocation?: { latitude: number; longitude: number };
}

export function RunsNearYou({ userId, userLocation }: RunsNearYouProps) {
  const router = useRouter();
  const [runs, setRuns] = useState<RunWithFacility[]>([]);
  const [loading, setLoading] = useState(true);
  const [joiningRunId, setJoiningRunId] = useState<string | null>(null);

  useEffect(() => {
    fetchNearbyRuns();
  }, [userId, userLocation]);

  const fetchNearbyRuns = async () => {
    try {
      const now = new Date().toISOString();
      const twoDaysFromNow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

      const { data, error } = await supabase
        .from('runs')
        .select(`
          *,
          facility:facilities(*),
          participants:run_participants(id, user_id)
        `)
        .eq('status', 'active')
        .gte('start_time', now)
        .lte('start_time', twoDaysFromNow)
        .order('start_time', { ascending: true })
        .limit(20);

      if (error) throw error;

      const runsWithData = (data || [])
        .filter((r: any) => r.facility)
        .map((r: any) => {
          const participantIds = (r.participants || []).map((p: any) => p.user_id);
          const distance = userLocation
            ? calculateDistance(
                userLocation.latitude,
                userLocation.longitude,
                r.facility.latitude,
                r.facility.longitude
              )
            : undefined;
          return {
            ...r,
            participant_count: r.participants?.length || 0,
            participants: r.participants,
            distance,
            _alreadyJoined: participantIds.includes(userId),
          };
        })
        .filter((r: any) => !r._alreadyJoined) // Hide runs user already joined
        .filter((r: any) => r.participant_count < r.max_players) // Hide full runs
        .sort((a: any, b: any) => {
          // Sort by distance if available, then by time
          if (a.distance !== undefined && b.distance !== undefined) {
            return a.distance - b.distance;
          }
          return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
        })
        .slice(0, 8);

      setRuns(runsWithData);
    } catch (error) {
      console.error('Error fetching nearby runs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickJoin = async (run: RunWithFacility) => {
    mediumHaptic();
    const priceCents = (run as any).price_cents ?? 500;
    if (priceCents > 0) {
      router.push({ pathname: '/run-details', params: { runId: run.id, showPayment: '1' } });
      return;
    }
    setJoiningRunId(run.id);
    try {
      const { error } = await supabase
        .from('run_participants')
        .insert({
          run_id: run.id,
          user_id: userId,
          checked_in: false,
        });

      if (error) {
        if (error.code === '23505') {
          Alert.alert('Already Joined', 'You have already joined this run.');
        } else {
          throw error;
        }
      } else {
        successHaptic();
        setRuns((prev) => prev.filter((r) => r.id !== run.id));
        Alert.alert('Joined!', `You joined the ${run.format} at ${run.facility.name}.`);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to join run.');
    } finally {
      setJoiningRunId(null);
    }
  };

  const formatRunTime = (startTime: string) => {
    const d = new Date(startTime);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (d >= startOfToday && d < startOfTomorrow) return `Today ${time}`;
    if (d >= startOfTomorrow && d < new Date(startOfTomorrow.getTime() + 86400000)) return `Tomorrow ${time}`;
    return d.toLocaleDateString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  };

  if (loading || runs.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <Ionicons name="flash" size={18} color="#FF9500" />
        <Text style={styles.sectionTitle}>Runs Near You</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {runs.map((run) => (
          <TouchableOpacity
            key={run.id}
            style={styles.runCard}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/run-details', params: { runId: run.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${run.facility.sport_type} ${run.format} at ${run.facility.name}, ${run.participant_count} of ${run.max_players} players`}
            accessibilityHint="Tap for details"
          >
            <View style={styles.runCardTop}>
              <View style={styles.sportBadge}>
                <Text style={styles.sportBadgeText}>
                  {run.facility.sport_type}
                </Text>
              </View>
              {((run as any).price_cents ?? 500) > 0 && (
                <View style={styles.feeBadge}>
                  <Ionicons name="card" size={12} color="#fff" />
                  <Text style={styles.feeBadgeText}>${(((run as any).price_cents ?? 500) / 100).toFixed(0)}</Text>
                </View>
              )}
              <Text style={styles.runFormat}>{run.format}</Text>
            </View>
            <Text style={styles.facilityName} numberOfLines={1}>
              {run.facility.name}
            </Text>
            <View style={styles.runMeta}>
              <View style={styles.metaItem}>
                <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.6)" />
                <Text style={styles.metaText}>{formatRunTime(run.start_time)}</Text>
              </View>
              <View style={styles.metaItem}>
                <Ionicons name="people-outline" size={12} color="rgba(255,255,255,0.6)" />
                <Text style={styles.metaText}>
                  {run.participant_count}/{run.max_players}
                </Text>
              </View>
              {run.distance !== undefined && (
                <View style={styles.metaItem}>
                  <Ionicons name="location-outline" size={12} color="#5ac8fa" />
                  <Text style={[styles.metaText, { color: '#5ac8fa' }]}>
                    {formatDistance(run.distance)}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              style={styles.joinButton}
              onPress={() => handleQuickJoin(run)}
              disabled={joiningRunId === run.id}
              accessibilityRole="button"
              accessibilityLabel={`Quick join ${run.facility.sport_type} game`}
              accessibilityState={{ disabled: joiningRunId === run.id }}
            >
              {joiningRunId === run.id ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="add" size={16} color="#fff" />
                  <Text style={styles.joinButtonText}>
                    {((run as any).price_cents ?? 500) > 0 ? `Pay $${(((run as any).price_cents ?? 500) / 100).toFixed(0)}` : 'Quick Join'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  runCard: {
    width: 220,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  runCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sportBadge: {
    backgroundColor: 'rgba(52,199,89,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  sportBadgeText: {
    color: '#34C759',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  feeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#34C759',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  feeBadgeText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  runFormat: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    fontWeight: '600',
  },
  facilityName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
  },
  runMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    fontWeight: '500',
  },
  joinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#34C759',
    borderRadius: 10,
    paddingVertical: 10,
  },
  joinButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});
