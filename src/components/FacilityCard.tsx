import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import Reanimated from 'react-native-reanimated';
const AnimatedImage = Reanimated.createAnimatedComponent(Image);
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Facility } from '../types';
import { formatDistance } from '../utils/formatDistance';
import { Colors, FontSize, FontWeight, T } from '../styles/typography';
import { openDirections } from '../utils/directions';
import { mediumHaptic } from '../utils/haptics';
import { FillBar } from './FillBar';

export interface FacilityWithExtras extends Facility {
  distance?: number;
  upcoming_runs_count?: number;
  next_run_time?: string;
  next_run_format?: string;
  next_run_player_count?: number;
  next_run_max_players?: number;
  is_open?: boolean;
}

export type FacilityCardVariant = 'compact' | 'full' | 'list';

export interface FacilityCardProps {
  facility: FacilityWithExtras | Facility;
  variant: FacilityCardVariant;
  onPress: () => void;
  onLongPress?: () => void;
  /** Show favorite heart to unfavorite (favorites screen) */
  showUnfavorite?: boolean;
  onUnfavorite?: () => void;
  /** Admin: render edit/delete buttons */
  renderActions?: () => React.ReactNode;
  /** Card appearance — dark uses a more opaque, inset background */
  appearance?: 'default' | 'dark';
  /** When provided, renders a fill-level bar for the next upcoming run */
  capacityBar?: { current: number; max: number };
}

function getTimingBadge(
  startTimeISO: string
): { label: 'Live now' | 'Starting soon'; variant: 'live' | 'soon' } | null {
  const start = new Date(startTimeISO).getTime();
  if (Number.isNaN(start)) return null;
  const now = Date.now();
  const minutesUntil = (start - now) / (1000 * 60);
  if (minutesUntil <= 15 && minutesUntil >= -90) return { label: 'Live now', variant: 'live' };
  if (minutesUntil > 15 && minutesUntil <= 60) return { label: 'Starting soon', variant: 'soon' };
  return null;
}

function formatNextRun(startTimeISO: string): string {
  const d = new Date(startTimeISO);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d >= startOfToday && d < startOfTomorrow) return `Today ${time}`;
  if (d >= startOfTomorrow && d < new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2)) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${time}`;
}

function formatSpotsLeft(playerCount?: number, maxPlayers?: number): string | null {
  if (typeof playerCount !== 'number' || typeof maxPlayers !== 'number' || maxPlayers <= 0) {
    return null;
  }
  const left = Math.max(0, maxPlayers - playerCount);
  if (left <= 0) return 'Full';
  if (left === 1) return '1 spot left';
  return `${left} spots left`;
}

function buildNextUpLine(f: FacilityWithExtras): string | null {
  if (!f.next_run_time) return null;
  const parts = [formatNextRun(f.next_run_time)];
  if (f.next_run_format) parts.push(f.next_run_format);
  const spots = formatSpotsLeft(f.next_run_player_count, f.next_run_max_players);
  if (spots) parts.push(spots);
  return parts.join(' · ');
}

export function FacilityCard({
  facility,
  variant,
  onPress,
  onLongPress,
  showUnfavorite,
  onUnfavorite,
  renderActions,
  appearance = 'default',
  capacityBar,
}: FacilityCardProps) {
  const isDark = appearance === 'dark';
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const f: FacilityWithExtras = facility as FacilityWithExtras;

  const handlePressIn = () => {
    if (variant === 'full') {
      Animated.spring(scaleAnim, { toValue: 0.96, useNativeDriver: true, tension: 300, friction: 10 }).start();
    }
    mediumHaptic();
  };

  const handlePressOut = () => {
    if (variant === 'full') {
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 10 }).start();
    }
  };

  const handleDirections = () => {
    openDirections({
      latitude: f.latitude,
      longitude: f.longitude,
      address: f.address,
      label: f.name,
    });
  };

  const timingBadge = f.next_run_time ? getTimingBadge(f.next_run_time) : null;
  const hasOperatingHours = f.operating_hours && Object.keys(f.operating_hours).length > 0;
  const imageUrl = f.image_urls?.[0] || f.image_url;
  const nextUpLine = buildNextUpLine(f);

  // ── Compact (admin list) ─────────────────────────────────────
  if (variant === 'compact') {
    return (
      <TouchableOpacity style={[styles.compactCard, isDark && styles.compactCardDark]} onPress={onPress} activeOpacity={0.85}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.compactImage} contentFit="cover" />
        ) : (
          <View style={styles.compactImagePlaceholder}>
            <Ionicons name="image-outline" size={24} color="rgba(255,255,255,0.28)" />
          </View>
        )}
        <View style={styles.compactInfo}>
          <Text style={styles.compactName} numberOfLines={1}>{f.name}</Text>
          <Text style={styles.compactSport}>{f.sport_type}</Text>
          {f.address ? <Text style={styles.compactAddress} numberOfLines={1}>{f.address}</Text> : null}
        </View>
        {renderActions ? <View style={styles.compactActions}>{renderActions()}</View> : null}
      </TouchableOpacity>
    );
  }

  // ── List (browse, map list, map selected) ─────────────────────
  if (variant === 'list') {
    return (
      <TouchableOpacity
        style={[styles.listCard, isDark && styles.listCardDark]}
        onPress={onPress}
        onLongPress={onLongPress || handleDirections}
        activeOpacity={0.85}
      >
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.listImage} contentFit="cover" transition={200} />
        ) : (
          <View style={styles.listImagePlaceholder}>
            <Ionicons name="image-outline" size={24} color="rgba(255,255,255,0.28)" />
          </View>
        )}
        <View style={styles.listInfo}>
          <View style={styles.listHeader}>
            <Text style={styles.listName} numberOfLines={1}>{f.name}</Text>
            {showUnfavorite && onUnfavorite ? (
              <TouchableOpacity onPress={onUnfavorite} style={styles.unfavoriteBtn} hitSlop={8}>
                <Ionicons name="heart" size={18} color="#FF3B30" />
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={styles.listSport}>{f.sport_type}</Text>
          {nextUpLine ? (
            <View style={styles.nextUpRow}>
              <Text style={styles.nextUpLabel}>Next up</Text>
              <Text style={styles.nextUpValue} numberOfLines={1}>{nextUpLine}</Text>
            </View>
          ) : (
            <View style={styles.listMeta}>
              {f.distance !== undefined && (
                <View style={styles.metaChip}>
                  <Ionicons name="navigate-outline" size={11} color={Colors.accentLink} />
                  <Text style={styles.metaChipTextTeal}>{formatDistance(f.distance)}</Text>
                </View>
              )}
              {f.upcoming_runs_count !== undefined && f.upcoming_runs_count > 0 && (
                <View style={styles.metaChip}>
                  <Ionicons name="flash-outline" size={11} color={Colors.accent} />
                  <Text style={styles.metaChipTextGreen}>
                    {f.upcoming_runs_count} run{f.upcoming_runs_count !== 1 ? 's' : ''}
                  </Text>
                </View>
              )}
              {f.average_rating != null && f.average_rating > 0 && (
                <View style={styles.metaChip}>
                  <Ionicons name="star" size={11} color="#FFD700" />
                  <Text style={styles.metaChipText}>{f.average_rating.toFixed(1)}</Text>
                </View>
              )}
              {hasOperatingHours && f.is_open !== undefined && (
                <View style={[styles.statusPill, f.is_open ? styles.statusPillOpen : styles.statusPillClosed]}>
                  <Text style={[styles.statusPillText, f.is_open ? styles.statusPillTextOpen : styles.statusPillTextClosed]}>
                    {f.is_open ? 'Open' : 'Closed'}
                  </Text>
                </View>
              )}
            </View>
          )}
          {nextUpLine && f.distance !== undefined ? (
            <Text style={styles.listDistanceHint}>{formatDistance(f.distance)}</Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.35)" />
      </TouchableOpacity>
    );
  }

  // ── Full (Discover) ───────────────────────────────────────────
  const upcomingRunsCount = f.upcoming_runs_count ?? 0;
  const hasUpcomingRuns = upcomingRunsCount > 0;

  const metaParts: string[] = [];
  if (f.distance !== undefined && !isNaN(f.distance)) metaParts.push(formatDistance(f.distance));
  if (!nextUpLine && hasUpcomingRuns) metaParts.push(`${upcomingRunsCount} upcoming`);
  if (f.average_rating != null && f.average_rating > 0) metaParts.push(`${f.average_rating.toFixed(1)}★`);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        style={[
          styles.fullCard,
          isDark && styles.fullCardDark,
          hasUpcomingRuns && styles.fullCardActive,
        ]}
        activeOpacity={0.92}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        onLongPress={onLongPress || handleDirections}
      >
        <View style={styles.fullImageContainer}>
          {imageUrl ? (
            <AnimatedImage
              sharedTransitionTag={`facility-img-${f.id}`}
              source={{ uri: imageUrl }}
              style={styles.fullImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
              placeholder={{ blurhash: 'LGF5]+Yk^6#M@-5c,1J5@[or[Q6.' }}
              recyclingKey={f.id}
              onError={() => {}}
            />
          ) : (
            <View style={styles.fullImagePlaceholder}>
              <Ionicons name="football-outline" size={36} color="rgba(52,199,89,0.35)" />
            </View>
          )}
          <LinearGradient
            colors={['transparent', 'rgba(8,20,12,0.55)', 'rgba(8,20,12,0.92)']}
            locations={[0.35, 0.7, 1]}
            style={styles.fullGradient}
          />

          {f.sport_type?.trim() ? (
            <View style={styles.sportBadge}>
              <Text style={styles.sportBadgeText}>{f.sport_type}</Text>
            </View>
          ) : null}

          {timingBadge ? (
            <View style={[styles.timingBadge, timingBadge.variant === 'live' ? styles.timingBadgeLive : styles.timingBadgeSoon]}>
              <View style={styles.timingDot} />
              <Text style={styles.timingBadgeText}>{timingBadge.label}</Text>
            </View>
          ) : hasOperatingHours && f.is_open !== undefined ? (
            <View style={[styles.imageStatusBadge, f.is_open ? styles.imageStatusOpen : styles.imageStatusClosed]}>
              <Text style={styles.imageStatusText}>{f.is_open ? 'Open' : 'Closed'}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.fullContent}>
          <View style={styles.fullTitleRow}>
            <Text style={styles.fullName} numberOfLines={1}>{f.name || 'Unnamed Facility'}</Text>
            <TouchableOpacity
              style={styles.directionsIconBtn}
              activeOpacity={0.8}
              onPress={handleDirections}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Get directions"
            >
              <Ionicons name="navigate" size={16} color={Colors.accentLink} />
            </TouchableOpacity>
          </View>

          {metaParts.length > 0 && (
            <Text style={styles.fullMetaLine} numberOfLines={1}>
              {metaParts.join('  ·  ')}
            </Text>
          )}

          {nextUpLine ? (
            <View style={styles.nextUpCard}>
              <Text style={styles.nextUpEyebrow}>Next up</Text>
              <Text style={styles.nextUpPrimary} numberOfLines={1}>{nextUpLine}</Text>
              {upcomingRunsCount > 1 ? (
                <Text style={styles.nextUpSecondary}>
                  +{upcomingRunsCount - 1} more run{upcomingRunsCount - 1 !== 1 ? 's' : ''} this week
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.fullFooter}>
              <View style={[styles.runsPill, styles.runsPillEmpty]}>
                <Ionicons name="calendar-outline" size={13} color="rgba(255,255,255,0.45)" />
                <Text style={[styles.runsPillText, styles.runsPillTextEmpty]}>Open to pull up</Text>
              </View>
              <View style={styles.viewCta}>
                <Text style={styles.viewCtaText}>View</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.accent} />
              </View>
            </View>
          )}

          {capacityBar && (
            <FillBar
              current={capacityBar.current}
              max={capacityBar.max}
              showLabel
              style={styles.capacityBar}
            />
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Compact
  compactCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceCard,
    borderRadius: 14,
    padding: 10,
    marginBottom: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  compactCardDark: {
    backgroundColor: Colors.bgCardDark,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  compactImage: { width: 56, height: 56, borderRadius: 10, marginRight: 12 },
  compactImagePlaceholder: {
    width: 56, height: 56, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  compactInfo: { flex: 1 },
  compactName: { ...T.bodyStrong, marginBottom: 2 },
  compactSport: { fontSize: FontSize.caption, color: Colors.accent, marginBottom: 2, textTransform: 'capitalize', fontWeight: FontWeight.semiBold },
  compactAddress: { fontSize: FontSize.micro, color: Colors.textTertiary },
  compactActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },

  // List
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceCard,
    borderRadius: 16,
    marginBottom: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  listCardDark: {
    backgroundColor: Colors.bgCardDark,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  listImage: { width: 60, height: 60, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)' },
  listImagePlaceholder: {
    width: 60, height: 60, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center', justifyContent: 'center',
  },
  listInfo: { flex: 1, marginLeft: 12, marginRight: 6 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  listName: { color: Colors.textPrimary, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold, flex: 1, marginRight: 8 },
  unfavoriteBtn: { padding: 2 },
  listSport: { color: Colors.accent, fontSize: FontSize.caption, fontWeight: FontWeight.semiBold, marginTop: 3, textTransform: 'capitalize' },
  listMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6 },
  listDistanceHint: {
    marginTop: 4,
    color: Colors.accentLink,
    fontSize: FontSize.micro,
    fontWeight: FontWeight.semiBold,
  },
  nextUpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  nextUpLabel: {
    color: Colors.accent,
    fontSize: FontSize.nano,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  nextUpValue: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
  },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaChipText: { color: Colors.textSecondary, fontSize: FontSize.micro, fontWeight: FontWeight.semiBold },
  metaChipTextTeal: { color: Colors.accentLink, fontSize: FontSize.micro, fontWeight: FontWeight.semiBold },
  metaChipTextGreen: { color: Colors.accent, fontSize: FontSize.micro, fontWeight: FontWeight.semiBold },
  statusPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 },
  statusPillOpen: { backgroundColor: 'rgba(52,199,89,0.16)' },
  statusPillClosed: { backgroundColor: 'rgba(142,142,147,0.18)' },
  statusPillText: { fontSize: FontSize.nano, fontWeight: FontWeight.bold },
  statusPillTextOpen: { color: Colors.accent },
  statusPillTextClosed: { color: '#8e8e93' },

  // Full
  fullCard: {
    backgroundColor: Colors.surfaceCard,
    borderRadius: 18,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  fullCardDark: {
    backgroundColor: Colors.bgCardDarkElevated,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  fullCardActive: {
    borderColor: 'rgba(52,199,89,0.28)',
  },
  fullImageContainer: { position: 'relative', height: 132 },
  fullImage: { width: '100%', height: '100%', backgroundColor: 'rgba(255,255,255,0.04)' },
  fullImagePlaceholder: {
    width: '100%', height: '100%',
    backgroundColor: 'rgba(27,122,66,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  fullGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 72 },
  sportBadge: {
    position: 'absolute', top: 10, left: 10,
    backgroundColor: 'rgba(8,20,12,0.72)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  sportBadgeText: {
    color: Colors.textPrimary, fontSize: FontSize.nano, fontWeight: FontWeight.bold,
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  timingBadge: {
    position: 'absolute', bottom: 10, left: 10,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  timingBadgeLive: { backgroundColor: 'rgba(255,59,48,0.92)' },
  timingBadgeSoon: { backgroundColor: 'rgba(255,149,0,0.92)' },
  timingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  timingBadgeText: { color: Colors.textPrimary, fontSize: FontSize.micro, fontWeight: FontWeight.bold },
  imageStatusBadge: {
    position: 'absolute', bottom: 10, left: 10,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999,
  },
  imageStatusOpen: { backgroundColor: 'rgba(52,199,89,0.9)' },
  imageStatusClosed: { backgroundColor: 'rgba(80,80,80,0.85)' },
  imageStatusText: { color: Colors.textPrimary, fontSize: FontSize.nano, fontWeight: FontWeight.bold },

  fullContent: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  fullTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fullName: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.extraBold,
    letterSpacing: 0.2,
  },
  directionsIconBtn: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(45,212,191,0.12)',
    borderWidth: 1, borderColor: 'rgba(45,212,191,0.28)',
  },
  fullMetaLine: {
    ...T.caption,
    color: Colors.textTertiary,
    marginTop: 6,
    marginBottom: 10,
  },
  nextUpCard: {
    marginTop: 2,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.22)',
  },
  nextUpEyebrow: {
    color: Colors.accent,
    fontSize: FontSize.nano,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  nextUpPrimary: {
    color: Colors.textPrimary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
  nextUpSecondary: {
    marginTop: 4,
    color: 'rgba(255,255,255,0.45)',
    fontSize: FontSize.micro,
    fontWeight: FontWeight.semiBold,
  },
  fullFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  runsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  runsPillActive: {
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderColor: 'rgba(52,199,89,0.28)',
  },
  runsPillEmpty: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.08)',
  },
  runsPillText: { fontSize: FontSize.caption, fontWeight: FontWeight.semiBold },
  runsPillTextActive: { color: Colors.accent },
  runsPillTextEmpty: { color: 'rgba(255,255,255,0.4)' },
  viewCta: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  viewCtaText: { fontSize: FontSize.caption, color: Colors.accent, fontWeight: FontWeight.bold },
  capacityBar: { marginTop: 12 },
});
