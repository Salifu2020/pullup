import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Switch,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useAuth } from '../src/contexts/AuthContext';
import { mediumHaptic } from '../src/utils/haptics';
import {
  DEFAULT_NOTIFICATION_PREFS as DEFAULT_PREFS,
  NotificationPrefs,
  getNotificationPrefs,
  upsertNotificationPrefs,
} from '../src/services/notificationPreferences';

const PREF_META: { key: keyof NotificationPrefs; label: string; description: string; icon: string; color: string }[] = [
  { key: 'run_starting', label: 'Run Starting Soon', description: 'Get reminded before a run you joined starts', icon: 'time-outline', color: '#5ac8fa' },
  { key: 'friend_hosted_run', label: 'Friend Hosted Nearby', description: 'A friend hosts a run near courts you play or favorite', icon: 'people-outline', color: '#34C759' },
  { key: 'participant_joined', label: 'Spot Opened & New Participants', description: 'When a spot opens on a waitlist run you joined, or someone joins a run you created', icon: 'person-add-outline', color: '#34C759' },
  { key: 'run_cancelled', label: 'Run Cancelled', description: 'A run you joined has been cancelled', icon: 'close-circle-outline', color: '#FF3B30' },
  { key: 'check_in_success', label: 'Check-In Confirmed', description: 'Confirmation when you check in to a run', icon: 'checkmark-circle-outline', color: '#34C759' },
  { key: 'run_full', label: 'Run Full', description: 'A run you were watching is now full', icon: 'lock-closed-outline', color: '#FF9500' },
  { key: 'almost_full', label: 'Almost Full', description: 'A run at a favorited facility is filling up', icon: 'warning-outline', color: '#FF9500' },
  { key: 'comment_reply', label: 'Comment Replies', description: 'Someone replied to your comment', icon: 'chatbubble-ellipses-outline', color: '#5ac8fa' },
  { key: 'weather_alert', label: 'Weather Alerts', description: 'Bad weather expected for an upcoming run', icon: 'rainy-outline', color: '#AF52DE' },
];

export default function NotificationPreferencesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPrefs();
  }, [user?.id]);

  const loadPrefs = async () => {
    if (!user?.id) {
      setPrefs(DEFAULT_PREFS);
      setLoading(false);
      return;
    }
    try {
      const serverPrefs = await getNotificationPrefs(user.id);
      setPrefs(serverPrefs);
    } catch {
      // Use defaults
    } finally {
      setLoading(false);
    }
  };

  const savePrefs = async (updated: NotificationPrefs) => {
    if (!user?.id) return;
    setSaving(true);
    await upsertNotificationPrefs(user.id, updated);
    setSaving(false);
  };

  const togglePref = async (key: keyof NotificationPrefs) => {
    mediumHaptic();
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    await savePrefs(updated);
  };

  const toggleAll = async (value: boolean) => {
    mediumHaptic();
    const updated = Object.keys(DEFAULT_PREFS).reduce((acc, key) => {
      acc[key as keyof NotificationPrefs] = value;
      return acc;
    }, {} as NotificationPrefs);
    setPrefs(updated);
    await savePrefs(updated);
  };

  const allEnabled = Object.values(prefs).every(Boolean);
  const allDisabled = Object.values(prefs).every((v) => !v);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Notification Preferences" />

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {saving ? (
          <Text style={styles.savingText}>Saving…</Text>
        ) : null}
        {/* Master Toggle */}
        <View style={styles.masterToggle}>
          <View style={styles.masterToggleText}>
            <Text style={styles.masterLabel}>
              {allEnabled ? 'All notifications enabled' : allDisabled ? 'All notifications disabled' : 'Some notifications enabled'}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.toggleAllButton, allEnabled && styles.toggleAllButtonActive]}
            onPress={() => toggleAll(!allEnabled)}
          >
            <Text style={[styles.toggleAllText, allEnabled && styles.toggleAllTextActive]}>
              {allEnabled ? 'Disable All' : 'Enable All'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Individual Toggles */}
        {PREF_META.map((item) => (
          <View key={item.key} style={styles.prefRow}>
            <View style={[styles.prefIcon, { backgroundColor: item.color + '20' }]}>
              <Ionicons name={item.icon as any} size={20} color={item.color} />
            </View>
            <View style={styles.prefInfo}>
              <Text style={styles.prefLabel}>{item.label}</Text>
              <Text style={styles.prefDescription}>{item.description}</Text>
            </View>
            <Switch
              value={prefs[item.key]}
              onValueChange={() => togglePref(item.key)}
              trackColor={{ false: 'rgba(255,255,255,0.15)', true: '#34C759' }}
              thumbColor="#fff"
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1a10' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a10' },
  content: { flex: 1 },
  contentContainer: { padding: 16, paddingBottom: 40 },
  savingText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'right',
  },
  masterToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 16,
    marginBottom: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  masterToggleText: { flex: 1, marginRight: 12 },
  masterLabel: { color: '#fff', fontSize: 15, fontWeight: '600' },
  toggleAllButton: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  toggleAllButtonActive: { backgroundColor: 'rgba(255,59,48,0.2)' },
  toggleAllText: { color: '#34C759', fontSize: 13, fontWeight: '700' },
  toggleAllTextActive: { color: '#FF3B30' },
  prefRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  prefIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  prefInfo: { flex: 1, marginRight: 12 },
  prefLabel: { color: '#fff', fontSize: 15, fontWeight: '600', marginBottom: 2 },
  prefDescription: { color: 'rgba(255,255,255,0.5)', fontSize: 13, lineHeight: 18 },
});
