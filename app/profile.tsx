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
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { supabase } from '../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { User, SkillLevel } from '../src/types';
import { requestImagePermissions, uploadProfilePicture } from '../src/services/imageUpload';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import { updateSkillLevel, getSkillLevelLabel, getSkillLevelColor, getSkillLevelIcon } from '../src/services/skillLevel';
import { getUserStatistics, UserStatistics, formatHour } from '../src/services/userStatistics';
import { getFriendsCount } from '../src/services/userConnections';
import { getPlayerRatingSummary, PlayerRatingSummary } from '../src/services/playerRatings';
import { getUserReminderMinutes, updateUserReminderMinutes, DEFAULT_REMINDER_MINUTES } from '../src/services/runReminders';
import { ShareSheet } from '../src/components/ShareSheet';
import { generateStatsShareContent, ShareContent } from '../src/services/socialShare';
import { PositionSelector } from '../src/components/PositionSelector';
import { getVoiceAssistantName, isVoiceAssistantAvailable } from '../src/services/voiceAssistant';

export default function ProfileScreen() {
  const { user: authUser, signOut } = useAuth();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [savingSkillLevel, setSavingSkillLevel] = useState(false);
  const [stats, setStats] = useState<UserStatistics>({
    totalRuns: 0,
    upcomingRuns: 0,
    pastRuns: 0,
    completedRuns: 0,
    cancelledRuns: 0,
    checkIns: 0,
    attendanceRate: 0,
    favoriteFacilities: [],
    sportTypeStats: [],
    mostPlayedTimes: [],
    currentStreak: 0,
    longestStreak: 0,
    totalWeeksPlayed: 0,
    averageRunsPerWeek: 0,
  });
  const [friendsCount, setFriendsCount] = useState(0);
  const [reminderMinutes, setReminderMinutes] = useState<number[]>(DEFAULT_REMINDER_MINUTES);
  const [savingReminders, setSavingReminders] = useState(false);
  const [ratingSummary, setRatingSummary] = useState<PlayerRatingSummary>({
    averageOverall: 0,
    totalRatings: 0,
    averageSportsmanship: 0,
    averageSkill: 0,
    averagePunctuality: 0,
  });
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [shareContent, setShareContent] = useState<ShareContent | null>(null);

  useEffect(() => {
    if (authUser) {
      fetchUserProfile();
      fetchStats();
      fetchFriendsCount();
      fetchRatingSummary();
      fetchReminderMinutes();
    }
  }, [authUser]);

  const fetchFriendsCount = async () => {
    if (!authUser) return;
    try {
      const count = await getFriendsCount(authUser.id);
      setFriendsCount(count);
    } catch (error: any) {
      console.error('Error fetching friends count:', error);
    }
  };

  const fetchRatingSummary = async () => {
    if (!authUser) return;
    try {
      const summary = await getPlayerRatingSummary(authUser.id);
      setRatingSummary(summary);
    } catch (error: any) {
      console.error('Error fetching rating summary:', error);
    }
  };

  const fetchReminderMinutes = async () => {
    if (!authUser) return;
    try {
      const mins = await getUserReminderMinutes(authUser.id);
      setReminderMinutes(mins);
    } catch (error: any) {
      console.error('Error fetching reminder minutes:', error);
    }
  };

  const fetchUserProfile = async () => {
    if (!authUser) return;

    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', authUser.id)
        .single();

      if (error) throw error;
      setUser(data as User);
      setName(data.name || '');
      setSkillLevel(data.skill_level || null);
      // Note: avatar_url is included in the data
    } catch (error: any) {
      console.error('Error fetching user profile:', error);
      Alert.alert('Error', 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    if (!authUser) return;

    try {
      const statistics = await getUserStatistics(authUser.id);
      setStats(statistics);
    } catch (error: any) {
      console.error('Error fetching stats:', error);
    }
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
      Alert.alert('Success', 'Profile updated');
    } catch (error: any) {
      console.error('Error updating profile:', error);
      Alert.alert('Error', 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handlePickAvatar = async () => {
    if (!authUser) return;
    
    mediumHaptic();
    
    // Request permissions
    const hasPermission = await requestImagePermissions();
    if (!hasPermission) return;
    
    // Pick image with square aspect ratio for profile pictures
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      aspect: [1, 1], // Square for profile pictures
      quality: 0.8,
    });
    
    if (result.canceled || !result.assets[0]) {
      return;
    }
    
    const imageUri = result.assets[0].uri;
    if (!imageUri) return;

    setUploadingAvatar(true);
    try {
      const avatarUrl = await uploadProfilePicture(imageUri, authUser.id);
      if (avatarUrl) {
        // Update user profile with new avatar URL
        const { error } = await supabase
          .from('users')
          .update({ avatar_url: avatarUrl })
          .eq('id', authUser.id);

        if (error) throw error;

        setUser({ ...user!, avatar_url: avatarUrl });
        successHaptic();
        Alert.alert('Success', 'Profile picture updated');
      }
    } catch (error: any) {
      console.error('Error updating avatar:', error);
      Alert.alert('Error', 'Failed to update profile picture');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSignOut = async () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const handleShareStats = (highlightStat?: 'runs' | 'streak' | 'attendance' | 'checkIns') => {
    if (!user) return;
    mediumHaptic();
    
    const content = generateStatsShareContent({
      user,
      stats,
      highlightStat,
    });
    
    setShareContent(content);
    setShowShareSheet(true);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        {!editing && (
          <TouchableOpacity onPress={() => setEditing(true)} style={styles.editButton}>
            <Ionicons name="pencil" size={20} color="#007AFF" />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.content}>
        {/* Profile Section */}
        <View style={styles.profileSection}>
          <View style={styles.avatarContainer}>
            <TouchableOpacity
              style={styles.avatarWrapper}
              onPress={handlePickAvatar}
              disabled={uploadingAvatar}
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
                  <Ionicons name="person" size={48} color="#666" />
                </View>
              )}
              {uploadingAvatar ? (
                <View style={styles.avatarOverlay}>
                  <ActivityIndicator color="#fff" />
                </View>
              ) : (
                <View style={styles.avatarEditBadge}>
                  <Ionicons name="camera" size={16} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          </View>

          {editing ? (
            <View style={styles.editForm}>
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                autoFocus
              />
              <View style={styles.editActions}>
                <TouchableOpacity
                  style={[styles.button, styles.cancelButton]}
                  onPress={() => {
                    setName(user?.name || '');
                    setEditing(false);
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, styles.saveButton]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              <Text style={styles.name}>{user?.name || 'No name set'}</Text>
              <Text style={styles.email}>{user?.email || ''}</Text>
            </>
          )}
        </View>

        {/* Skill Level Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Skill Level</Text>
          <View style={styles.skillLevelContainer}>
            {skillLevel ? (
              <View style={[styles.skillBadge, { backgroundColor: getSkillLevelColor(skillLevel) + '20' }]}>
                <Ionicons name={getSkillLevelIcon(skillLevel) as any} size={16} color={getSkillLevelColor(skillLevel)} />
                <Text style={[styles.skillBadgeText, { color: getSkillLevelColor(skillLevel) }]}>
                  {getSkillLevelLabel(skillLevel)}
                </Text>
              </View>
            ) : (
              <Text style={styles.noSkillLevelText}>Not set</Text>
            )}
            <View style={styles.skillLevelOptions}>
              {(['beginner', 'intermediate', 'advanced', 'pro'] as SkillLevel[]).map((level) => (
                <TouchableOpacity
                  key={level}
                  style={[
                    styles.skillLevelOption,
                    skillLevel === level && styles.skillLevelOptionActive,
                    { borderColor: getSkillLevelColor(level) },
                  ]}
                  onPress={async () => {
                    if (skillLevel === level) return;
                    setSavingSkillLevel(true);
                    mediumHaptic();
                    try {
                      await updateSkillLevel(authUser!.id, level);
                      setSkillLevel(level);
                      setUser({ ...user!, skill_level: level });
                      successHaptic();
                    } catch (error: any) {
                      console.error('Error updating skill level:', error);
                      Alert.alert('Error', 'Failed to update skill level');
                    } finally {
                      setSavingSkillLevel(false);
                    }
                  }}
                  disabled={savingSkillLevel}
                >
                  <Ionicons
                    name={getSkillLevelIcon(level) as any}
                    size={20}
                    color={skillLevel === level ? getSkillLevelColor(level) : '#999'}
                  />
                  <Text
                    style={[
                      styles.skillLevelOptionText,
                      skillLevel === level && { color: getSkillLevelColor(level), fontWeight: '700' },
                    ]}
                  >
                    {getSkillLevelLabel(level)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* Preferred Positions */}
        {authUser && (
          <View style={styles.section}>
            <PositionSelector userId={authUser.id} />
          </View>
        )}

        {/* Run Reminders */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Run Reminders</Text>
          <Text style={styles.reminderHint}>
            Choose when you want reminders before a game starts.
          </Text>
          <View style={styles.reminderOptions}>
            {[60, 30, 15, 10, 5].map((m) => {
              const selected = reminderMinutes.includes(m);
              return (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.reminderChip,
                    selected && styles.reminderChipActive,
                  ]}
                  onPress={() => {
                    mediumHaptic();
                    setReminderMinutes((prev) => {
                      const next = new Set(prev);
                      if (next.has(m)) next.delete(m);
                      else next.add(m);
                      const arr = Array.from(next);
                      arr.sort((a, b) => b - a);
                      return arr.length ? arr : DEFAULT_REMINDER_MINUTES;
                    });
                  }}
                >
                  <Ionicons
                    name="notifications-outline"
                    size={16}
                    color={selected ? '#fff' : '#999'}
                  />
                  <Text style={[styles.reminderChipText, selected && styles.reminderChipTextActive]}>
                    {`${m}m`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity
            style={styles.reminderSaveButton}
            onPress={async () => {
              if (!authUser) return;
              setSavingReminders(true);
              try {
                await updateUserReminderMinutes(authUser.id, reminderMinutes);
                successHaptic();
                Alert.alert('Saved', 'Your reminder settings were updated.');
              } catch (error: any) {
                console.error('Error saving reminders:', error);
                Alert.alert('Error', 'Failed to save reminder settings.');
              } finally {
                setSavingReminders(false);
              }
            }}
            disabled={savingReminders}
          >
            {savingReminders ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.reminderSaveText}>Save Reminder Settings</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Statistics Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleInline}>Statistics</Text>
            <TouchableOpacity
              style={styles.shareStatsButton}
              onPress={() => handleShareStats('runs')}
            >
              <Ionicons name="share-outline" size={18} color="#007AFF" />
              <Text style={styles.shareStatsButtonText}>Share</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.totalRuns}</Text>
              <Text style={styles.statLabel}>Total Runs</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.upcomingRuns}</Text>
              <Text style={styles.statLabel}>Upcoming</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.pastRuns}</Text>
              <Text style={styles.statLabel}>Past</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.checkIns}</Text>
              <Text style={styles.statLabel}>Check-ins</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.attendanceRate}%</Text>
              <Text style={styles.statLabel}>Attendance</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{stats.currentStreak}</Text>
              <Text style={styles.statLabel}>Week Streak</Text>
            </View>
          </View>

          {/* Player Rating Summary */}
          <View style={styles.subSection}>
            <Text style={styles.subSectionTitle}>Player Rating</Text>
            <View style={styles.ratingSummaryCard}>
              <View style={styles.ratingSummaryHeader}>
                <Ionicons name="star" size={18} color="#FFD700" />
                <Text style={styles.ratingSummaryValue}>
                  {ratingSummary.totalRatings > 0 ? ratingSummary.averageOverall.toFixed(1) : '—'}
                </Text>
                <Text style={styles.ratingSummaryLabel}>
                  {ratingSummary.totalRatings > 0
                    ? `${ratingSummary.totalRatings} ratings`
                    : 'No ratings yet'}
                </Text>
              </View>
              <View style={styles.ratingSummaryDetails}>
                <View style={styles.ratingDetailItem}>
                  <Text style={styles.ratingDetailLabel}>Sportsmanship</Text>
                  <Text style={styles.ratingDetailValue}>
                    {ratingSummary.averageSportsmanship > 0 ? ratingSummary.averageSportsmanship.toFixed(1) : '—'}
                  </Text>
                </View>
                <View style={styles.ratingDetailItem}>
                  <Text style={styles.ratingDetailLabel}>Skill</Text>
                  <Text style={styles.ratingDetailValue}>
                    {ratingSummary.averageSkill > 0 ? ratingSummary.averageSkill.toFixed(1) : '—'}
                  </Text>
                </View>
                <View style={styles.ratingDetailItem}>
                  <Text style={styles.ratingDetailLabel}>Punctuality</Text>
                  <Text style={styles.ratingDetailValue}>
                    {ratingSummary.averagePunctuality > 0 ? ratingSummary.averagePunctuality.toFixed(1) : '—'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Streaks */}
          {(stats.currentStreak > 0 || stats.longestStreak > 0) && (
            <View style={styles.streakContainer}>
              <View style={styles.streakItem}>
                <Ionicons name="flame" size={20} color="#FF9500" />
                <View style={styles.streakInfo}>
                  <Text style={styles.streakLabel}>Current Streak</Text>
                  <Text style={styles.streakValue}>{`${stats.currentStreak} weeks`}</Text>
                </View>
              </View>
              <View style={styles.streakItem}>
                <Ionicons name="trophy" size={20} color="#FFD700" />
                <View style={styles.streakInfo}>
                  <Text style={styles.streakLabel}>Longest Streak</Text>
                  <Text style={styles.streakValue}>{`${stats.longestStreak} weeks`}</Text>
                </View>
              </View>
            </View>
          )}

          {/* Sport Type Stats */}
          {stats.sportTypeStats.length > 0 && (
            <View style={styles.subSection}>
              <Text style={styles.subSectionTitle}>By Sport</Text>
              <View style={styles.sportStatsContainer}>
                {stats.sportTypeStats.slice(0, 4).map((sport) => (
                  <View key={sport.sportType} style={styles.sportStatItem}>
                    <Text style={styles.sportStatValue}>{sport.count}</Text>
                    <Text style={styles.sportStatLabel}>{sport.sportType}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Favorite Facilities */}
          {stats.favoriteFacilities.length > 0 && (
            <View style={styles.subSection}>
              <Text style={styles.subSectionTitle}>Favorite Facilities</Text>
              {stats.favoriteFacilities.slice(0, 3).map((item, index) => (
                <View key={item.facility.id} style={styles.favoriteFacilityItem}>
                  <View style={styles.favoriteFacilityRank}>
                    <Text style={styles.favoriteFacilityRankText}>#{index + 1}</Text>
                  </View>
                  <View style={styles.favoriteFacilityInfo}>
                    <Text style={styles.favoriteFacilityName}>{item.facility.name}</Text>
                    <Text style={styles.favoriteFacilityCount}>{`${item.count} runs`}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Most Played Times */}
          {stats.mostPlayedTimes.length > 0 && (
            <View style={styles.subSection}>
              <Text style={styles.subSectionTitle}>Most Played Times</Text>
              <View style={styles.timeStatsContainer}>
                {stats.mostPlayedTimes.map((time) => (
                  <View key={time.hour} style={styles.timeStatItem}>
                    <Ionicons name="time-outline" size={16} color="#5ac8fa" />
                    <Text style={styles.timeStatText}>
                      {`${formatHour(time.hour)} (${time.count})`}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/bookings')}
          >
            <Ionicons name="calendar" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>My Bookings</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/favorites')}
          >
            <Ionicons name="heart" size={24} color="#FF3B30" />
            <Text style={styles.actionButtonText}>Favorites</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/friends')}
          >
            <Ionicons name="people" size={24} color="#007AFF" />
            <View style={styles.actionButtonTextContainer}>
              <Text style={styles.actionButtonText}>Friends</Text>
              {friendsCount > 0 && (
                <Text style={styles.actionButtonSubtext}>{`${friendsCount} friend${friendsCount !== 1 ? 's' : ''}`}</Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/run-history')}
          >
            <Ionicons name="time" size={24} color="#5ac8fa" />
            <Text style={styles.actionButtonText}>Run History</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/leagues')}
          >
            <Ionicons name="trophy" size={24} color="#FFD700" />
            <Text style={styles.actionButtonText}>Leagues</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/referrals')}
          >
            <Ionicons name="gift" size={24} color="#667eea" />
            <Text style={styles.actionButtonText}>Invite Friends</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/community-guidelines')}
          >
            <Ionicons name="shield-checkmark" size={24} color="#34C759" />
            <Text style={styles.actionButtonText}>Community Guidelines</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          {isVoiceAssistantAvailable() && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => router.push('/voice-shortcuts')}
            >
              <Ionicons name="mic" size={24} color="#AF52DE" />
              <Text style={styles.actionButtonText}>{getVoiceAssistantName()} Shortcuts</Text>
              <Ionicons name="chevron-forward" size={20} color="#999" />
            </TouchableOpacity>
          )}
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Share Stats Sheet */}
      {shareContent && (
        <ShareSheet
          visible={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          content={shareContent}
          title="Share Your Stats"
          onShareComplete={(platform, success) => {
            if (success) {
              console.log(`Shared stats to ${platform}`);
            }
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingTop: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
  },
  editButton: {
    padding: 4,
  },
  content: {
    flex: 1,
  },
  profileSection: {
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 50,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#fff',
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#000',
  },
  email: {
    fontSize: 16,
    color: '#666',
  },
  editForm: {
    width: '100%',
    marginTop: 16,
  },
  label: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
  },
  editActions: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f0f0f0',
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: '#007AFF',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#000',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionTitleInline: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  shareStatsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#007AFF15',
    borderRadius: 20,
  },
  shareStatsButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
  },
  reminderHint: {
    fontSize: 13,
    color: '#666',
    marginTop: -8,
    marginBottom: 12,
  },
  reminderOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  reminderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#eee',
    backgroundColor: '#f8f8f8',
  },
  reminderChipActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  reminderChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#666',
  },
  reminderChipTextActive: {
    color: '#fff',
  },
  reminderSaveButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  reminderSaveText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8f8f8',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    gap: 12,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  actionButtonTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  actionButtonSubtext: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  signOutButton: {
    margin: 16,
    padding: 16,
    backgroundColor: '#FF3B30',
    borderRadius: 12,
    alignItems: 'center',
  },
  signOutText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  skillLevelContainer: {
    gap: 16,
  },
  skillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  skillBadgeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  noSkillLevelText: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
  },
  skillLevelOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  skillLevelOption: {
    flex: 1,
    minWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: '#f8f8f8',
    gap: 8,
  },
  skillLevelOptionActive: {
    backgroundColor: '#fff',
  },
  skillLevelOptionText: {
    fontSize: 14,
    color: '#666',
  },
  streakContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  streakItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    padding: 12,
    borderRadius: 12,
    gap: 10,
  },
  streakInfo: {
    flex: 1,
  },
  streakLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  streakValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  subSection: {
    marginTop: 20,
  },
  subSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 12,
  },
  ratingSummaryCard: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
  },
  ratingSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  ratingSummaryValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#000',
  },
  ratingSummaryLabel: {
    fontSize: 14,
    color: '#666',
  },
  ratingSummaryDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ratingDetailItem: {
    flex: 1,
    alignItems: 'center',
  },
  ratingDetailLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  ratingDetailValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  sportStatsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  sportStatItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8f8f8',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  sportStatValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  sportStatLabel: {
    fontSize: 12,
    color: '#666',
    textTransform: 'capitalize',
  },
  favoriteFacilityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    gap: 12,
  },
  favoriteFacilityRank: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteFacilityRankText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  favoriteFacilityInfo: {
    flex: 1,
  },
  favoriteFacilityName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
    marginBottom: 2,
  },
  favoriteFacilityCount: {
    fontSize: 12,
    color: '#666',
  },
  timeStatsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  timeStatText: {
    fontSize: 14,
    color: '#000',
    fontWeight: '600',
  },
});
