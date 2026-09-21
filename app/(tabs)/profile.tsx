import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ChatPitchBackground } from '../../src/components/ChatPitchBackground';
import { ProfileHeaderSkeleton } from '../../src/components/SkeletonLoader';
import { useAuth } from '../../src/contexts/AuthContext';
import { useNotificationCenter } from '../../src/contexts/NotificationCenterContext';
import { supabase } from '../../src/services/supabase';
import { User, Run, Facility } from '../../src/types';
import { requestImagePermissions, uploadProfilePicture } from '../../src/services/imageUpload';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { getSkillLevelLabel, getSkillLevelColor, getSkillLevelIcon } from '../../src/services/skillLevel';
import { getFriendsCount } from '../../src/services/userConnections';
import { getPlayerRatingSummary } from '../../src/services/playerRatings';
import { Colors, FontSize, FontWeight, T } from '../../src/styles/typography';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { useModeSwitchOptional, enterStaffToolsFallback } from '../../src/components/ModeSwitchFeedback';

type NextRun = Run & {
  facility?: Facility | null;
  participants?: { id: string }[];
};

function ProfileNotificationBell() {
  const { unreadCount, openSheet } = useNotificationCenter();
  return (
    <TouchableOpacity
      onPress={openSheet}
      style={styles.headerActionBtn}
      accessibilityRole="button"
      accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
    >
      <Ionicons name="notifications-outline" size={18} color="rgba(255,255,255,0.6)" />
      {unreadCount > 0 ? (
        <View style={styles.notifDot}>
          <Text style={styles.notifDotText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

function formatNextRunWhen(startTimeISO: string): string {
  const d = new Date(startTimeISO);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d >= startOfToday && d < startOfTomorrow) return `Today · ${time}`;
  if (d >= startOfTomorrow && d < new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2)) {
    return `Tomorrow · ${time}`;
  }
  return `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${time}`;
}

export default function ProfileTabScreen() {
  const { user: authUser, isAdmin } = useAuth();
  const modeSwitch = useModeSwitchOptional();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomTabBarHeight = useBottomTabBarHeight();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [friendsCount, setFriendsCount] = useState(0);
  const [ratingLabel, setRatingLabel] = useState<string | null>(null);
  const [nextRun, setNextRun] = useState<NextRun | null>(null);
  const [nextRunLoading, setNextRunLoading] = useState(true);
  const [showMoreLinks, setShowMoreLinks] = useState(false);

  const fetchUserProfile = useCallback(async () => {
    if (!authUser) return;
    try {
      const { data, error } = await supabase.from('users').select('*').eq('id', authUser.id).single();
      if (error) throw error;
      setUser(data as User);
      setName(data.name || '');
    } catch {
      Alert.alert('Error', 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  const fetchNextRun = useCallback(async () => {
    if (!authUser) return;
    setNextRunLoading(true);
    try {
      const now = new Date().toISOString();
      const runSelect = `
        id,
        facility_id,
        start_time,
        format,
        max_players,
        created_by,
        status,
        facility:facilities(id, name, address, sport_type, image_url),
        participants:run_participants(id)
      `;

      const [{ data: joined }, { data: hosted }] = await Promise.all([
        supabase
          .from('run_participants')
          .select(`run:runs(${runSelect})`)
          .eq('user_id', authUser.id),
        supabase
          .from('runs')
          .select(runSelect)
          .eq('created_by', authUser.id)
          .gte('start_time', now)
          .neq('status', 'cancelled')
          .order('start_time', { ascending: true })
          .limit(5),
      ]);

      const normalize = (run: any): NextRun | null => {
        if (!run?.id) return null;
        return {
          ...run,
          facility: Array.isArray(run.facility) ? run.facility[0] : run.facility,
          participants: Array.isArray(run.participants) ? run.participants : [],
        };
      };

      const byId = new Map<string, NextRun>();
      (joined || []).forEach((row: any) => {
        const run = normalize(row?.run);
        if (!run) return;
        if (run.status === 'cancelled') return;
        if (new Date(run.start_time).getTime() < Date.now()) return;
        byId.set(run.id, run);
      });
      (hosted || []).forEach((row: any) => {
        const run = normalize(row);
        if (!run) return;
        byId.set(run.id, run);
      });

      const upcoming = Array.from(byId.values()).sort(
        (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
      setNextRun(upcoming[0] || null);
    } catch {
      setNextRun(null);
    } finally {
      setNextRunLoading(false);
    }
  }, [authUser]);

  const fetchMeta = useCallback(async () => {
    if (!authUser) return;
    try {
      const [count, rating] = await Promise.all([
        getFriendsCount(authUser.id),
        getPlayerRatingSummary(authUser.id),
      ]);
      setFriendsCount(count);
      setRatingLabel(
        rating.totalRatings > 0 ? `${rating.averageOverall.toFixed(1)} · ${rating.totalRatings}` : null
      );
    } catch {
      /* non-blocking */
    }
  }, [authUser]);

  const loadAll = useCallback(async () => {
    await Promise.all([fetchUserProfile(), fetchNextRun(), fetchMeta()]);
  }, [fetchUserProfile, fetchNextRun, fetchMeta]);

  useEffect(() => {
    if (!authUser) return;
    loadAll();
  }, [authUser, loadAll]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const handleSave = async () => {
    if (!authUser) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({ name: name.trim() || null })
        .eq('id', authUser.id);
      if (error) throw error;
      setUser({ ...user!, name: name.trim() || undefined });
      setEditing(false);
      successHaptic();
    } catch {
      Alert.alert('Error', 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handlePickAvatar = async () => {
    if (!authUser) return;
    mediumHaptic();
    const hasPermission = await requestImagePermissions();
    if (!hasPermission) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    const imageUri = result.assets[0].uri;
    if (!imageUri) return;
    setUploadingAvatar(true);
    try {
      const avatarUrl = await uploadProfilePicture(imageUri, authUser.id);
      if (avatarUrl) {
        const { error } = await supabase
          .from('users')
          .update({ avatar_url: avatarUrl })
          .eq('id', authUser.id);
        if (error) throw error;
        setUser({ ...user!, avatar_url: avatarUrl });
        successHaptic();
      }
    } catch {
      Alert.alert('Error', 'Failed to update profile picture');
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
        <ChatPitchBackground />
        <ProfileHeaderSkeleton />
      </View>
    );
  }

  const playerCount = nextRun?.participants?.length ?? 0;
  const spotsLeft =
    nextRun && nextRun.max_players > 0 ? Math.max(0, nextRun.max_players - playerCount) : null;
  const isHosting = !!(nextRun && authUser && nextRun.created_by === authUser.id);

  const primaryLinks = [
    { icon: 'calendar-outline' as const, label: 'My bookings', route: '/bookings' },
    {
      icon: 'people-outline' as const,
      label: 'Friends',
      route: '/friends',
      subtitle: friendsCount > 0 ? String(friendsCount) : undefined,
    },
    { icon: 'heart-outline' as const, label: 'Favorites', route: '/favorites' },
    { icon: 'time-outline' as const, label: 'History', route: '/run-history' },
  ];

  const moreLinks = [
    { icon: 'trophy-outline' as const, label: 'Achievements', route: '/achievements' },
    { icon: 'search-outline' as const, label: 'Discover players', route: '/discover-players' },
    { icon: 'ribbon-outline' as const, label: 'Leagues', route: '/leagues' },
    { icon: 'gift-outline' as const, label: 'Invite friends', route: '/referrals' },
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <ChatPitchBackground />

      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">
          Profile
        </Text>
        <View style={styles.headerActions}>
          <ProfileNotificationBell />
          <TouchableOpacity
            onPress={() => router.push('/settings')}
            style={styles.headerActionBtn}
            accessibilityLabel="Settings"
          >
            <Ionicons name="settings-outline" size={20} color="rgba(255,255,255,0.6)" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={{ paddingBottom: bottomTabBarHeight + 28 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#fff"
            colors={['#fff']}
            progressBackgroundColor="#0a1a10"
          />
        }
      >
        {/* ── Me ─────────────────────────────────────── */}
        <View style={styles.meSection}>
          <TouchableOpacity
            onPress={handlePickAvatar}
            disabled={uploadingAvatar}
            style={styles.avatarWrap}
            accessibilityLabel="Change profile photo"
          >
            {user?.avatar_url ? (
              <Image
                source={{ uri: user.avatar_url }}
                style={styles.avatar}
                contentFit="cover"
                transition={200}
              />
            ) : (
              <View style={styles.avatar}>
                <Ionicons name="person" size={40} color="rgba(255,255,255,0.4)" />
              </View>
            )}
            {uploadingAvatar ? (
              <View style={styles.avatarOverlay}>
                <ActivityIndicator color="#fff" />
              </View>
            ) : (
              <View style={styles.avatarEditBadge}>
                <Ionicons name="camera" size={12} color="#fff" />
              </View>
            )}
          </TouchableOpacity>

          {editing ? (
            <View style={styles.editForm}>
              <TextInput
                style={styles.editInput}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor="rgba(255,255,255,0.3)"
                autoFocus
              />
              <View style={styles.editActions}>
                <TouchableOpacity
                  style={styles.editCancelBtn}
                  onPress={() => {
                    setName(user?.name || '');
                    setEditing(false);
                  }}
                >
                  <Text style={styles.editCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.editSaveBtn} onPress={handleSave} disabled={saving}>
                  {saving ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.editSaveText}>Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.nameBlock}>
              <TouchableOpacity
                onPress={() => {
                  mediumHaptic();
                  setEditing(true);
                }}
                accessibilityLabel="Edit name"
              >
                <Text style={styles.name}>{user?.name || 'Add your name'}</Text>
              </TouchableOpacity>
              {user?.email ? <Text style={styles.email}>{user.email}</Text> : null}
              {isAdmin ? (
                <View style={styles.adminBadge}>
                  <Ionicons name="shield-checkmark" size={12} color="#F5A524" />
                  <Text style={styles.adminBadgeText}>Staff · player mode</Text>
                </View>
              ) : null}
              {(user?.skill_level || ratingLabel) && (
                <View style={styles.metaRow}>
                  {user?.skill_level ? (
                    <View
                      style={[
                        styles.metaChip,
                        { backgroundColor: getSkillLevelColor(user.skill_level) + '20' },
                      ]}
                    >
                      <Ionicons
                        name={getSkillLevelIcon(user.skill_level) as any}
                        size={12}
                        color={getSkillLevelColor(user.skill_level)}
                      />
                      <Text
                        style={[styles.metaChipText, { color: getSkillLevelColor(user.skill_level) }]}
                      >
                        {getSkillLevelLabel(user.skill_level)}
                      </Text>
                    </View>
                  ) : null}
                  {ratingLabel ? (
                    <View style={styles.metaChip}>
                      <Ionicons name="star" size={12} color="#FFD700" />
                      <Text style={[styles.metaChipText, { color: '#FFD700' }]}>{ratingLabel}</Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          )}
        </View>

        {/* ── Next run ───────────────────────────────── */}
        <View style={styles.nextSection}>
          <Text style={styles.sectionEyebrow}>Next up</Text>
          {nextRunLoading ? (
            <View style={styles.nextCardLoading}>
              <ActivityIndicator color={Colors.accent} />
            </View>
          ) : nextRun ? (
            <TouchableOpacity
              style={styles.nextCard}
              activeOpacity={0.88}
              onPress={() =>
                router.push({ pathname: '/run-details', params: { runId: nextRun.id } })
              }
            >
              <View style={styles.nextCardTop}>
                <Text style={styles.nextWhen}>{formatNextRunWhen(nextRun.start_time)}</Text>
                {isHosting ? (
                  <View style={styles.hostPill}>
                    <Text style={styles.hostPillText}>Hosting</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.nextFacility} numberOfLines={1}>
                {nextRun.facility?.name || 'Facility'}
              </Text>
              <Text style={styles.nextMeta} numberOfLines={1}>
                {[
                  nextRun.format,
                  spotsLeft == null
                    ? null
                    : spotsLeft <= 0
                      ? 'Full'
                      : `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <View style={styles.nextCtaRow}>
                <Text style={styles.nextCta}>Open run</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.accent} />
              </View>
            </TouchableOpacity>
          ) : (
            <View style={styles.nextEmpty}>
              <Text style={styles.nextEmptyTitle}>Nothing on your calendar</Text>
              <Text style={styles.nextEmptySub}>Join a match from Discover when one’s up.</Text>
              <View style={styles.nextEmptyActions}>
                <TouchableOpacity
                  style={styles.nextEmptyPrimary}
                  onPress={() => router.push('/(tabs)')}
                >
                  <Text style={styles.nextEmptyPrimaryText}>Find a match</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {isAdmin ? (
          <TouchableOpacity
            style={styles.staffToolsCard}
            onPress={() => {
              if (modeSwitch) modeSwitch.enterStaffTools();
              else enterStaffToolsFallback(router);
            }}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Enter staff tools"
          >
            <View style={styles.staffToolsIcon}>
              <Ionicons name="shield-checkmark" size={22} color="#F5A524" />
            </View>
            <View style={styles.staffToolsCopy}>
              <Text style={styles.staffToolsTitle}>Enter staff tools</Text>
              <Text style={styles.staffToolsSub}>
                Post matches, courts, and templates. Leave anytime with Player mode.
              </Text>
            </View>
            <Ionicons name="swap-horizontal" size={20} color="#F5A524" />
          </TouchableOpacity>
        ) : null}

        {/* ── Links ──────────────────────────────────── */}
        <View style={styles.linksSection}>
          {primaryLinks.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.linkRow}
              onPress={() => router.push(item.route as any)}
              activeOpacity={0.8}
            >
              <Ionicons name={item.icon} size={18} color="rgba(255,255,255,0.55)" />
              <Text style={styles.linkLabel}>{item.label}</Text>
              {item.subtitle ? <Text style={styles.linkSubtitle}>{item.subtitle}</Text> : null}
              <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.25)" />
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={styles.moreToggle}
            onPress={() => {
              mediumHaptic();
              setShowMoreLinks((v) => !v);
            }}
          >
            <Text style={styles.moreToggleText}>{showMoreLinks ? 'Less' : 'More'}</Text>
            <Ionicons
              name={showMoreLinks ? 'chevron-up' : 'chevron-down'}
              size={14}
              color="rgba(255,255,255,0.45)"
            />
          </TouchableOpacity>

          {showMoreLinks
            ? moreLinks.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  style={styles.linkRow}
                  onPress={() => router.push(item.route as any)}
                  activeOpacity={0.8}
                >
                  <Ionicons name={item.icon} size={18} color="rgba(255,255,255,0.45)" />
                  <Text style={styles.linkLabel}>{item.label}</Text>
                  <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.25)" />
                </TouchableOpacity>
              ))
            : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.6 },
  headerActions: { flexDirection: 'row', gap: 8 },
  headerActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#FF3B30',
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  notifDotText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  content: { flex: 1 },

  meSection: { alignItems: 'center', paddingTop: 12, paddingBottom: 8, paddingHorizontal: 20 },
  avatarWrap: { position: 'relative', marginBottom: 12 },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  avatarOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 44,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#0a1a10',
  },
  nameBlock: { alignItems: 'center' },
  name: { ...T.heroTitle, fontSize: 24, lineHeight: 30, textAlign: 'center' },
  email: { ...T.body, color: Colors.textTertiary, marginTop: 4 },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  metaChipText: { fontSize: 12, fontWeight: FontWeight.semibold },

  editForm: { width: '100%', maxWidth: 320, gap: 10 },
  editInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#fff',
    fontSize: FontSize.body,
    textAlign: 'center',
  },
  editActions: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  editCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
  },
  editCancelText: { color: 'rgba(255,255,255,0.7)', fontWeight: FontWeight.semibold },
  editSaveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    alignItems: 'center',
  },
  editSaveText: { color: '#fff', fontWeight: FontWeight.bold },

  nextSection: { paddingHorizontal: 16, marginTop: 18 },
  sectionEyebrow: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  nextCardLoading: {
    height: 120,
    borderRadius: 18,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextCard: {
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 18,
    padding: 16,
  },
  nextCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  nextWhen: { color: Colors.accent, fontSize: 13, fontWeight: FontWeight.bold },
  hostPill: {
    backgroundColor: 'rgba(52,199,89,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  hostPillText: { color: Colors.accent, fontSize: 11, fontWeight: FontWeight.bold },
  nextFacility: { color: '#fff', fontSize: 18, fontWeight: FontWeight.bold, letterSpacing: -0.3 },
  nextMeta: { color: 'rgba(255,255,255,0.55)', fontSize: 14, marginTop: 4 },
  nextCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 14,
  },
  nextCta: { color: Colors.accent, fontSize: 14, fontWeight: FontWeight.semibold },

  nextEmpty: {
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 18,
    padding: 18,
  },
  nextEmptyTitle: { color: '#fff', fontSize: 16, fontWeight: FontWeight.bold },
  nextEmptySub: { color: 'rgba(255,255,255,0.5)', fontSize: 14, marginTop: 4 },
  nextEmptyActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  nextEmptyPrimary: {
    flex: 1,
    backgroundColor: Colors.accent,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  nextEmptyPrimaryText: { color: '#fff', fontWeight: FontWeight.bold },
  nextEmptySecondary: {
    paddingHorizontal: 18,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  nextEmptySecondaryText: { color: '#fff', fontWeight: FontWeight.semibold },

  staffToolsCard: {
    marginTop: 18,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(245,165,36,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,165,36,0.35)',
  },
  staffToolsIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,165,36,0.18)',
  },
  staffToolsCopy: { flex: 1, minWidth: 0 },
  staffToolsTitle: {
    color: '#F5A524',
    fontSize: 15,
    fontWeight: FontWeight.bold,
  },
  staffToolsSub: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(245,165,36,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245,165,36,0.3)',
  },
  adminBadgeText: {
    color: '#F5A524',
    fontSize: 11,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.2,
  },

  linksSection: {
    marginTop: 22,
    marginHorizontal: 16,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 18,
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  linkLabel: { flex: 1, color: '#fff', fontSize: 15, fontWeight: FontWeight.medium },
  linkSubtitle: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 13,
    fontWeight: FontWeight.semibold,
    marginRight: 4,
  },
  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
  },
  moreToggleText: { color: 'rgba(255,255,255,0.45)', fontSize: 13, fontWeight: FontWeight.semibold },
});
