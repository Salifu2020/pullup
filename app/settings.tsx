import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Switch,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { T, Colors, FontSize, FontWeight } from '../src/styles/typography';
import { mediumHaptic } from '../src/utils/haptics';
import { getSkillLevelLabel, getSkillLevelColor, getSkillLevelIcon } from '../src/services/skillLevel';
import { DEFAULT_REMINDER_MINUTES, REMINDER_MINUTE_OPTIONS } from '../src/constants/reminders';
import { SKILL_LEVEL_OPTIONS } from '../src/constants/skillLevels';
import { PositionSelector } from '../src/components/PositionSelector';
import { isVoiceAssistantAvailable, getVoiceAssistantName } from '../src/services/voiceAssistant';
import { CONTACT } from '../src/constants/contact';
import { AdminColors } from '../src/styles/adminTheme';
import { useSettingsScreen } from '../src/hooks/useSettingsScreen';

export default function SettingsScreen() {
  const {
    authUser,
    isAdmin,
    router,
    loading,
    skillLevel,
    savingSkillLevel,
    reminderMinutes,
    setReminderMinutes,
    savingReminders,
    biometricAvailable,
    biometricEnabled,
    biometricLabel,
    biometricIcon,
    togglingBiometric,
    handleToggleBiometric,
    handleChangePassword,
    handleDeleteAccount,
    handleSignOut,
    saveReminders,
    selectSkillLevel,
    lightHaptic,
  } = useSettingsScreen();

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
          <Text style={styles.sectionTitle}>Account</Text>
        </View>
        <View style={styles.sectionCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{authUser?.email || '—'}</Text>
          </View>
          <View style={styles.separatorRow}><View style={styles.separator} /></View>
          <TouchableOpacity style={styles.menuRow} onPress={handleChangePassword}>
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(52,199,89,0.15)' }]}>
              <Ionicons name="key" size={18} color="#34C759" />
            </View>
            <Text style={styles.menuRowText}>Change Password</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
          </TouchableOpacity>
        </View>

        {/* ── Notifications ──────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Notifications</Text>
        </View>
        <View style={styles.sectionCard}>
          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/notification-preferences')}>
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(255,149,0,0.15)' }]}>
              <Ionicons name="notifications" size={18} color="#FF9500" />
            </View>
            <Text style={styles.menuRowText}>Notification Preferences</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
          </TouchableOpacity>
          <View style={styles.separatorRow}><View style={styles.separator} /></View>

          {/* Run Reminders */}
          <View style={styles.reminderSection}>
            <Text style={styles.reminderLabel}>Run Reminders</Text>
            <Text style={styles.reminderHint}>Get reminded before a game starts.</Text>
            <View style={styles.reminderOptions}>
              {REMINDER_MINUTE_OPTIONS.map((m) => {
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
              onPress={saveReminders}
              disabled={savingReminders}
            >
              {savingReminders ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.smallSaveBtnText}>Save Reminders</Text>}
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Preferences ────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Preferences</Text>
        </View>
        <View style={styles.sectionCard}>
          {/* Skill Level */}
          <Text style={styles.preferenceSectionLabel}>Skill Level</Text>
          <View style={styles.skillLevelGrid}>
            {SKILL_LEVEL_OPTIONS.map((level) => {
              const active = skillLevel === level;
              return (
                <TouchableOpacity
                  key={level}
                  style={[styles.skillOption, active && { borderColor: getSkillLevelColor(level), backgroundColor: getSkillLevelColor(level) + '18' }]}
                  onPress={() => selectSkillLevel(level)}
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

          <View style={styles.separatorRow}><View style={styles.separator} /></View>

          {/* Positions */}
          {authUser && (
            <View style={styles.positionsContainer}>
              <PositionSelector userId={authUser.id} />
            </View>
          )}

          <View style={styles.separatorRow}><View style={styles.separator} /></View>

          {/* Voice Assistant */}
          {isVoiceAssistantAvailable() && (
            <>
              <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/voice-shortcuts')}>
                <View style={[styles.iconSquare, { backgroundColor: 'rgba(175,82,222,0.15)' }]}>
                  <Ionicons name="mic" size={18} color="#AF52DE" />
                </View>
                <Text style={styles.menuRowText}>{getVoiceAssistantName()} Shortcuts</Text>
                <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
              </TouchableOpacity>
              <View style={styles.separatorRow}><View style={styles.separator} /></View>
            </>
          )}
        </View>

        {/* ── Security ───────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Security</Text>
        </View>
        <View style={styles.sectionCard}>
          {/* Biometric Toggle */}
          {biometricAvailable && (
            <>
              <View style={styles.switchRow}>
                <View style={styles.switchRowLeft}>
                  <View style={[styles.iconSquare, { backgroundColor: 'rgba(90,200,250,0.15)' }]}>
                    <Ionicons name={biometricIcon as any} size={18} color="#5ac8fa" />
                  </View>
                  <View style={styles.switchRowTextContainer}>
                    <Text style={styles.switchRowLabel}>{biometricLabel} Login</Text>
                    <Text style={styles.switchRowHint}>Sign in quickly with {biometricLabel.toLowerCase()}</Text>
                  </View>
                </View>
                <Switch
                  value={biometricEnabled}
                  onValueChange={(val) => {
                    lightHaptic();
                    handleToggleBiometric(val);
                  }}
                  trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(52,199,89,0.5)' }}
                  thumbColor={biometricEnabled ? '#34C759' : '#ccc'}
                  disabled={togglingBiometric}
                />
              </View>
              <View style={styles.separatorRow}><View style={styles.separator} /></View>
            </>
          )}

          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/community-guidelines')}>
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
              <Ionicons name="people" size={18} color={Colors.textPrimary} />
            </View>
            <Text style={styles.menuRowText}>Community Guidelines</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
          </TouchableOpacity>
          <View style={styles.separatorRow}><View style={styles.separator} /></View>
          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/privacy-policy')}>
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
              <Ionicons name="lock-closed" size={18} color={Colors.textPrimary} />
            </View>
            <Text style={styles.menuRowText}>Privacy Policy</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
          </TouchableOpacity>
          <View style={styles.separatorRow}><View style={styles.separator} /></View>
          <TouchableOpacity style={styles.menuRow} onPress={() => router.push('/terms-of-service')}>
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
              <Ionicons name="document-text" size={18} color={Colors.textPrimary} />
            </View>
            <Text style={styles.menuRowText}>Terms of Service</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
          </TouchableOpacity>
        </View>

        {/* ── Support & Social ──────────────────── */}
        <View style={styles.sectionHeaderRow}>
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
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
              <Ionicons name="mail" size={18} color={Colors.textPrimary} />
            </View>
            <View style={styles.contactInfo}>
              <Text style={styles.menuRowText}>Contact Us</Text>
              <Text style={styles.contactSubtext}>{CONTACT.email}</Text>
            </View>
            <Ionicons name="open-outline" size={18} color={Colors.textFaint} />
          </TouchableOpacity>
          <View style={styles.separatorRow}><View style={styles.separator} /></View>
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
              <Text style={styles.sectionTitle}>Mode switch</Text>
            </View>
            <TouchableOpacity
              style={styles.modeSwitchCard}
              onPress={() => router.push('/admin/dashboard')}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Enter staff tools"
            >
              <View style={styles.modeSwitchTop}>
                <View style={styles.modeShield}>
                  <Ionicons name="shield-checkmark" size={22} color={AdminColors.accentStrong} />
                </View>
                <View style={styles.modeCopy}>
                  <Text style={styles.adminMenuTitle}>Enter staff tools</Text>
                  <Text style={styles.adminRowSub}>Switch from player mode to operations</Text>
                </View>
                <Ionicons name="swap-horizontal" size={20} color={AdminColors.accentStrong} />
              </View>
              <View style={styles.modeMetaRow}>
                <Text style={styles.modeMeta}>Moderation</Text>
                <Text style={styles.modeMeta}>Facilities</Text>
                <Text style={styles.modeMeta}>Runs</Text>
                <Text style={styles.modeMeta}>Templates</Text>
              </View>
            </TouchableOpacity>
          </>
        )}

        {/* ── Danger Zone ────────────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: '#FF3B30' }]}>Danger Zone</Text>
        </View>
        <View style={styles.sectionCard}>
          <TouchableOpacity style={styles.menuRow} onPress={handleDeleteAccount}>
            <View style={[styles.iconSquare, { backgroundColor: 'rgba(255,59,48,0.15)' }]}>
              <Ionicons name="trash" size={18} color="#FF3B30" />
            </View>
            <Text style={[styles.menuRowText, { color: '#FF3B30' }]}>Delete Account</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.textFaint} />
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
  container: { flex: 1, backgroundColor: Colors.bg },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg },
  content: { flex: 1 },
  contentContainer: { paddingHorizontal: 16, paddingBottom: 40 },

  // Section Headers
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 32, marginBottom: 8, paddingHorizontal: 4 },
  sectionTitle: { ...T.sectionHeaderMuted },
  adminMenuTitle: { ...T.bodyStrong, color: AdminColors.accentStrong },
  adminRowSub: { ...T.caption, color: AdminColors.textMuted, marginTop: 2 },
  modeSwitchCard: {
    backgroundColor: AdminColors.surface,
    borderWidth: 1,
    borderColor: AdminColors.border,
    borderRadius: 16,
    padding: 14,
  },
  modeSwitchTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modeShield: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AdminColors.accentSoft,
    borderWidth: 1,
    borderColor: AdminColors.border,
  },
  modeCopy: {
    flex: 1,
  },
  modeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: AdminColors.borderMuted,
  },
  modeMeta: {
    ...T.caption,
    color: AdminColors.accentStrong,
    backgroundColor: AdminColors.accentSoft,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  // Section Cards
  sectionCard: {
    backgroundColor: Colors.bgCard, borderRadius: 20, overflow: 'hidden',
    borderWidth: 1, borderColor: Colors.border,
  },

  // Info Row (static)
  infoRow: { flexDirection: 'column', paddingHorizontal: 16, paddingVertical: 16, gap: 4 },
  infoLabel: { ...T.caption, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  infoValue: { ...T.bodyStrong },

  // Menu Row (tappable)
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 14 },
  menuRowText: { flex: 1, ...T.bodyStrong },
  contactInfo: { flex: 1 },
  contactSubtext: { ...T.caption, marginTop: 2 },
  socialRow: { paddingHorizontal: 16, paddingVertical: 16 },
  socialLabel: { ...T.body, color: Colors.textSecondary, marginBottom: 12 },
  socialButtons: { flexDirection: 'row', gap: 12 },
  socialButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconSquare: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  // Switch Row
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  switchRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 },
  switchRowTextContainer: { flex: 1 },
  switchRowLabel: { ...T.bodyStrong },
  switchRowHint: { ...T.caption, marginTop: 2 },

  // Separator
  separatorRow: { paddingLeft: 64 }, // Indent separator under icons like iOS Core Settings
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },

  // Reminders
  reminderSection: { paddingHorizontal: 16, paddingVertical: 16 },
  reminderLabel: { ...T.bodyStrong, marginBottom: 4 },
  reminderHint: { ...T.caption, marginBottom: 16 },
  reminderOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  reminderChip: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  reminderChipActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  reminderChipText: { ...T.bodySmall },
  reminderChipTextActive: { color: Colors.textPrimary },
  smallSaveBtn: { backgroundColor: Colors.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  smallSaveBtnText: { ...T.buttonSmall, color: Colors.textPrimary },

  // Skill Level
  preferenceSectionLabel: { ...T.bodyStrong, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 },
  skillLevelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  skillOption: {
    flex: 1, minWidth: '40%', flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 12, borderRadius: 14,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(255,255,255,0.04)',
  },
  skillOptionText: { ...T.bodySmall },

  // Positions
  positionsContainer: { paddingHorizontal: 16, paddingVertical: 12 },

  // Sign Out
  signOutButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: 24, padding: 16, backgroundColor: Colors.bgCard, borderRadius: 20, borderWidth: 1, borderColor: Colors.border,
  },
  signOutText: { ...T.button, color: Colors.error },

  // Version
  versionText: { ...T.caption, textAlign: 'center', marginTop: 16, marginBottom: 8 },
}); 
