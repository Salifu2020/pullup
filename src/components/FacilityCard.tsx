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
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { Facility } from '../types';
import { formatDistance } from '../utils/formatDistance';
import { Colors, FontSize, FontWeight } from '../styles/typography';
import { openDirections } from '../utils/directions';
import { mediumHaptic } from '../utils/haptics';
import { FillBar } from './FillBar';

export interface FacilityWithExtras extends Facility {
  distance?: number;
  upcoming_runs_count?: number;
  next_run_time?: string;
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
  // Safe: FacilityWithExtras extends Facility; callers pass facilities with optional extras
  const f: FacilityWithExtras = facility as FacilityWithExtras;

  const handlePressIn = () => {
    if (variant === 'full') {
      Animated.spring(scaleAnim, { toValue: 0.95, useNativeDriver: true, tension: 400, friction: 12 }).start();
    }
    mediumHaptic();
  };

  const handlePressOut = () => {
    if (variant === 'full') {
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 400, friction: 12 }).start();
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

  // ── Compact (admin list) ─────────────────────────────────────
  if (variant === 'compact') {
    return (
      <TouchableOpacity style={[styles.compactCard, isDark && styles.compactCardDark]} onPress={onPress} activeOpacity={0.85}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.compactImage} contentFit="cover" />
        ) : (
          <View style={styles.compactImagePlaceholder}>
            <Ionicons name="image-outline" size={28} color="rgba(255,255,255,0.3)" />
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
            <Ionicons name="image-outline" size={28} color="rgba(255,255,255,0.3)" />
          </View>
        )}
        <View style={styles.listInfo}>
          <View style={styles.listHeader}>
            <Text style={styles.listName} numberOfLines={1}>{f.name}</Text>
            {showUnfavorite && onUnfavorite ? (
              <TouchableOpacity onPress={onUnfavorite} style={styles.unfavoriteBtn} hitSlop={8}>
                <Ionicons name="heart" size={20} color="#FF3B30" />
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={styles.listSport}>{f.sport_type}</Text>
          {f.address ? <Text style={styles.listAddress} numberOfLines={1}>{f.address}</Text> : null}
          <View style={styles.listMeta}>
            {f.distance !== undefined && (
              <View style={styles.metaItem}>
                <Ionicons name="location-outline" size={12} color="#5ac8fa" />
                <Text style={styles.metaText}>{formatDistance(f.distance)}</Text>
              </View>
            )}
            {f.upcoming_runs_count !== undefined && f.upcoming_runs_count > 0 && (
              <View style={styles.metaItem}>
                <Ionicons name="flash-outline" size={12} color="#34C759" />
                <Text style={styles.metaTextGreen}>
                  {f.upcoming_runs_count} run{f.upcoming_runs_count !== 1 ? 's' : ''}
                </Text>
              </View>
            )}
            {f.average_rating != null && f.average_rating > 0 && (
              <View style={styles.metaItem}>
                <Ionicons name="star" size={12} color="#FFD700" />
                <Text style={styles.metaText}>{f.average_rating.toFixed(1)}</Text>
              </View>
            )}
            {hasOperatingHours && f.is_open !== undefined && (
              <View style={[styles.openBadge, f.is_open ? styles.openBadgeOpen : styles.openBadgeClosed]}>
                <Text style={[styles.openBadgeText, f.is_open ? styles.openBadgeTextOpen : styles.openBadgeTextClosed]}>
                  {f.is_open ? 'Open' : 'Closed'}
                </Text>
              </View>
            )}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
      </TouchableOpacity>
    );
  }

  // ── Full (home) ───────────────────────────────────────────────
  const upcomingRunsCount = f.upcoming_runs_count ?? 0;
  const hasUpcomingRuns = upcomingRunsCount > 0;

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        style={[styles.fullCard, isDark && styles.fullCardDark, hasUpcomingRuns && styles.fullCardAccent]}
        activeOpacity={0.9}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        onLongPress={onLongPress || handleDirections}
      >
        <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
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
              <Ionicons name="image-outline" size={32} color="rgba(255,255,255,0.3)" />
            </View>
          )}
          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.9)']} style={styles.fullGradient} />
          {f.sport_type?.trim() ? (
            <View style={styles.sportBadge}><Text style={styles.sportBadgeText}>{f.sport_type}</Text></View>
          ) : null}
          {f.average_rating != null && f.average_rating > 0 && (
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={10} color="#FFD700" />
              <Text style={styles.ratingText}>{f.average_rating.toFixed(1)}</Text>
            </View>
          )}
          {timingBadge && (
            <View style={[styles.timingBadge, timingBadge.variant === 'live' ? styles.timingBadgeLive : styles.timingBadgeSoon]}>
              <View style={styles.timingDot} />
              <Text style={styles.timingBadgeText}>{timingBadge.label}</Text>
            </View>
          )}
          {hasOperatingHours && f.is_open !== undefined && (
            f.is_open ? (
              <View style={styles.fullOpenBadge}><Ionicons name="checkmark-circle" size={10} color="#fff" /><Text style={styles.fullOpenBadgeText}>Open</Text></View>
            ) : (
              <View style={styles.fullClosedBadge}><Ionicons name="close-circle" size={10} color="#fff" /><Text style={styles.fullClosedBadgeText}>Closed</Text></View>
            )
          )}
        </View>
        <View style={styles.fullContent}>
          <Text style={styles.fullName} numberOfLines={1}>{f.name || 'Unnamed Facility'}</Text>
          <View style={styles.fullMetaRow}>
            {f.distance !== undefined && !isNaN(f.distance) ? (
              <View style={styles.distanceBadge}>
                <Ionicons name="location" size={10} color="#34C759" />
                <Text style={styles.distanceText}>{formatDistance(f.distance)}</Text>
              </View>
            ) : <View />}
            <TouchableOpacity style={styles.directionsButton} activeOpacity={0.85} onPress={handleDirections}>
              <Ionicons name="navigate-outline" size={14} color="rgba(255,255,255,0.85)" />
              <Text style={styles.directionsButtonText}>Directions</Text>
            </TouchableOpacity>
            <View style={styles.viewRunsHint}>
              <Text style={styles.viewRunsText}>View runs</Text>
              <View
                style={[
                  styles.runCountBadge,
                  hasUpcomingRuns ? styles.runCountBadgeActive : styles.runCountBadgeEmpty,
                ]}
              >
                <Text
                  style={[
                    styles.runCountText,
                    hasUpcomingRuns ? styles.runCountTextActive : styles.runCountTextEmpty,
                  ]}
                >
                  {upcomingRunsCount}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
            </View>
          </View>
          {f.next_run_time ? (
            <View style={styles.nextRunRow}>
              <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.7)" />
              <Text style={styles.nextRunText}>{`Next run: ${formatNextRun(f.next_run_time)}`}</Text>
            </View>
          ) : null}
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
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  compactCardDark: {
    backgroundColor: Colors.bgCardDark,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  compactImage: { width: 60, height: 60, borderRadius: 8, marginRight: 12 },
  compactImagePlaceholder: {
    width: 60, height: 60, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  compactInfo: { flex: 1 },
  compactName: { fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold, color: Colors.textPrimary, marginBottom: 4 },
  compactSport: { fontSize: FontSize.body, color: Colors.accent, marginBottom: 2, textTransform: 'capitalize' },
  compactAddress: { fontSize: FontSize.caption, color: Colors.textTertiary },
  compactActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },

  // List
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    marginBottom: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  listCardDark: {
    backgroundColor: Colors.bgCardDark,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  listImage: { width: 64, height: 64, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)' },
  listImagePlaceholder: {
    width: 64, height: 64, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center', justifyContent: 'center',
  },
  listInfo: { flex: 1, marginLeft: 12, marginRight: 8 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  listName: { color: Colors.textPrimary, fontSize: FontSize.bodyLarge, fontWeight: FontWeight.bold, flex: 1, marginRight: 8 },
  unfavoriteBtn: { padding: 4 },
  listSport: { color: '#34C759', fontSize: 12, fontWeight: '700', marginTop: 4, textTransform: 'capitalize' },
  listAddress: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 4 },
  listMeta: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: '#5ac8fa', fontSize: 12, fontWeight: '600' },
  metaTextGreen: { color: '#34C759', fontSize: 12, fontWeight: '600' },
  openBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  openBadgeOpen: { backgroundColor: 'rgba(52,199,89,0.2)' },
  openBadgeClosed: { backgroundColor: 'rgba(142,142,147,0.2)' },
  openBadgeText: { fontSize: FontSize.micro, fontWeight: FontWeight.bold },
  openBadgeTextOpen: { color: Colors.accent },
  openBadgeTextClosed: { color: '#8e8e93' },

  // Full
  fullCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderTopWidth: 1,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  fullCardDark: {
    backgroundColor: Colors.bgCardDarkElevated,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  fullCardAccent: {
    borderTopWidth: 3,
    borderTopColor: Colors.accentWarm,
  },
  fullImageContainer: { position: 'relative', height: 120 },
  fullImage: { width: '100%', height: '100%', backgroundColor: 'rgba(255,255,255,0.06)' },
  fullImagePlaceholder: { width: '100%', height: '100%', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  fullGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 60 },
  sportBadge: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(52,199,89,0.9)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  sportBadgeText: { color: Colors.textPrimary, fontSize: FontSize.nano, fontWeight: FontWeight.bold, textTransform: 'uppercase', letterSpacing: 0.5 },
  ratingBadge: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  ratingText: { color: Colors.textPrimary, fontSize: FontSize.micro, fontWeight: FontWeight.bold },
  timingBadge: { position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.20)' },
  timingBadgeLive: { 
    backgroundColor: 'rgba(255,59,48,0.92)',
    shadowColor: '#FF3B30',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 6,
  },
  timingBadgeSoon: { backgroundColor: 'rgba(255,149,0,0.92)' },
  timingDot: { width: 7, height: 7, borderRadius: 999, backgroundColor: '#fff', opacity: 0.95 },
  timingBadgeText: { color: Colors.textPrimary, fontSize: FontSize.caption, fontWeight: FontWeight.extraBold },
  fullOpenBadge: { position: 'absolute', bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(52,199,89,0.9)' },
  fullOpenBadgeText: { color: Colors.textPrimary, fontSize: FontSize.nano, fontWeight: FontWeight.bold },
  fullClosedBadge: { position: 'absolute', bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(142,142,147,0.9)' },
  fullClosedBadgeText: { color: Colors.textPrimary, fontSize: FontSize.nano, fontWeight: FontWeight.bold },
  fullContent: { padding: 12 },
  fullName: { color: Colors.textPrimary, fontSize: FontSize.sectionHeader, fontWeight: FontWeight.extraBold, marginBottom: 6 },
  fullMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  distanceBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  distanceText: { color: Colors.accent, fontSize: FontSize.caption, fontWeight: FontWeight.semiBold },
  directionsButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: Colors.borderLight },
  directionsButtonText: { fontSize: FontSize.caption, color: Colors.textSecondary, fontWeight: FontWeight.bold },
  viewRunsHint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: Colors.borderLight },
  viewRunsText: { fontSize: FontSize.caption, color: Colors.textSecondary, fontWeight: FontWeight.bold },
  nextRunRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  capacityBar: { marginTop: 10 },
  nextRunText: { fontSize: FontSize.caption, color: Colors.textSecondary, fontWeight: FontWeight.semiBold },
  runCountBadge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  runCountBadgeActive: { 
    backgroundColor: 'rgba(52,199,89,0.25)', 
    borderWidth: 1, 
    borderColor: 'rgba(52,199,89,0.4)',
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 4,
  },
  runCountBadgeEmpty: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  runCountText: { fontSize: FontSize.micro, fontWeight: FontWeight.extraBold },
  runCountTextActive: { color: Colors.accent },
  runCountTextEmpty: { color: Colors.textSecondary },
});
