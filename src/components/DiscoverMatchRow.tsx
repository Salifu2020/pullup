import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Facility, Run } from '../types';
import { formatDistance } from '../utils/formatDistance';
import { AnimatedPressable } from './AnimatedPressable';
import { Colors, FontSize, FontWeight, Fonts } from '../styles/typography';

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
  statusHint: string | null;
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

  const dayLabel = sameDay
    ? 'Today'
    : isTomorrow
      ? 'Tomorrow'
      : start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const timeLabel = start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  const statusHint = isLive ? 'Live' : isSoon ? `In ${diffMin}m` : null;

  return { timeLabel, dayLabel, isLive, isSoon, statusHint };
}

export function DiscoverMatchRow({ match, onPress, onLongPress }: DiscoverMatchRowProps) {
  const { timeLabel, dayLabel, isLive, isSoon, statusHint } = useMemo(
    () => getTiming(match.start_time),
    [match.start_time]
  );

  const spotsLeft = Math.max(0, match.max_players - (match.participant_count || 0));
  const spotsLabel = spotsLeft > 0 ? `${spotsLeft} left` : 'Full';
  const distanceLabel =
    match.distance !== undefined ? formatDistance(match.distance) : null;

  return (
    <AnimatedPressable
      haptic
      scaleValue={0.985}
      style={[styles.row, isLive && styles.rowLive, isSoon && !isLive && styles.rowSoon]}
      activeOpacity={1}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${match.facility?.name || 'Match'} ${dayLabel} ${timeLabel}`}
    >
      <View style={styles.timeBlock}>
        <Text style={styles.dayLabel}>{dayLabel}</Text>
        <Text style={styles.timeLabel}>{timeLabel}</Text>
        {statusHint ? (
          <View style={[styles.statusPill, isLive ? styles.statusLive : styles.statusSoon]}>
            {isLive ? <View style={styles.liveDot} /> : null}
            <Text style={[styles.statusText, isLive ? styles.statusTextLive : styles.statusTextSoon]}>
              {statusHint}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.divider} />

      <View style={styles.body}>
        <Text style={styles.courtName} numberOfLines={1}>
          {match.facility?.name || 'Court'}
        </Text>
        <View style={styles.metaRow}>
          {match.format ? (
            <Text style={styles.metaChip} numberOfLines={1}>
              {match.format}
            </Text>
          ) : null}
          <Text
            style={[styles.metaChip, spotsLeft <= 0 ? styles.metaFull : styles.metaSpots]}
            numberOfLines={1}
          >
            {spotsLabel}
          </Text>
          {distanceLabel ? (
            <Text style={styles.metaDistance} numberOfLines={1}>
              {distanceLabel}
            </Text>
          ) : null}
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderRadius: 18,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  rowSoon: {
    borderColor: 'rgba(245,158,11,0.28)',
    backgroundColor: 'rgba(245,158,11,0.07)',
  },
  rowLive: {
    borderColor: 'rgba(255,59,48,0.32)',
    backgroundColor: 'rgba(255,59,48,0.08)',
  },
  timeBlock: {
    width: 78,
    alignItems: 'flex-start',
  },
  dayLabel: {
    fontFamily: Fonts.bold,
    color: 'rgba(255,255,255,0.42)',
    fontSize: 10,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  timeLabel: {
    fontFamily: Fonts.extraBold,
    color: '#fff',
    fontSize: 17,
    letterSpacing: -0.3,
    lineHeight: 22,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusSoon: {
    backgroundColor: 'rgba(245,158,11,0.18)',
  },
  statusLive: {
    backgroundColor: 'rgba(255,59,48,0.2)',
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#FF3B30',
  },
  statusText: {
    fontFamily: Fonts.bold,
    fontSize: 10,
    letterSpacing: 0.2,
  },
  statusTextSoon: {
    color: '#F5A524',
  },
  statusTextLive: {
    color: '#FF6B63',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginVertical: 2,
  },
  body: {
    flex: 1,
    minWidth: 0,
    paddingRight: 2,
  },
  courtName: {
    fontFamily: Fonts.semiBold,
    color: '#fff',
    fontSize: FontSize.body,
    letterSpacing: -0.2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  metaChip: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.72)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metaSpots: {
    color: Colors.accent,
    backgroundColor: 'rgba(52,199,89,0.14)',
  },
  metaFull: {
    color: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  metaDistance: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
    marginLeft: 2,
  },
});
