import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useAuth } from '../src/contexts/AuthContext';
import { supabase } from '../src/services/supabase';
import { Run, Facility, RunParticipant, User } from '../src/types';
import { submitPlayerRating } from '../src/services/playerRatings';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';

interface ParticipantWithUser extends RunParticipant {
  user: User;
  rated?: boolean;
}

export default function RunRecapScreen() {
  const { user, isAdmin } = useAuth();
  const router = useRouter();
  const { runId } = useLocalSearchParams<{ runId: string }>();

  const [run, setRun] = useState<Run & { facility?: Facility } | null>(null);
  const [participants, setParticipants] = useState<ParticipantWithUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [ratingUserId, setRatingUserId] = useState<string | null>(null);
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [ratedUserIds, setRatedUserIds] = useState<Set<string>>(new Set());
  const [submittingRating, setSubmittingRating] = useState(false);

  useEffect(() => {
    if (runId) fetchRunData();
  }, [runId]);

  const fetchRunData = async () => {
    try {
      const { data: runData, error: runError } = await supabase
        .from('runs')
        .select(`
          *,
          facility:facilities(*)
        `)
        .eq('id', runId)
        .single();

      if (runError) throw runError;
      setRun(runData as Run & { facility?: Facility });

      const { data: participantsData, error: participantsError } = await supabase
        .from('run_participants')
        .select(`
          *,
          user:users(id, name, email, avatar_url, skill_level)
        `)
        .eq('run_id', runId)
        .order('joined_at', { ascending: true });

      if (participantsError) throw participantsError;
      setParticipants((participantsData || []) as ParticipantWithUser[]);

      // Check which users the current user has already rated
      if (user) {
        const { data: existingRatings } = await supabase
          .from('player_ratings')
          .select('rated_user_id')
          .eq('rater_id', user.id)
          .eq('run_id', runId);

        if (existingRatings) {
          setRatedUserIds(new Set(existingRatings.map((r: any) => r.rated_user_id)));
        }
      }
    } catch (error: any) {
      console.error('Error fetching run recap:', error);
      Alert.alert('Error', 'Failed to load run details.');
    } finally {
      setLoading(false);
    }
  };

  const handleRate = async (targetUserId: string) => {
    if (!user || !runId || selectedRating === 0) return;

    setSubmittingRating(true);
    try {
      await submitPlayerRating(user.id, {
        ratedUserId: targetUserId,
        runId,
        overallRating: selectedRating,
      });
      successHaptic();
      setRatedUserIds((prev) => new Set([...prev, targetUserId]));
      setRatingUserId(null);
      setSelectedRating(0);
    } catch (error: any) {
      Alert.alert('Error', 'Failed to submit rating.');
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleQuickRematch = () => {
    if (run?.id && run?.facility) {
      router.push({
        pathname: '/create-run',
        params: { rematchRunId: run.id },
      });
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  if (!run) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorText}>Run not found.</Text>
      </View>
    );
  }

  const checkedInCount = participants.filter((p) => p.checked_in).length;
  const totalCount = participants.length;

  return (
    <View style={styles.container}>
      <ScreenHeader title="Game Recap" />

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryIconCircle}>
            <Ionicons name="checkmark-circle" size={48} color="#34C759" />
          </View>
          <Text style={styles.summaryTitle}>Game Complete!</Text>
          <Text style={styles.summarySubtitle}>
            {run.format} at {run.facility?.name || 'Unknown Facility'}
          </Text>
          <Text style={styles.summaryDate}>
            {new Date(run.start_time).toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </Text>
          <View style={styles.summaryStats}>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>{totalCount}</Text>
              <Text style={styles.summaryStatLabel}>Players</Text>
            </View>
            <View style={styles.summaryStatDivider} />
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>{checkedInCount}</Text>
              <Text style={styles.summaryStatLabel}>Checked In</Text>
            </View>
            <View style={styles.summaryStatDivider} />
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatValue}>
                {totalCount > 0 ? Math.round((checkedInCount / totalCount) * 100) : 0}%
              </Text>
              <Text style={styles.summaryStatLabel}>Attendance</Text>
            </View>
          </View>
        </View>

        {/* Participants */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Players</Text>
          {participants.map((p) => {
            const isCurrentUser = p.user_id === user?.id;
            const alreadyRated = ratedUserIds.has(p.user_id);
            const isRating = ratingUserId === p.user_id;

            return (
              <View key={p.id} style={styles.participantCard}>
                <View style={styles.participantRow}>
                  {p.user?.avatar_url ? (
                    <Image
                      source={{ uri: p.user.avatar_url }}
                      style={styles.participantAvatar}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={styles.participantAvatarPlaceholder}>
                      <Ionicons name="person" size={18} color="rgba(255,255,255,0.5)" />
                    </View>
                  )}
                  <View style={styles.participantInfo}>
                    <Text style={styles.participantName}>
                      {p.user?.name || p.user?.email || 'Unknown'}
                      {isCurrentUser ? ' (You)' : ''}
                    </Text>
                    {p.checked_in ? (
                      <View style={styles.checkedInBadge}>
                        <Ionicons name="checkmark-circle" size={12} color="#34C759" />
                        <Text style={styles.checkedInText}>Checked in</Text>
                      </View>
                    ) : (
                      <Text style={styles.notCheckedInText}>Not checked in</Text>
                    )}
                  </View>
                  {!isCurrentUser && !alreadyRated && (
                    <TouchableOpacity
                      style={styles.rateButton}
                      onPress={() => {
                        mediumHaptic();
                        setRatingUserId(isRating ? null : p.user_id);
                        setSelectedRating(0);
                      }}
                    >
                      <Ionicons name="star-outline" size={16} color="#FFD700" />
                      <Text style={styles.rateButtonText}>Rate</Text>
                    </TouchableOpacity>
                  )}
                  {alreadyRated && (
                    <View style={styles.ratedBadge}>
                      <Ionicons name="star" size={14} color="#FFD700" />
                      <Text style={styles.ratedText}>Rated</Text>
                    </View>
                  )}
                </View>

                {/* Inline rating UI */}
                {isRating && (
                  <View style={styles.ratingPanel}>
                    <Text style={styles.ratingPrompt}>How was {p.user?.name || 'this player'}?</Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity
                          key={star}
                          onPress={() => {
                            mediumHaptic();
                            setSelectedRating(star);
                          }}
                        >
                          <Ionicons
                            name={star <= selectedRating ? 'star' : 'star-outline'}
                            size={32}
                            color="#FFD700"
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                    {selectedRating > 0 && (
                      <TouchableOpacity
                        style={styles.submitRatingButton}
                        onPress={() => handleRate(p.user_id)}
                        disabled={submittingRating}
                      >
                        {submittingRating ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <Text style={styles.submitRatingText}>Submit Rating</Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Actions */}
        <View style={styles.actionsSection}>
          {isAdmin ? (
            <TouchableOpacity style={styles.playAgainButton} onPress={handleQuickRematch}>
              <Ionicons name="refresh" size={20} color="#fff" />
              <Text style={styles.playAgainText}>Post this game again next week</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.doneButton}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={styles.doneButtonText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a1a10',
  },
  errorText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 16,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  summaryCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 20,
  },
  summaryIconCircle: {
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#fff',
    marginBottom: 8,
  },
  summarySubtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
    marginBottom: 4,
  },
  summaryDate: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 20,
  },
  summaryStats: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'space-around',
  },
  summaryStat: {
    alignItems: 'center',
  },
  summaryStatValue: {
    fontSize: 28,
    fontWeight: '800',
    color: '#5ac8fa',
  },
  summaryStatLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 4,
    fontWeight: '600',
  },
  summaryStatDivider: {
    width: 1,
    height: 40,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 12,
  },
  participantCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  participantAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  participantAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  participantInfo: {
    flex: 1,
  },
  participantName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  checkedInBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  checkedInText: {
    color: '#34C759',
    fontSize: 12,
    fontWeight: '600',
  },
  notCheckedInText: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 12,
  },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,215,0,0.15)',
  },
  rateButtonText: {
    color: '#FFD700',
    fontSize: 13,
    fontWeight: '700',
  },
  ratedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,215,0,0.1)',
  },
  ratedText: {
    color: 'rgba(255,215,0,0.6)',
    fontSize: 13,
    fontWeight: '600',
  },
  ratingPanel: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    gap: 12,
  },
  ratingPrompt: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  submitRatingButton: {
    backgroundColor: '#34C759',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  submitRatingText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  actionsSection: {
    gap: 12,
    marginTop: 8,
  },
  playAgainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#34C759',
    borderRadius: 14,
    paddingVertical: 16,
  },
  playAgainText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  doneButton: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  doneButtonText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    fontWeight: '600',
  },
});
