import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Dimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { AmbientBackground } from '../../src/components/AmbientBackground';
import { FillBar } from '../../src/components/FillBar';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { useNotificationCenter } from '../../src/contexts/NotificationCenterContext';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { User } from '../../src/types';
import { requestImagePermissions, uploadProfilePicture } from '../../src/services/imageUpload';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import { getSkillLevelLabel, getSkillLevelColor, getSkillLevelIcon } from '../../src/services/skillLevel';
import { getUserStatistics, UserStatistics, formatHour } from '../../src/services/userStatistics';
import { getFriendsCount } from '../../src/services/userConnections';
import { getPlayerRatingSummary, PlayerRatingSummary } from '../../src/services/playerRatings';
import { ShareSheet } from '../../src/components/ShareSheet';
import { generateStatsShareContent, ShareContent } from '../../src/services/socialShare';
import { getAchievementProgress, Achievement } from '../../src/services/achievements';
import { ProfileHeaderSkeleton } from '../../src/components/SkeletonLoader';
import BackgroundParticles from '../../src/components/BackgroundParticles';
import { Colors } from '../../src/styles/typography';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface EarnedBadge {
  achievement: Achievement;
  earnedAt?: string;
}

function ProfileNotificationBell() {
  const { unreadCount, openSheet } = useNotificationCenter();
  return (
    <TouchableOpacity onPress={openSheet} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
      <Ionicons name="notifications-outline" size={18} color="rgba(255,255,255,0.6)" />
      {unreadCount > 0 && (
        <View style={{ position: 'absolute', top: 2, right: 2, backgroundColor: '#FF3B30', borderRadius: 7, minWidth: 14, height: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
          <Text style={{ color: '#fff', fontSize: 9, fontWeight: '700' }}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

function AnimatedBadgeItem({ badge, index, scrollX, onCardPress }: { badge: any, index: number, scrollX: any, onCardPress: () => void }) {
  const ITEM_SIZE = 80;
  const animatedBadgeStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 2) * ITEM_SIZE,
      (index - 1) * ITEM_SIZE,
      index * ITEM_SIZE,
      (index + 1) * ITEM_SIZE,
      (index + 2) * ITEM_SIZE,
    ];
    const scale = interpolate(
      scrollX.value,
      inputRange,
      [0.8, 0.9, 1.1, 0.9, 0.8],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale }] };
  });

  return (
    <Animated.View style={animatedBadgeStyle}>
      <TouchableOpacity style={styles.badgeItem} onPress={onCardPress}>
        <View style={[styles.badgeIcon, { backgroundColor: badge.achievement.color + '30' }]}>
          <Ionicons name={badge.achievement.icon as any} size={26} color={badge.achievement.color} />
        </View>
        <Text style={styles.badgeTitle} numberOfLines={1}>{badge.achievement.title}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function ProfileTabScreen() {
  const { user: authUser } = useAuth();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [stats, setStats] = useState<UserStatistics>({
    totalRuns: 0, upcomingRuns: 0, pastRuns: 0, completedRuns: 0,
    cancelledRuns: 0, checkIns: 0, attendanceRate: 0,
    favoriteFacilities: [], sportTypeStats: [], mostPlayedTimes: [],
    currentStreak: 0, longestStreak: 0, totalWeeksPlayed: 0, averageRunsPerWeek: 0,
  });
  const [friendsCount, setFriendsCount] = useState(0);
  const [ratingSummary, setRatingSummary] = useState<PlayerRatingSummary>({
    averageOverall: 0, totalRatings: 0, averageSportsmanship: 0, averageSkill: 0, averagePunctuality: 0,
  });
  const [earnedBadges, setEarnedBadges] = useState<EarnedBadge[]>([]);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [shareContent, setShareContent] = useState<ShareContent | null>(null);

  const scrollX = useSharedValue(0);
  const avatarPulse = useSharedValue(1);

  useEffect(() => {
    avatarPulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const avatarAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: avatarPulse.value }],
  }));

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  useEffect(() => {
    if (authUser) {
      fetchUserProfile();
      fetchStats();
      fetchFriendsCount();
      fetchRatingSummary();
      fetchAchievements();
    }
  }, [authUser]);

  const fetchFriendsCount = async () => {
    if (!authUser) return;
    try { setFriendsCount(await getFriendsCount(authUser.id)); } catch {}
  };
  const fetchRatingSummary = async () => {
    if (!authUser) return;
    try { setRatingSummary(await getPlayerRatingSummary(authUser.id)); } catch {}
  };
  const fetchUserProfile = async () => {
    if (!authUser) return;
    try {
      const { data, error } = await supabase.from('users').select('*').eq('id', authUser.id).single();
      if (error) throw error;
      setUser(data as User);
      setName(data.name || '');
    } catch { Alert.alert('Error', 'Failed to load profile'); }
    finally { setLoading(false); }
  };
  const fetchStats = async () => {
    if (!authUser) return;
    try { setStats(await getUserStatistics(authUser.id)); } catch {}
  };
  const fetchAchievements = async () => {
    if (!authUser) return;
    try {
      const progress = await getAchievementProgress(authUser.id);
      setEarnedBadges(progress.filter((p) => p.earned).map((p) => ({ achievement: p.achievement, earnedAt: p.earnedAt })));
    } catch {}
  };

  const handleSave = async () => {
    if (!authUser) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('users').update({ name: name.trim() || null }).eq('id', authUser.id);
      if (error) throw error;
      setUser({ ...user!, name: name.trim() || undefined });
      setEditing(false);
      successHaptic();
    } catch { Alert.alert('Error', 'Failed to update profile'); }
    finally { setSaving(false); }
  };

  const handlePickAvatar = async () => {
    if (!authUser) return;
    mediumHaptic();
    const hasPermission = await requestImagePermissions();
    if (!hasPermission) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const imageUri = result.assets[0].uri;
    if (!imageUri) return;
    setUploadingAvatar(true);
    try {
      const avatarUrl = await uploadProfilePicture(imageUri, authUser.id);
      if (avatarUrl) {
        const { error } = await supabase.from('users').update({ avatar_url: avatarUrl }).eq('id', authUser.id);
        if (error) throw error;
        setUser({ ...user!, avatar_url: avatarUrl });
        successHaptic();
      }
    } catch { Alert.alert('Error', 'Failed to update profile picture'); }
    finally { setUploadingAvatar(false); }
  };

  const handleShareStats = (highlightStat?: 'runs' | 'streak' | 'attendance' | 'checkIns') => {
    if (!user) return;
    mediumHaptic();
    setShareContent(generateStatsShareContent({ user, stats, highlightStat }));
    setShowShareSheet(true);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ProfileHeaderSkeleton />
      </View>
    );
  }

  const attendancePct = Math.min(stats.attendanceRate, 100);

  return (
    <View style={styles.container}>
      <BackgroundParticles />
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">Profile</Text>
        <View style={styles.headerActions}>
          <ProfileNotificationBell />
          <TouchableOpacity onPress={() => router.push('/settings')} style={styles.headerActionBtn} accessibilityLabel="Settings">
            <Ionicons name="settings-outline" size={20} color="rgba(255,255,255,0.6)" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* ── Hero Card ────────────────────────────── */}
        <View style={styles.heroGradientContainer}>
          <LinearGradient colors={['rgba(10,26,16,0.1)', 'rgba(10,26,16,0.8)']} style={StyleSheet.absoluteFill} locations={[0.3, 1]} />
          
          <View style={styles.heroSection}>
            {/* Avatar */}
            <Animated.View style={[styles.avatarWrapper, avatarAnimatedStyle]}>
              <TouchableOpacity onPress={handlePickAvatar} disabled={uploadingAvatar}>
                {user?.avatar_url ? (
                  <Image source={{ uri: user.avatar_url }} style={styles.avatar} contentFit="cover" transition={200} />
                ) : (
                  <View style={styles.avatar}><Ionicons name="person" size={44} color="rgba(255,255,255,0.4)" /></View>
                )}
                {uploadingAvatar ? (
                  <View style={styles.avatarOverlay}><ActivityIndicator color="#fff" /></View>
                ) : (
                  <View style={styles.avatarEditBadge}><Ionicons name="camera" size={14} color="#fff" /></View>
                )}
              </TouchableOpacity>
            </Animated.View>

            {/* Name / Edit */}
            {editing ? (
              <View style={styles.editForm}>
                <TextInput style={styles.editInput} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor="rgba(255,255,255,0.3)" autoFocus />
                <View style={styles.editActions}>
                  <TouchableOpacity style={styles.editCancelBtn} onPress={() => { setName(user?.name || ''); setEditing(false); }}>
                    <Text style={styles.editCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.editSaveBtn} onPress={handleSave} disabled={saving}>
                    {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.editSaveText}>Save</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.nameBlock}>
                <Text style={styles.name}>{user?.name || 'No name set'}</Text>
                <Text style={styles.email}>{user?.email || ''}</Text>
                {/* Badges row */}
                <View style={styles.badgesRow}>
                  {user?.skill_level && (
                    <View style={[styles.heroBadge, { backgroundColor: getSkillLevelColor(user.skill_level) + '20' }]}>
                      <Ionicons name={getSkillLevelIcon(user.skill_level) as any} size={12} color={getSkillLevelColor(user.skill_level)} />
                      <Text style={[styles.heroBadgeText, { color: getSkillLevelColor(user.skill_level) }]}>
                        {getSkillLevelLabel(user.skill_level)}
                      </Text>
                    </View>
                  )}
                  {ratingSummary.totalRatings > 0 && (
                    <View style={styles.heroBadge}>
                      <Ionicons name="star" size={12} color="#FFD700" />
                      <Text style={[styles.heroBadgeText, { color: '#FFD700' }]}>{ratingSummary.averageOverall.toFixed(1)}</Text>
                      <Text style={styles.heroBadgeSubtext}>({ratingSummary.totalRatings})</Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* Quick Action Buttons */}
            {!editing && (
              <View style={styles.heroActions}>
                <TouchableOpacity style={styles.heroActionBtn} onPress={() => { mediumHaptic(); setEditing(true); }}>
                  <Ionicons name="pencil-outline" size={18} color="#34C759" />
                  <Text style={styles.heroActionLabel}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.heroActionBtn} onPress={() => handleShareStats()}>
                  <Ionicons name="share-outline" size={18} color="#34C759" />
                  <Text style={styles.heroActionLabel}>Share</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.heroActionBtn} onPress={() => router.push('/run-history')}>
                  <Ionicons name="time-outline" size={18} color="#34C759" />
                  <Text style={styles.heroActionLabel}>History</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.heroActionBtn} onPress={() => router.push('/settings')}>
                  <Ionicons name="settings-outline" size={18} color="#34C759" />
                  <Text style={styles.heroActionLabel}>Settings</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* ── Stats Overview ───────────────────────── */}
        <View style={styles.statsSection}>
          <View style={styles.statsRow}>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => handleShareStats('runs')}>
              <BlurView intensity={20} tint="dark" style={styles.statBox}>
                <Ionicons name="football-outline" size={20} color="#34C759" />
                <Text style={styles.statBoxValue}>{stats.totalRuns}</Text>
                <Text style={styles.statBoxLabel}>Runs</Text>
              </BlurView>
            </TouchableOpacity>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => router.push('/friends')}>
              <BlurView intensity={20} tint="dark" style={styles.statBox}>
                <Ionicons name="people-outline" size={20} color={Colors.accentLink} />
                <Text style={styles.statBoxValue}>{friendsCount}</Text>
                <Text style={styles.statBoxLabel}>Friends</Text>
              </BlurView>
            </TouchableOpacity>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => handleShareStats('checkIns')}>
              <BlurView intensity={20} tint="dark" style={styles.statBox}>
                <Ionicons name="checkmark-circle-outline" size={20} color="#FF9500" />
                <Text style={styles.statBoxValue}>{stats.checkIns}</Text>
                <Text style={styles.statBoxLabel}>Check-ins</Text>
              </BlurView>
            </TouchableOpacity>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => handleShareStats('streak')}>
              <BlurView intensity={20} tint="dark" style={styles.statBox}>
                <Ionicons name="flame-outline" size={20} color="#FF3B30" />
                <Text style={styles.statBoxValue}>{stats.currentStreak}</Text>
                <Text style={styles.statBoxLabel}>Streak</Text>
              </BlurView>
            </TouchableOpacity>
          </View>

          {/* Attendance Bar */}
          <BlurView intensity={20} tint="dark" style={styles.attendanceCard}>
            <View style={styles.attendanceHeader}>
              <Text style={styles.attendanceTitle}>Attendance Rate</Text>
              <Text style={styles.attendancePct}>{stats.attendanceRate}%</Text>
            </View>
            <View style={styles.attendanceBarBg}>
              <View style={[styles.attendanceBarFill, { width: `${attendancePct}%` }]} />
            </View>
            <View style={styles.attendanceFooter}>
              <Text style={styles.attendanceFooterText}>{stats.completedRuns} completed</Text>
              <Text style={styles.attendanceFooterText}>{stats.upcomingRuns} upcoming</Text>
            </View>
          </BlurView>

          {/* Streaks */}
          {(stats.currentStreak > 0 || stats.longestStreak > 0) && (
            <View style={styles.streakRow}>
              <BlurView intensity={20} tint="dark" style={styles.streakCard}>
                <Ionicons name="flame" size={22} color="#FF9500" />
                <Text style={styles.streakCardValue}>{stats.currentStreak}</Text>
                <Text style={styles.streakCardLabel}>Current</Text>
              </BlurView>
              <BlurView intensity={20} tint="dark" style={styles.streakCard}>
                <Ionicons name="trophy" size={22} color="#FFD700" />
                <Text style={styles.streakCardValue}>{stats.longestStreak}</Text>
                <Text style={styles.streakCardLabel}>Best</Text>
              </BlurView>
              <BlurView intensity={20} tint="dark" style={styles.streakCard}>
                <Ionicons name="calendar-outline" size={22} color={Colors.accentLink} />
                <Text style={styles.streakCardValue}>{stats.totalWeeksPlayed}</Text>
                <Text style={styles.streakCardLabel}>Weeks</Text>
              </BlurView>
            </View>
          )}
        </View>

        {/* ── Achievement Badges ──────────────────── */}
        {earnedBadges.length > 0 && (
          <View style={styles.badgeSection}>
            <View style={styles.badgeSectionHeader}>
              <Text style={styles.sectionTitle}>Achievements</Text>
              <TouchableOpacity onPress={() => router.push('/achievements')} style={styles.seeAllBtn}>
                <Text style={styles.seeAllText}>See All</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.accentLink} />
              </TouchableOpacity>
            </View>
            <Animated.ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              contentContainerStyle={styles.badgeScroll}
              onScroll={scrollHandler}
              scrollEventThrottle={16}
            >
              {earnedBadges.slice(0, 10).map((badge, index) => (
                <AnimatedBadgeItem 
                  key={badge.achievement.id}
                  badge={badge}
                  index={index}
                  scrollX={scrollX}
                  onCardPress={() => router.push('/achievements')}
                />
              ))}
            </Animated.ScrollView>
          </View>
        )}

        {/* ── Player Rating Breakdown ────────────── */}
        {ratingSummary.totalRatings > 0 && (
          <View style={styles.ratingSection}>
            <Text style={styles.sectionTitle}>Player Rating</Text>
            <View style={styles.ratingGrid}>
              {[
                { label: 'Sportsmanship', value: ratingSummary.averageSportsmanship, icon: 'heart-outline', color: '#FF3B30' },
                { label: 'Skill', value: ratingSummary.averageSkill, icon: 'flash-outline', color: Colors.warning },
                { label: 'Punctuality', value: ratingSummary.averagePunctuality, icon: 'time-outline', color: Colors.accentLink },
              ].map((r) => (
                <BlurView intensity={20} tint="dark" key={r.label} style={styles.ratingItem}>
                  <Ionicons name={r.icon as any} size={18} color={r.color} />
                  <Text style={styles.ratingItemValue}>{r.value.toFixed(1)}</Text>
                  <Text style={styles.ratingItemLabel}>{r.label}</Text>
                  <View style={{ width: '80%', marginTop: 8 }}>
                    <FillBar current={Math.max(r.value, 0.1)} max={5} />
                  </View>
                </BlurView>
              ))}
            </View>
          </View>
        )}

        {/* ── By Sport ───────────────────────────── */}
        {stats.sportTypeStats.length > 0 && (
          <View style={styles.sportSection}>
            <Text style={styles.sectionTitle}>By Sport</Text>
            <View style={styles.sportGrid}>
              {stats.sportTypeStats.slice(0, 4).map((s) => (
                <BlurView intensity={20} tint="dark" key={s.sportType} style={styles.sportItem}>
                  <Text style={styles.sportItemValue}>{s.count}</Text>
                  <Text style={styles.sportItemLabel}>{s.sportType}</Text>
                </BlurView>
              ))}
            </View>
          </View>
        )}

        {/* ── Top Facilities ─────────────────────── */}
        {stats.favoriteFacilities.length > 0 && (
          <View style={styles.facilitiesSection}>
            <Text style={styles.sectionTitle}>Top Facilities</Text>
            {stats.favoriteFacilities.slice(0, 3).map((item, idx) => (
              <BlurView intensity={20} tint="dark" key={item.facility.id} style={styles.facilityRow}>
                <View style={[styles.facilityRank, idx === 0 && styles.facilityRankGold]}>
                  <Text style={styles.facilityRankText}>#{idx + 1}</Text>
                </View>
                <Text style={styles.facilityName} numberOfLines={1}>{item.facility.name}</Text>
                <Text style={styles.facilityCount}>{item.count} runs</Text>
              </BlurView>
            ))}
          </View>
        )}

        {/* ── Quick Links ────────────────────────── */}
        <View style={styles.linksSection}>
          <Text style={styles.sectionTitle}>Quick Links</Text>
          {[
            { icon: 'trophy', color: '#FFD700', label: 'Achievements', route: '/achievements' },
            { icon: 'calendar', color: '#34C759', label: 'My Bookings', route: '/bookings' },
            { icon: 'heart', color: '#FF3B30', label: 'Favorites', route: '/favorites' },
            { icon: 'search', color: '#AF52DE', label: 'Discover Players', route: '/discover-players' },
            { icon: 'people', color: '#34C759', label: 'Friends', route: '/friends', subtitle: friendsCount > 0 ? `${friendsCount}` : undefined },
            { icon: 'trophy-outline', color: '#FFD700', label: 'Leagues', route: '/leagues' },
            { icon: 'gift', color: '#667eea', label: 'Invite Friends', route: '/referrals' },
          ].map((item) => (
            <TouchableOpacity key={item.label} style={styles.linkRow} onPress={() => router.push(item.route as any)} activeOpacity={0.8}>
              <View style={[styles.linkIcon, { backgroundColor: item.color + '18' }]}>
                <Ionicons name={item.icon as any} size={18} color={item.color} />
              </View>
              <Text style={styles.linkLabel}>{item.label}</Text>
              {item.subtitle && (
                <View style={styles.linkBadge}><Text style={styles.linkBadgeText}>{item.subtitle}</Text></View>
              )}
              <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.25)" />
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>

      {shareContent && (
        <ShareSheet visible={showShareSheet} onClose={() => setShowShareSheet(false)} content={shareContent} title="Share Your Stats"
          onShareComplete={(platform, success) => { if (success) console.log(`Shared stats to ${platform}`); }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 60, paddingBottom: 12,
  },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.6 },
  headerActions: { flexDirection: 'row', gap: 8 },
  headerActionBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1 },

  // ── Hero ────
  heroGradientContainer: { overflow: 'hidden', paddingBottom: 4 },
  heroSection: { alignItems: 'center', paddingTop: 28, paddingBottom: 20, paddingHorizontal: 20 },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 14,
    shadowColor: Colors.accentLink,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 14,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: Colors.surfaceCardBorder,
  },
  avatarOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 44, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  avatarEditBadge: { position: 'absolute', bottom: -2, right: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: '#34C759', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#0a1a10' },
  nameBlock: { alignItems: 'center' },
  name: { fontSize: 22, fontWeight: '800', color: '#fff', marginBottom: 2, letterSpacing: -0.45 },
  email: { fontSize: 13, color: 'rgba(255,255,255,0.4)', marginBottom: 8 },
  badgesRow: { flexDirection: 'row', gap: 8 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  heroBadgeText: { fontSize: 12, fontWeight: '700' },
  heroBadgeSubtext: { fontSize: 11, color: 'rgba(255,255,255,0.35)' },

  // Hero Actions
  heroActions: { flexDirection: 'row', gap: 16, marginTop: 18 },
  heroActionBtn: { alignItems: 'center', gap: 4 },
  heroActionLabel: { fontSize: 11, color: 'rgba(255,255,255,0.5)', fontWeight: '600' },

  // Edit
  editForm: { width: '100%', marginTop: 8 },
  editInput: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: 'rgba(255,255,255,0.06)', color: '#fff', marginBottom: 12 },
  editActions: { flexDirection: 'row', gap: 10 },
  editCancelBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  editCancelText: { color: 'rgba(255,255,255,0.7)', fontSize: 15, fontWeight: '600' },
  editSaveBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center', backgroundColor: '#34C759' },
  editSaveText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  // ── Stats Section ────
  statsSection: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statBox: {
    flex: 1,
    backgroundColor: Colors.surfaceCard,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  statBoxValue: { fontSize: 22, fontWeight: '800', color: '#fff', marginTop: 4 },
  statBoxLabel: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.4)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3 },

  // Attendance
  attendanceCard: {
    backgroundColor: Colors.surfaceCard,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    marginBottom: 12,
  },
  attendanceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  attendanceTitle: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
  attendancePct: { fontSize: 20, fontWeight: '800', color: '#34C759' },
  attendanceBarBg: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  attendanceBarFill: { height: '100%', borderRadius: 3, backgroundColor: '#34C759' },
  attendanceFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  attendanceFooterText: { fontSize: 11, color: 'rgba(255,255,255,0.35)', fontWeight: '500' },

  // Streaks
  streakRow: { flexDirection: 'row', gap: 8 },
  streakCard: {
    flex: 1,
    backgroundColor: Colors.surfaceCard,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  streakCardValue: { fontSize: 20, fontWeight: '800', color: '#fff', marginTop: 4 },
  streakCardLabel: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.4)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3 },

  // ── Achievements ────
  badgeSection: { paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  badgeSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 12 },
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontSize: 13, fontWeight: '600', color: Colors.accentLink },
  badgeScroll: { paddingHorizontal: 16, gap: 12 },
  badgeItem: { alignItems: 'center', width: 68 },
  badgeIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  badgeTitle: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.6)', textAlign: 'center' },

  // ── Rating ────
  ratingSection: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  ratingGrid: { flexDirection: 'row', gap: 8, marginTop: 10 },
  ratingItem: {
    flex: 1,
    backgroundColor: Colors.surfaceCard,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  ratingItemValue: { fontSize: 20, fontWeight: '800', color: '#fff', marginTop: 6 },
  ratingItemLabel: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.4)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3 },

  // ── Sport ────
  sportSection: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  sportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  sportItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.surfaceCard,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  sportItemValue: { fontSize: 22, fontWeight: '800', color: '#34C759' },
  sportItemLabel: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.5)', marginTop: 2, textTransform: 'capitalize' },

  // ── Facilities ────
  facilitiesSection: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  facilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceCard,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  facilityRank: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  facilityRankGold: { backgroundColor: 'rgba(255,215,0,0.2)' },
  facilityRankText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  facilityName: { flex: 1, fontSize: 14, fontWeight: '600', color: '#fff' },
  facilityCount: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.4)' },

  // ── Section Title ────
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#fff' },

  // ── Quick Links ────
  linksSection: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)' },
  linkIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  linkLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: '#fff' },
  linkBadge: { backgroundColor: 'rgba(52,199,89,0.15)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  linkBadgeText: { fontSize: 12, fontWeight: '700', color: '#34C759' },
});
