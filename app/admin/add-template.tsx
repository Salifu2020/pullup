import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { Facility, RecurrenceType } from '../../src/types';
import { supabase } from '../../src/services/supabase';
import { createRunTemplate, getRunTemplate, updateRunTemplate } from '../../src/services/runTemplates';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import {
  PICKUP_UNLIMITED_MAX_PLAYERS,
  isPickupFormat,
  getDefaultMaxPlayersForFormat,
} from '../../src/utils/runPickup';
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

export default function AddTemplateScreen() {
  const { templateId } = useLocalSearchParams<{ templateId?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [format, setFormat] = useState('5v5');
  const [maxPlayers, setMaxPlayers] = useState('10');
  const [startTime, setStartTime] = useState(new Date());
  const [showTime, setShowTime] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('weekly');
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [dayOfMonth, setDayOfMonth] = useState('1');

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayNumbers = [0, 1, 2, 3, 4, 5, 6];
  const wasPickupFormatRef = useRef(false);

  useEffect(() => {
    const pickup = isPickupFormat(format);
    if (pickup && !wasPickupFormatRef.current) {
      setMaxPlayers(String(PICKUP_UNLIMITED_MAX_PLAYERS));
    } else if (!pickup && wasPickupFormatRef.current) {
      setMaxPlayers((prev) =>
        prev === String(PICKUP_UNLIMITED_MAX_PLAYERS) ? '10' : prev
      );
    }
    wasPickupFormatRef.current = pickup;
  }, [format]);

  useEffect(() => {
    if (user) {
      checkAdmin();
      loadFacilities();
      if (templateId) {
        loadTemplate();
      }
    }
  }, [user, templateId]);

  const checkAdmin = async () => {
    try {
      const { data } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', user!.id)
        .maybeSingle();
      setIsAdmin(!!data);
    } catch {
      setIsAdmin(false);
    }
  };

  const loadFacilities = async () => {
    const { data, error } = await supabase.from('facilities').select('*').order('name');
    if (error) {
      Alert.alert('Error', 'Failed to load facilities');
      return;
    }
    setFacilities((data || []) as Facility[]);
    if (!selectedFacilityId && data && data.length > 0) {
      setSelectedFacilityId(data[0].id);
    }
    setLoading(false);
  };

  const loadTemplate = async () => {
    if (!templateId) return;
    try {
      const template = await getRunTemplate(templateId);
      if (template) {
        setName(template.name);
        setSelectedFacilityId(template.facility_id);
        setFormat(template.format);
        setMaxPlayers(
          isPickupFormat(template.format)
            ? String(PICKUP_UNLIMITED_MAX_PLAYERS)
            : template.max_players.toString()
        );
        const timeParts = template.start_time.split(':');
        const timeDate = new Date();
        timeDate.setHours(parseInt(timeParts[0]), parseInt(timeParts[1]), 0);
        setStartTime(timeDate);
        setRecurrenceType(template.recurrence_type);
        setSelectedDays(template.recurrence_days || []);
        setDayOfMonth((template.recurrence_day_of_month || 1).toString());
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to load template');
    }
  };

  const toggleDay = (day: number) => {
    mediumHaptic();
    if (selectedDays.includes(day)) {
      setSelectedDays(selectedDays.filter((d) => d !== day));
    } else {
      setSelectedDays([...selectedDays, day].sort());
    }
  };

  const handleSave = async () => {
    if (!isAdmin) {
      Alert.alert('Not allowed', 'Admin access required.');
      return;
    }
    if (!selectedFacilityId) {
      Alert.alert('Select facility', 'Please choose a facility.');
      return;
    }
    if (!name.trim()) {
      Alert.alert('Name required', 'Enter a template name.');
      return;
    }
    if (!format.trim()) {
      Alert.alert('Format required', 'Enter a format (e.g., 5v5, 7v7).');
      return;
    }
    const mp = isPickupFormat(format)
      ? PICKUP_UNLIMITED_MAX_PLAYERS
      : Number(maxPlayers);
    if (!isPickupFormat(format) && (Number.isNaN(mp) || mp <= 0)) {
      Alert.alert('Max players', 'Enter a valid number of players.');
      return;
    }
    if (recurrenceType === 'weekly' && selectedDays.length === 0) {
      Alert.alert('Days required', 'Select at least one day for weekly recurrence.');
      return;
    }
    if (recurrenceType === 'monthly') {
      const dom = Number(dayOfMonth);
      if (Number.isNaN(dom) || dom < 1 || dom > 31) {
        Alert.alert('Day of month', 'Enter a valid day (1-31).');
        return;
      }
    }

    Alert.alert(
      templateId ? 'Update run template?' : 'Create run template?',
      `You are ${templateId ? 'updating' : 'creating'} a staff-managed recurring schedule.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: templateId ? 'Update' : 'Create',
          onPress: async () => {
            setSaving(true);
            mediumHaptic();
            try {
              const timeString = `${startTime.getHours().toString().padStart(2, '0')}:${startTime.getMinutes().toString().padStart(2, '0')}:00`;

              if (templateId) {
                await updateRunTemplate(templateId, {
                  name: name.trim(),
                  facility_id: selectedFacilityId,
                  format: format.trim(),
                  max_players: mp,
                  start_time: timeString,
                  recurrence_type: recurrenceType,
                  recurrence_days: recurrenceType === 'weekly' ? selectedDays : undefined,
                  recurrence_day_of_month: recurrenceType === 'monthly' ? Number(dayOfMonth) : undefined,
                });
                successHaptic();
                Alert.alert('Saved', 'Template updated.');
              } else {
                await createRunTemplate({
                  name: name.trim(),
                  facility_id: selectedFacilityId,
                  format: format.trim(),
                  max_players: mp,
                  start_time: timeString,
                  recurrence_type: recurrenceType,
                  recurrence_days: recurrenceType === 'weekly' ? selectedDays : undefined,
                  recurrence_day_of_month: recurrenceType === 'monthly' ? Number(dayOfMonth) : undefined,
                  active: true,
                  created_by: user!.id,
                });
                successHaptic();
                Alert.alert('Saved', 'Template created.');
              }
              router.back();
            } catch (e: any) {
              console.error(e);
              Alert.alert('Error', e.message || 'Failed to save template');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  const selectedFacility = useMemo(
    () => facilities.find((f) => f.id === selectedFacilityId),
    [facilities, selectedFacilityId]
  );
  const isPickup = isPickupFormat(format);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <AdminScreenHeader title={templateId ? 'Edit template' : 'Create template'} />
        <View style={styles.center}>
          <Text style={styles.notAllowed}>Admin access required.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader
        title={templateId ? 'Edit template' : 'Create template'}
        subtitle="Recurring staff schedule"
      />

      <ScrollView contentContainerStyle={styles.form}>
        <View style={styles.opsNotice}>
          <Ionicons name="shield-checkmark" size={17} color={AdminColors.accentStrong} />
          <Text style={styles.opsNoticeText}>Managing recurring runs as staff</Text>
        </View>

        <Text style={styles.label}>Template Name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g., Monday Evening Soccer"
          placeholderTextColor="rgba(255,255,255,0.5)"
        />

        <Text style={styles.label}>Facility</Text>
        <View style={styles.selectBox}>
          <Text style={styles.selectValue}>
            {selectedFacility?.name || 'Select facility'}
          </Text>
        </View>
        <View style={styles.facilityChips}>
          {facilities.map((facility) => {
            const selected = selectedFacilityId === facility.id;
            return (
              <TouchableOpacity
                key={facility.id}
                style={[styles.facilityChip, selected && styles.facilityChipSelected]}
                onPress={() => setSelectedFacilityId(facility.id)}
              >
                <Text
                  style={[styles.facilityChipText, selected && styles.facilityChipTextSelected]}
                  numberOfLines={1}
                >
                  {facility.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Format</Text>
        <TextInput
          style={styles.input}
          value={format}
          onChangeText={setFormat}
          placeholder="5v5, 7v7, etc."
          placeholderTextColor="rgba(255,255,255,0.5)"
        />

        <Text style={styles.label}>Max players</Text>
        <TextInput
          style={[styles.input, isPickup && { opacity: 0.75 }]}
          value={isPickup ? 'Unlimited' : maxPlayers}
          onChangeText={setMaxPlayers}
          keyboardType="numeric"
          placeholder={getDefaultMaxPlayersForFormat(format)}
          placeholderTextColor="rgba(255,255,255,0.5)"
          editable={!isPickup}
        />
        <Text style={styles.helperText}>
          {isPickup
            ? 'Pickup templates do not cap players.'
            : 'Capacity used when generating official runs from this template.'}
        </Text>

        <Text style={styles.label}>Start time</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => setShowTime(true)}
        >
          <Text style={styles.inputText}>
            {startTime.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}
          </Text>
        </TouchableOpacity>

        {showTime && (
          <DateTimePicker
            value={startTime}
            mode="time"
            display="default"
            onChange={(_, d) => {
              setShowTime(false);
              if (d) {
                const newDate = new Date(startTime);
                newDate.setHours(d.getHours());
                newDate.setMinutes(d.getMinutes());
                setStartTime(newDate);
              }
            }}
          />
        )}

        <Text style={styles.label}>Recurrence</Text>
        <View style={styles.recurrenceOptions}>
          {(['daily', 'weekly', 'monthly'] as RecurrenceType[]).map((type) => (
            <TouchableOpacity
              key={type}
              style={[
                styles.recurrenceOption,
                recurrenceType === type && styles.recurrenceOptionActive,
              ]}
              onPress={() => {
                mediumHaptic();
                setRecurrenceType(type);
                if (type !== 'weekly') setSelectedDays([]);
              }}
            >
              <Text
                style={[
                  styles.recurrenceOptionText,
                  recurrenceType === type && styles.recurrenceOptionTextActive,
                ]}
              >
                {`${type.charAt(0).toUpperCase()}${type.slice(1)}`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {recurrenceType === 'weekly' && (
          <View style={styles.daysContainer}>
            <Text style={styles.daysLabel}>Select days</Text>
            <View style={styles.daysGrid}>
              {dayNumbers.map((day) => (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.dayButton,
                    selectedDays.includes(day) && styles.dayButtonActive,
                  ]}
                  onPress={() => toggleDay(day)}
                >
                  <Text
                    style={[
                      styles.dayButtonText,
                      selectedDays.includes(day) && styles.dayButtonTextActive,
                    ]}
                  >
                    {dayNames[day]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {recurrenceType === 'monthly' && (
          <View>
            <Text style={styles.label}>Day of month (1-31)</Text>
            <TextInput
              style={styles.input}
              value={dayOfMonth}
              onChangeText={setDayOfMonth}
              keyboardType="numeric"
              placeholder="1"
              placeholderTextColor="rgba(255,255,255,0.5)"
            />
          </View>
        )}

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#0a1a10" />
          ) : (
            <Text style={styles.saveText}>
              {templateId ? 'Update Template' : 'Create Template'}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AdminColors.bg },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: AdminColors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 54,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backBtn: { padding: 8 },
  topTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  form: { padding: 16 },
  opsNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: AdminColors.accentSoft,
    borderWidth: 1,
    borderColor: AdminColors.border,
    borderRadius: AdminRadii.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 4,
  },
  opsNoticeText: {
    color: AdminColors.accentStrong,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  label: { color: AdminColors.textSecondary, fontSize: 14, fontWeight: '600', marginBottom: 8, marginTop: 16 },
  input: {
    backgroundColor: AdminColors.surfaceMuted,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    padding: 12,
    color: AdminColors.text,
    fontSize: 16,
    marginBottom: 8,
  },
  inputText: { color: AdminColors.text, fontSize: 16 },
  selectBox: {
    backgroundColor: AdminColors.surfaceMuted,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  selectValue: { color: AdminColors.text, fontSize: 16, flex: 1 },
  selectHelp: { padding: 4 },
  selectHelpText: { color: AdminColors.info, fontSize: 12 },
  facilityChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  facilityChip: {
    maxWidth: '100%',
    borderRadius: AdminRadii.chip,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    backgroundColor: AdminColors.surfaceMuted,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  facilityChipSelected: {
    borderColor: AdminColors.border,
    backgroundColor: AdminColors.accentSoft,
  },
  facilityChipText: {
    color: AdminColors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  facilityChipTextSelected: {
    color: AdminColors.accentStrong,
  },
  helperText: {
    color: AdminColors.textMuted,
    fontSize: 12,
    marginBottom: 8,
    marginTop: -4,
  },
  recurrenceOptions: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  recurrenceOption: {
    flex: 1,
    padding: 12,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.surfaceMuted,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    alignItems: 'center',
  },
  recurrenceOptionActive: { backgroundColor: AdminColors.accentSoft, borderColor: AdminColors.border },
  recurrenceOptionText: { color: AdminColors.textSecondary, fontSize: 14, fontWeight: '600' },
  recurrenceOptionTextActive: { color: AdminColors.accentStrong },
  daysContainer: { marginBottom: 16 },
  daysLabel: { color: AdminColors.textSecondary, fontSize: 14, fontWeight: '600', marginBottom: 8 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayButton: {
    width: '13%',
    aspectRatio: 1,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.surfaceMuted,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayButtonActive: { backgroundColor: AdminColors.accentSoft, borderColor: AdminColors.border },
  dayButtonText: { color: AdminColors.textSecondary, fontSize: 12, fontWeight: '600' },
  dayButtonTextActive: { color: AdminColors.accentStrong },
  saveBtn: {
    backgroundColor: AdminColors.accent,
    borderRadius: AdminRadii.control,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 32,
  },
  saveText: { color: '#0a1a10', fontSize: 18, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  notAllowed: { color: AdminColors.textMuted, fontSize: 16 },
});
