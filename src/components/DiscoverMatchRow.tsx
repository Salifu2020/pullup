import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Facility, Run } from '../types';
import { formatDistance } from '../utils/formatDistance';
import { AnimatedPressable } from './AnimatedPressable';
import { Colors, FontSize, FontWeight, T } from '../styles/typography';

export interface DiscoverMatch extends Run {
  facility: Facility;
  participant_count: number;
  distance?: number;
}

interface DiscoverMatchRowProps {
  match: DiscoverMatch;
  onPress: () => void;
  onLongPress?: () => void;
}

function getTiming(startTime: string): {
  timeLabel: string;
  dayLabel: string;
  isLive: boolean;
  isSoon: boolean;
} {
  const start = new Date(startTime);
  const now = new Date();
  const diffMin = Math.round((start.getTime() - now.getTime()) / 60000);
  const isLive = diffMin <= 15 && diffMin >= -90;
  const isSoon = diffMin > 0 && diffMin <= 60;

  const sameDay =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    start.getFullYear() === tomorrow.getFullYear() &&
    start.getMonth() === tomorrow.getMonth() &&
    start.getDate() === tomorrow.getDate();

  const dayLabel = isLive
    ? 'Now'
    : isSoon
      ? `In ${diffMin}m`
      : sameDay
        ? 'Today'
        : isTomorrow
          ? 'Tomorrow'
          : start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const timeLabel = isLive
    ? 'Happening now'
    : start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return { timeLabel, dayLabel, isLive, isSoon };
}

export function DiscoverMatchRow({ match, onPress, onLongPress }: DiscoverMatchRowProps) {
  const { timeLabel, dayLabel, isLive, isSoon } = useMemo(
    () => getTiming(match.start_time),
    [match.start_time]
  );

  const spotsLeft = Math.max(0, match.max_players - (match.participant_count || 0));
  const spotsLabel = spotsLeft > 0 ? `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'}` : 'Full';
  const meta = [match.format, spotsLabel].filter(Boolean).join(' · ');

  return (
    <AnimatedPressable
      haptic
      scaleValue={0.98}
      style={[
        styles.row,
        isLive && styles.rowLive,
        isSoon && !isLive && styles.rowSoon,
      ]}
      activeOpacity={1}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${match.facility?.name || 'Match'} ${timeLabel}`}
    >
      <View style={styles.timeCol}>
        <Text style={[styles.dayLabel, (isLive || isSoon) && styles.dayLabelAccent]}>{dayLabel}</Text>
        <Text style={styles.timeLabel}>{timeLabel}</Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.courtName} numberOfLines={1}>
          {match.facility?.name || 'Court'}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
        {match.distance !== undefined ? (
          <Text style={styles.distance}>{formatDistance(match.distance)} away</Text>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.28)" />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderLeftWidth: 3,
    borderLeftColor: 'rgba(52,199,89,0.45)',
  },
  rowSoon: {
    borderLeftColor: Colors.accentWarm,
    backgroundColor: 'rgba(255,149,0,0.06)',
  },
  rowLive: {
    borderLeftColor: Colors.error,
    backgroundColor: 'rgba(255,59,48,0.08)',
  },
  timeCol: {
    width: 72,
  },
  dayLabel: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  dayLabelAccent: {
    color: Colors.accent,
  },
  timeLabel: {
    ...T.cardTitle,
    fontSize: FontSize.body,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  courtName: {
    color: '#fff',
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
  },
  meta: {
    ...T.bodySmall,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  distance: {
    ...T.caption,
    color: 'rgba(255,255,255,0.4)',
    marginTop: 2,
  },
});
