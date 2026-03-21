import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Run, RunTagSuggestion } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../services/supabase';
import { shareRun } from '../utils/shareRun';
import { getTagsByNames, DEFAULT_TAG_SUGGESTIONS } from '../services/runTags';
import { FillProbabilityBadge } from './FillProbabilityBadge';
import { Colors, T, Spacing } from '../styles/typography';
import { FillBar } from './FillBar';

interface RunCardProps {
  run: Run;
  onJoin?: () => void;
}

export default function RunCard({ run, onJoin }: RunCardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [playerCount, setPlayerCount] = useState(run.participants?.length || 0);
  const [isJoined, setIsJoined] = useState(
    run.participants?.some((p) => p.user_id === user?.id) || false
  );
  const [tagDetails, setTagDetails] = useState<RunTagSuggestion[]>([]);

  useEffect(() => {
    if (!run.tags || run.tags.length === 0) {
      setTagDetails([]);
      return;
    }
    
    getTagsByNames(run.tags)
      .then(tags => {
        if (tags.length > 0) {
          setTagDetails(tags);
        } else {
          const fallback = DEFAULT_TAG_SUGGESTIONS.filter(t => 
            run.tags?.includes(t.tag_name)
          );
          setTagDetails(fallback);
        }
      })
      .catch(() => {
        const fallback = DEFAULT_TAG_SUGGESTIONS.filter(t => 
          run.tags?.includes(t.tag_name)
        );
        setTagDetails(fallback);
      });
  }, [run.tags]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === tomorrow.toDateString()) {
      return 'Tomorrow';
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
    }
  };

  const handleJoin = async () => {
    if (!user || isJoined || loading) return;

    const priceCents = run.price_cents ?? 500;
    const isCreator = run.created_by === user.id;
    if (priceCents > 0 && !isCreator) {
      router.push({ pathname: '/run-details', params: { runId: run.id, showPayment: '1' } });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.from('run_participants').insert({
        run_id: run.id,
        user_id: user.id,
        checked_in: false,
      });

      if (error) throw error;

      setIsJoined(true);
      setPlayerCount((prev) => prev + 1);
      onJoin?.();
    } catch (error: any) {
      console.error('Error joining run:', error);
    } finally {
      setLoading(false);
    }
  };

  const isFull = playerCount >= run.max_players;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.facilityName}>
          {run.facility?.name || 'Unknown Facility'}
        </Text>
        <TouchableOpacity
          style={styles.shareButton}
          onPress={async () => {
            try {
              await shareRun({
                run,
                facilityName: run.facility?.name || 'Unknown Facility',
                address: run.facility?.address || undefined,
              });
            } catch (error: any) {
              console.error('Error sharing run:', error);
            }
          }}
        >
          <Ionicons name="share-outline" size={16} color="#34C759" />
        </TouchableOpacity>
      </View>
      <Text style={styles.time}>
        {`${formatDate(run.start_time)} at ${formatTime(run.start_time)}`}
      </Text>
      <Text style={styles.format}>{run.format}</Text>
      <FillProbabilityBadge runId={run.id} variant="compact" />
      {(run.price_cents ?? 500) > 0 && (
        <View style={styles.feeRow}>
          <Ionicons name="card" size={18} color="#34C759" />
          <Text style={styles.feeLabel}>Entry fee</Text>
          <Text style={styles.feeAmount}>${((run.price_cents ?? 500) / 100).toFixed(0)}</Text>
        </View>
      )}
      
      {/* Tags */}
      {tagDetails.length > 0 && (
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={styles.tagsScrollView}
          contentContainerStyle={styles.tagsContainer}
        >
          {tagDetails.slice(0, 3).map((tag) => (
            <View
              key={tag.tag_name}
              style={[styles.tagBadge, { backgroundColor: tag.color + '20', borderColor: tag.color }]}
            >
              {tag.icon && (
                <Ionicons name={tag.icon as any} size={10} color={tag.color} />
              )}
              <Text style={[styles.tagBadgeText, { color: tag.color }]}>{tag.display_name}</Text>
            </View>
          ))}
          {tagDetails.length > 3 && (
            <Text style={styles.moreTagsText}>+{tagDetails.length - 3}</Text>
          )}
        </ScrollView>
      )}

      <FillBar
        current={playerCount}
        max={run.max_players}
        showLabel
        style={styles.fillBarContainer}
      />
      {user && !isJoined && !isFull && (
        <TouchableOpacity
          style={styles.button}
          onPress={handleJoin}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Joining...' : (run.price_cents ?? 500) > 0 && run.created_by !== user?.id
              ? `Pay $${((run.price_cents ?? 500) / 100).toFixed(0)} & Join`
              : "I'm In"}
          </Text>
        </TouchableOpacity>
      )}
      {isJoined && <Text style={styles.joined}>You're in!</Text>}
      {isFull && !isJoined && (
        <Text style={styles.full}>This run is full</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.card,
    backgroundColor: Colors.bgCard,
    borderRadius: Spacing.cardRadius,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  facilityName: {
    ...T.cardTitle,
    flex: 1,
    marginRight: 8,
  },
  shareButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.accentSubtle,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: {
    ...T.bodySmall,
    marginBottom: 2,
  },
  format: {
    ...T.caption,
    marginBottom: 6,
  },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.accentSubtle,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  feeLabel: {
    ...T.bodySmall,
    color: Colors.textSecondary,
  },
  feeAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.accent,
    marginLeft: 'auto',
  },
  tagsScrollView: {
    marginBottom: 6,
    maxHeight: 24,
  },
  tagsContainer: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  tagBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  moreTagsText: {
    ...T.micro,
    color: Colors.textMuted,
    marginLeft: 2,
  },
  fillBarContainer: {
    marginTop: 4,
    marginBottom: 10,
  },
  button: {
    backgroundColor: Colors.accent,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  buttonText: {
    ...T.button,
  },
  joined: {
    ...T.bodySmall,
    color: Colors.accent,
    textAlign: 'center',
  },
  full: {
    ...T.bodySmall,
    color: Colors.error,
    textAlign: 'center',
  },
});
