import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { createLeague, CreateLeagueInput } from '../../src/services/leagues';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';

const SPORT_TYPES = [
  'Basketball',
  'Soccer',
  'Football',
  'Tennis',
  'Volleyball',
  'Baseball',
  'Softball',
  'Hockey',
  'Pickleball',
  'Other',
];

export default function CreateLeagueScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sportType, setSportType] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [maxMembers, setMaxMembers] = useState('50');
  const [seasonName, setSeasonName] = useState('');
  const [pointsPerWin, setPointsPerWin] = useState('3');
  const [pointsPerDraw, setPointsPerDraw] = useState('1');
  const [pointsPerLoss, setPointsPerLoss] = useState('0');
  const [pointsPerAttendance, setPointsPerAttendance] = useState('1');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    if (!user) {
      Alert.alert('Error', 'You must be logged in to create a league');
      return;
    }

    if (!name.trim()) {
      Alert.alert('Error', 'Please enter a league name');
      return;
    }

    if (!sportType) {
      Alert.alert('Error', 'Please select a sport type');
      return;
    }

    setCreating(true);
    mediumHaptic();

    try {
      const input: CreateLeagueInput = {
        name: name.trim(),
        description: description.trim() || undefined,
        sport_type: sportType.toLowerCase(),
        is_private: isPrivate,
        max_members: parseInt(maxMembers) || 50,
        season_name: seasonName.trim() || undefined,
        points_per_win: parseInt(pointsPerWin) || 3,
        points_per_draw: parseInt(pointsPerDraw) || 1,
        points_per_loss: parseInt(pointsPerLoss) || 0,
        points_per_attendance: parseInt(pointsPerAttendance) || 1,
      };

      const league = await createLeague(user.id, input);
      successHaptic();
      Alert.alert('Success', 'League created successfully!', [
        {
          text: 'View League',
          onPress: () => router.replace(`/leagues/${league.id}`),
        },
      ]);
    } catch (error: any) {
      console.error('Error creating league:', error);
      Alert.alert('Error', error.message || 'Failed to create league');
    } finally {
      setCreating(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="close" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Create League</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
        {/* Basic Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Basic Info</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>League Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Downtown Basketball League"
              placeholderTextColor="#999"
              value={name}
              onChangeText={setName}
              maxLength={100}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Describe your league..."
              placeholderTextColor="#999"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              maxLength={500}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Sport Type *</Text>
            <View style={styles.sportGrid}>
              {SPORT_TYPES.map((sport) => (
                <TouchableOpacity
                  key={sport}
                  style={[
                    styles.sportChip,
                    sportType === sport && styles.sportChipActive,
                  ]}
                  onPress={() => {
                    mediumHaptic();
                    setSportType(sport);
                  }}
                >
                  <Text
                    style={[
                      styles.sportChipText,
                      sportType === sport && styles.sportChipTextActive,
                    ]}
                  >
                    {sport}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Season Name (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Spring 2026"
              placeholderTextColor="#999"
              value={seasonName}
              onChangeText={setSeasonName}
              maxLength={50}
            />
          </View>
        </View>

        {/* Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Settings</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingLabel}>Private League</Text>
              <Text style={styles.settingHint}>
                Only invited members can join
              </Text>
            </View>
            <Switch
              value={isPrivate}
              onValueChange={setIsPrivate}
              trackColor={{ false: '#e0e0e0', true: '#007AFF' }}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Max Members</Text>
            <TextInput
              style={styles.input}
              placeholder="50"
              placeholderTextColor="#999"
              value={maxMembers}
              onChangeText={setMaxMembers}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>
        </View>

        {/* Advanced Settings */}
        <TouchableOpacity
          style={styles.advancedToggle}
          onPress={() => setShowAdvanced(!showAdvanced)}
        >
          <Text style={styles.advancedToggleText}>Scoring Settings</Text>
          <Ionicons
            name={showAdvanced ? 'chevron-up' : 'chevron-down'}
            size={20}
            color="#007AFF"
          />
        </TouchableOpacity>

        {showAdvanced && (
          <View style={styles.section}>
            <Text style={styles.sectionHint}>
              Points are awarded to members when they check in to league runs
            </Text>

            <View style={styles.pointsGrid}>
              <View style={styles.pointsInput}>
                <Text style={styles.pointsLabel}>Per Win</Text>
                <TextInput
                  style={styles.pointsField}
                  value={pointsPerWin}
                  onChangeText={setPointsPerWin}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.pointsInput}>
                <Text style={styles.pointsLabel}>Per Draw</Text>
                <TextInput
                  style={styles.pointsField}
                  value={pointsPerDraw}
                  onChangeText={setPointsPerDraw}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.pointsInput}>
                <Text style={styles.pointsLabel}>Per Loss</Text>
                <TextInput
                  style={styles.pointsField}
                  value={pointsPerLoss}
                  onChangeText={setPointsPerLoss}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.pointsInput}>
                <Text style={styles.pointsLabel}>Attendance</Text>
                <TextInput
                  style={styles.pointsField}
                  value={pointsPerAttendance}
                  onChangeText={setPointsPerAttendance}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Create Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.createButton, creating && styles.createButtonDisabled]}
          onPress={handleCreate}
          disabled={creating}
        >
          {creating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="trophy" size={20} color="#fff" />
              <Text style={styles.createButtonText}>Create League</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000',
  },
  content: {
    flex: 1,
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
    marginBottom: 16,
  },
  sectionHint: {
    fontSize: 13,
    color: '#666',
    marginBottom: 16,
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#000',
    borderWidth: 1,
    borderColor: '#eee',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  sportGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sportChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#eee',
  },
  sportChipActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  sportChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  sportChipTextActive: {
    color: '#fff',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    marginBottom: 16,
  },
  settingInfo: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  settingHint: {
    fontSize: 13,
    color: '#999',
    marginTop: 2,
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#f8f8f8',
  },
  advancedToggleText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#007AFF',
  },
  pointsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  pointsInput: {
    width: '47%',
  },
  pointsLabel: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
  },
  pointsField: {
    backgroundColor: '#f8f8f8',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
    color: '#007AFF',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#eee',
  },
  footer: {
    padding: 16,
    paddingBottom: 34,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    backgroundColor: '#fff',
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    borderRadius: 14,
  },
  createButtonDisabled: {
    opacity: 0.6,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
});
