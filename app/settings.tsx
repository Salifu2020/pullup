import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Switch,
  Platform,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { supabase } from '../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';
import { SkillLevel } from '../src/types';
import { updateSkillLevel, getSkillLevelLabel, getSkillLevelColor, getSkillLevelIcon } from '../src/services/skillLevel';
import { getUserReminderMinutes, updateUserReminderMinutes, DEFAULT_REMINDER_MINUTES } from '../src/services/runReminders';
import { PositionSelector } from '../src/components/PositionSelector';
import {
  isBiometricAvailable,
  isBiometricLoginEnabled,
  clearBiometricCredentials,
  getBiometricLabel,
  getBiometricIcon,
} from '../src/services/biometricAuth';
import { isVoiceAssistantAvailable, getVoiceAssistantName } from '../src/services/voiceAssistant';
import { CONTACT } from '../src/constants/contact';

export default function SettingsScreen() {
  const { user: authUser, signOut, isAdmin } = useAuth();
  const router = useRouter();

  // Skill level
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [savingSkillLevel, setSavingSkillLevel] = useState(false);

  // Reminders
  const [reminderMinutes, setReminderMinutes] = useState<number[]>(DEFAULT_REMINDER_MINUTES);
  const [savingReminders, setSavingReminders] = useState(false);

  // Biometrics
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometrics');
  const [biometricIcon, setBiometricIcon] = useState('finger-print-outline');
  const [togglingBiometric, setTogglingBiometric] = useState(false);

  // Loading
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authUser) {
      Promise.all([fetchProfile(), fetchReminders(), fetchBiometrics()]).finally(() => setLoading(false));
    }
  }, [authUser]);

  const fetchProfile = async () => {
    if (!authUser) return;
    try {
      const { data } = await supabase.from('users').select('skill_level').eq('id', authUser.id).single();
      if (data?.skill_level) setSkillLevel(data.skill_level);
    } catch {}
  };

  const fetchReminders = async () => {
    if (!authUser) return;
    try {
      const mins = await getUserReminderMinutes(authUser.id);
      setReminderMinutes(mins);
    } catch {}
  };

  const fetchBiometrics = async () => {
    try {
      const available = await isBiometricAvailable();
      setBiometricAvailable(available);
      if (available) {
        const enabled = await isBiometricLoginEnabled();
        setBiometricEnabled(enabled);
        const label = await getBiometricLabel();
        setBiometricLabel(label);
        const icon = await getBiometricIcon();
        setBiometricIcon(icon);
      }
    } catch {}
  };

  const handleToggleBiometric = async (value: boolean) => {
    if (!value) {
      // Disabling — confirm, then clear
      Alert.alert(
        `Disable ${biometricLabel}?`,
        'You will need to enter your email and password to log in next time.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Disable',
            style: 'destructive',
            onPress: async () => {
              setTogglingBiometric(true);
              try {
                await clearBiometricCredentials();
                setBiometricEnabled(false);
                successHaptic();
              } catch {
                Alert.alert('Error', `Failed to disable ${biometricLabel}`);
              } finally {
                setTogglingBiometric(false);
              }
            },
          },
        ]
      );
    } else {
      // Enabling — need to re-authenticate with password to save credentials
      Alert.alert(
        `Enable ${biometricLabel}`,
        'To enable biometric login, please sign out and log back in with your email and password. You will be prompted to save biometrics during login.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleChangePassword = () => {
    Alert.alert(
      'Change Password',
      'We will send a password reset link to your email address.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send Reset Link',
          onPress: async () => {
            if (!authUser?.email) return;
            try {
              const { error } = await supabase.auth.resetPasswordForEmail(authUser.email);
              if (error) throw error;
              successHaptic();
              Alert.alert('Email Sent', 'Check your inbox for the password reset link.');
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Failed to send reset email.');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This action is permanent and cannot be undone. All your data, runs, messages, and achievements will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete My Account',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Are you absolutely sure?',
              'Type DELETE to confirm. This cannot be reversed.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Yes, Delete Everything',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      // Delete user profile data
                      if (authUser) {
                        await supabase.from('users').delete().eq('id', authUser.id);
                      }
                      await signOut();
                      router.replace('/(auth)/login');
                    } catch (e: any) {
                      Alert.alert('Error', e.message || 'Failed to delete account. Please contact support.');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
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

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <ScreenHeader title="Settings" />

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {/* ── Account ─────────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="person-circle-outline" size={20} color="#34C759" />
          <Text style={styles.sectionTitle}>Account</Text>
        </View>
        <View style={styles.sectionCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{authUser?.email || '—'}</Text>
          </View>
          <View style={styles.separator} />
          <TouchableOpacity style={styles.menuRow} onPress={handleChangePassword}>
            <Ionicons name="key-outline" size={20} color="rgba(255,255,255,0.7)" />
            <Text style={styles.menuRowText}>Change Password</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
        </View>

        {/* ── Notifications ──────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="notifications-outline" size={20} color="#FF9500" />
          <Text style={styles.sectionTitle}>Notifications</Text>
        </View>
        <View style={styles.sectionCard}>
          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/notification-preferences')}>
            <Ionicons name="options-outline" size={20} color="rgba(255,255,255,0.7)" />
            <Text style={styles.menuRowText}>Notification Preferences</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
          <View style={styles.separator} />

          {/* Run Reminders */}
          <View style={styles.reminderSection}>
            <Text style={styles.reminderLabel}>Run Reminders</Text>
            <Text style={styles.reminderHint}>Get reminded before a game starts.</Text>
            <View style={styles.reminderOptions}>
              {[60, 30, 15, 10, 5].map((m) => {
                const selected = reminderMinutes.includes(m);
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.reminderChip, selected && styles.reminderChipActive]}
                    onPress={() => {
                      mediumHaptic();
                      setReminderMinutes((prev) => {
                        const next = new Set(prev);
                        if (next.has(m)) next.delete(m); else next.add(m);
                        const arr = Array.from(next).sort((a, b) => b - a);
                        return arr.length ? arr : DEFAULT_REMINDER_MINUTES;
                      });
                    }}
                  >
                    <Text style={[styles.reminderChipText, selected && styles.reminderChipTextActive]}>
                      {m >= 60 ? '1h' : `${m}m`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity
              style={styles.smallSaveBtn}
              onPress={async () => {
                if (!authUser) return;
                setSavingReminders(true);
                try {
                  await updateUserReminderMinutes(authUser.id, reminderMinutes);
                  successHaptic();
                  Alert.alert('Saved', 'Reminder settings updated.');
                } catch {
                  Alert.alert('Error', 'Failed to save reminder settings.');
                } finally {
                  setSavingReminders(false);
                }
              }}
              disabled={savingReminders}
            >
              {savingReminders ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.smallSaveBtnText}>Save Reminders</Text>}
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Preferences ────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="color-palette-outline" size={20} color="#AF52DE" />
          <Text style={styles.sectionTitle}>Preferences</Text>
        </View>
        <View style={styles.sectionCard}>
          {/* Skill Level */}
          <Text style={styles.preferenceSectionLabel}>Skill Level</Text>
          <View style={styles.skillLevelGrid}>
            {(['beginner', 'intermediate', 'advanced', 'pro'] as SkillLevel[]).map((level) => {
              const active = skillLevel === level;
              return (
                <TouchableOpacity
                  key={level}
                  style={[styles.skillOption, active && { borderColor: getSkillLevelColor(level), backgroundColor: getSkillLevelColor(level) + '18' }]}
                  onPress={async () => {
                    if (skillLevel === level) return;
                    setSavingSkillLevel(true);
                    mediumHaptic();
                    try {
                      await updateSkillLevel(authUser!.id, level);
                      setSkillLevel(level);
                      successHaptic();
                    } catch {
                      Alert.alert('Error', 'Failed to update skill level');
                    } finally {
                      setSavingSkillLevel(false);
                    }
                  }}
                  disabled={savingSkillLevel}
                >
                  <Ionicons name={getSkillLevelIcon(level) as any} size={18} color={active ? getSkillLevelColor(level) : 'rgba(255,255,255,0.4)'} />
                  <Text style={[styles.skillOptionText, active && { color: getSkillLevelColor(level), fontWeight: '700' }]}>
                    {getSkillLevelLabel(level)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.separator} />

          {/* Positions */}
          {authUser && (
            <View style={styles.positionsContainer}>
              <PositionSelector userId={authUser.id} />
            </View>
          )}

          <View style={styles.separator} />

          {/* Voice Assistant */}
          {isVoiceAssistantAvailable() && (
            <>
              <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/voice-shortcuts')}>
                <Ionicons name="mic" size={20} color="#AF52DE" />
                <Text style={styles.menuRowText}>{getVoiceAssistantName()} Shortcuts</Text>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
              </TouchableOpacity>
              <View style={styles.separator} />
            </>
          )}
        </View>

        {/* ── Security ───────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="shield-checkmark-outline" size={20} color="#5ac8fa" />
          <Text style={styles.sectionTitle}>Security</Text>
        </View>
        <View style={styles.sectionCard}>
          {/* Biometric Toggle */}
          {biometricAvailable && (
            <>
              <View style={styles.switchRow}>
                <View style={styles.switchRowLeft}>
                  <Ionicons name={biometricIcon as any} size={20} color="rgba(255,255,255,0.7)" />
                  <View style={styles.switchRowTextContainer}>
                    <Text style={styles.switchRowLabel}>{biometricLabel} Login</Text>
                    <Text style={styles.switchRowHint}>Sign in quickly with {biometricLabel.toLowerCase()}</Text>
                  </View>
                </View>
                <Switch
                  value={biometricEnabled}
                  onValueChange={handleToggleBiometric}
                  trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(52,199,89,0.5)' }}
                  thumbColor={biometricEnabled ? '#34C759' : '#ccc'}
                  disabled={togglingBiometric}
                />
              </View>
              <View style={styles.separator} />
            </>
          )}

          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/community-guidelines')}>
            <Ionicons name="document-text-outline" size={20} color="rgba(255,255,255,0.7)" />
            <Text style={styles.menuRowText}>Community Guidelines</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
          <View style={styles.separator} />
          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/privacy-policy')}>
            <Ionicons name="lock-closed-outline" size={20} color="rgba(255,255,255,0.7)" />
            <Text style={styles.menuRowText}>Privacy Policy</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
          <View style={styles.separator} />
          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/terms-of-service')}>
            <Ionicons name="document-outline" size={20} color="rgba(255,255,255,0.7)" />
            <Text style={styles.menuRowText}>Terms of Service</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
        </View>

        {/* ── Support & Social ──────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="mail-outline" size={20} color="#34C759" />
          <Text style={styles.sectionTitle}>Support & Social</Text>
        </View>
        <View style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() => {
              mediumHaptic();
              Linking.openURL(CONTACT.mailto);
            }}
          >
            <Ionicons name="mail-outline" size={20} color="rgba(255,255,255,0.7)" />
            <View style={styles.contactInfo}>
              <Text style={styles.menuRowText}>Contact Us</Text>
              <Text style={styles.contactSubtext}>{CONTACT.email}</Text>
            </View>
            <Ionicons name="open-outline" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
          <View style={styles.separator} />
          <View style={styles.socialRow}>
            <Text style={styles.socialLabel}>Follow us</Text>
            <View style={styles.socialButtons}>
              {(Object.values(CONTACT.social) as Array<{ label: string; url: string; icon: string }>).map((s) => (
                <TouchableOpacity
                  key={s.label}
                  style={styles.socialButton}
                  onPress={() => {
                    mediumHaptic();
                    Linking.openURL(s.url);
                  }}
                  accessibilityLabel={s.label}
                  accessibilityRole="button"
                >
                  <Ionicons name={s.icon as any} size={22} color="#34C759" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* ── Admin ──────────────────────────────── */}
        {isAdmin && (
          <>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="shield" size={20} color="#FF9500" />
              <Text style={styles.sectionTitle}>Admin</Text>
            </View>
            <View style={styles.sectionCard}>
              <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/admin/dashboard')}>
                <Ionicons name="speedometer-outline" size={20} color="#FF9500" />
                <Text style={[styles.menuRowText, { color: '#FF9500' }]}>Admin Dashboard</Text>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,149,0,0.5)" />
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* ── Danger Zone ────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="warning-outline" size={20} color="#FF3B30" />
          <Text style={[styles.sectionTitle, { color: '#FF3B30' }]}>Danger Zone</Text>
        </View>
        <View style={styles.sectionCard}>
          <TouchableOpacity style={styles.menuRow} onPress={handleDeleteAccount}>
            <Ionicons name="trash-outline" size={20} color="#FF3B30" />
            <Text style={[styles.menuRowText, { color: '#FF3B30' }]}>Delete Account</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,59,48,0.4)" />
          </TouchableOpacity>
        </View>

        {/* ── Sign Out ───────────────────────────── */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <Ionicons name="log-out-outline" size={20} color="#fff" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

        {/* App version */}
        <Text style={styles.versionText}>PullUp v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1a10' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a10' },
  content: { flex: 1 },
  contentContainer: { paddingHorizontal: 16, paddingBottom: 40 },

  // Section Headers
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24, marginBottom: 10, paddingHorizontal: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: 0.5 },

  // Section Cards
  sectionCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },

  // Info Row (static)
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  infoLabel: { fontSize: 15, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  infoValue: { fontSize: 15, color: '#fff', fontWeight: '600' },

  // Menu Row (tappable)
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  menuRowText: { flex: 1, fontSize: 15, color: '#fff', fontWeight: '500' },
  contactInfo: { flex: 1 },
  contactSubtext: { fontSize: 13, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  socialRow: { paddingHorizontal: 16, paddingVertical: 14 },
  socialLabel: { fontSize: 13, color: 'rgba(255,255,255,0.5)', marginBottom: 10 },
  socialButtons: { flexDirection: 'row', gap: 12 },
  socialButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Switch Row
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  switchRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  switchRowTextContainer: { flex: 1 },
  switchRowLabel: { fontSize: 15, color: '#fff', fontWeight: '500' },
  switchRowHint: { fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 2 },

  // Separator
  separator: { height: 1, backgroundColor: 'rgba(255,255,255,0.06)', marginHorizontal: 16 },

  // Reminders
  reminderSection: { paddingHorizontal: 16, paddingVertical: 14 },
  reminderLabel: { fontSize: 15, color: '#fff', fontWeight: '600', marginBottom: 4 },
  reminderHint: { fontSize: 13, color: 'rgba(255,255,255,0.4)', marginBottom: 12 },
  reminderOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  reminderChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  reminderChipActive: { backgroundColor: '#34C759', borderColor: '#34C759' },
  reminderChipText: { fontSize: 14, fontWeight: '700', color: 'rgba(255,255,255,0.6)' },
  reminderChipTextActive: { color: '#fff' },
  smallSaveBtn: { backgroundColor: '#34C759', borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  smallSaveBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Skill Level
  preferenceSectionLabel: { fontSize: 15, fontWeight: '600', color: '#fff', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  skillLevelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 },
  skillOption: {
    flex: 1, minWidth: '40%', flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(255,255,255,0.04)',
  },
  skillOptionText: { fontSize: 13, color: 'rgba(255,255,255,0.6)', fontWeight: '500' },

  // Positions
  positionsContainer: { paddingHorizontal: 16, paddingVertical: 8 },

  // Sign Out
  signOutButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: 24, padding: 16, backgroundColor: '#FF3B30', borderRadius: 14,
  },
  signOutText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Version
  versionText: { textAlign: 'center', color: 'rgba(255,255,255,0.2)', fontSize: 12, marginTop: 16, marginBottom: 8 },
});
