import React, { useEffect, useMemo, useState } from 'react';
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
import { Facility } from '../../src/types';
import { supabase } from '../../src/services/supabase';

const PRICE_OPTIONS = [
  { value: 0, label: '$0 (Free)' },
  { value: 300, label: '$3' },
  { value: 500, label: '$5' },
  { value: 1000, label: '$10' },
  { value: 1500, label: '$15' },
  { value: 2000, label: '$20' },
];

const FORMATS = ['5v5', '6v6', '7v7', '8v8', '9v9', '10v10', '11v11', 'Pickup'];

function getDefaultMaxPlayers(format: string): string {
  const [a, b] = format.split('v').map((p) => parseInt(p, 10));
  if (!Number.isNaN(a) && !Number.isNaN(b)) {
    return String(a + b);
  }
  switch (format) {
    case 'Pickup':
      return '10';
    default:
      return '10';
  }
}

export default function AddRunScreen() {
  const { facilityId } = useLocalSearchParams<{ facilityId?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | undefined>(
    facilityId
  );
  const [format, setFormat] = useState('5v5');
  const [maxPlayers, setMaxPlayers] = useState('10');
  const [priceCents, setPriceCents] = useState(0);
  const [date, setDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await checkAdmin();
      await loadFacilities();
      setLoading(false);
    })();
  }, [user]);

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
    if (!format.trim()) {
      Alert.alert('Format required', 'Enter a format (e.g., 5v5, 7v7).');
      return;
    }
    const mp = Number(maxPlayers);
    if (Number.isNaN(mp) || mp <= 0) {
      Alert.alert('Max players', 'Enter a valid number of players.');
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('runs')
        .insert({
          facility_id: selectedFacilityId,
          start_time: date.toISOString(),
          format: format.trim(),
          max_players: mp,
          price_cents: priceCents,
          created_by: user!.id,
          status: 'active',
        })
        .select()
        .single();
      if (error) throw error;

      Alert.alert('Saved', 'Run created.');
      router.back();
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e.message || 'Failed to create run');
    } finally {
      setSaving(false);
    }
  };

  const selectedFacility = useMemo(
    () => facilities.find((f) => f.id === selectedFacilityId),
    [facilities, selectedFacilityId]
  );

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Add Run</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.center}>
          <Text style={styles.notAllowed}>Admin access required.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Add Run</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
        {/* Game basics card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderPill}>
              <Ionicons name="information-circle-outline" size={14} color="#34C759" />
              <Text style={styles.sectionHeaderPillText}>Game basics</Text>
            </View>
            <Text style={styles.sectionHeaderSubtitle}>Where, what, how many</Text>
          </View>

          <Text style={styles.label}>Facility</Text>
          <View style={styles.selectBox}>
            <Text style={styles.selectValue}>
              {selectedFacility?.name || 'Select facility'}
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/')}
              style={styles.selectHelp}
            >
              <Text style={styles.selectHelpText}>Change via Discover</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.helperText}>
            Choose the court where this game will be played.
          </Text>

          <View style={styles.sectionDivider} />

          <Text style={styles.label}>Format</Text>
          <View style={styles.formatRow}>
            {FORMATS.map((f) => {
              const isSelected = format === f;
              return (
                <TouchableOpacity
                  key={f}
                  style={[styles.priceChip, isSelected && styles.priceChipSelected]}
                  onPress={() => {
                    setFormat(f);
                    setMaxPlayers(getDefaultMaxPlayers(f));
                  }}
                >
                  <Text
                    style={[
                      styles.priceChipText,
                      isSelected && styles.priceChipTextSelected,
                    ]}
                  >
                    {f}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={styles.input}
            value={format}
            onChangeText={setFormat}
            placeholder="Custom format (e.g. 4v4)"
            placeholderTextColor="rgba(255,255,255,0.5)"
          />
          <Text style={styles.helperText}>
            Tap a format, then adjust if you need a custom setup.
          </Text>

          <Text style={styles.label}>Max players</Text>
          <TextInput
            style={styles.input}
            value={maxPlayers}
            onChangeText={setMaxPlayers}
            keyboardType="numeric"
            placeholder="10"
            placeholderTextColor="rgba(255,255,255,0.5)"
          />
          <Text style={styles.helperText}>
            We’ll use this to show how full the game is.
          </Text>

          <View style={styles.sectionDivider} />

          <Text style={styles.label}>Entry fee</Text>
          <View style={styles.priceRow}>
            {PRICE_OPTIONS.map((opt) => {
              const isSelected = priceCents === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.priceChip, isSelected && styles.priceChipSelected]}
                  onPress={() => setPriceCents(opt.value)}
                >
                  <Text style={[styles.priceChipText, isSelected && styles.priceChipTextSelected]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.helperText}>
            {priceCents === 0
              ? 'This run will appear as free to players.'
              : 'Players must pay this amount before joining.'}
          </Text>
        </View>

        {/* Schedule card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderPill}>
              <Ionicons name="time-outline" size={14} color="#5ac8fa" />
              <Text style={styles.sectionHeaderPillText}>Schedule</Text>
            </View>
            <Text style={styles.sectionHeaderSubtitle}>When everyone should pull up</Text>
          </View>

          <Text style={styles.labelSmall}>Quick picks</Text>
          <View style={styles.priceRow}>
            {[
              { key: 'tonight', label: 'Tonight', offsetDays: 0, hour: 19, minute: 30 },
              { key: 'tomorrow', label: 'Tomorrow', offsetDays: 1, hour: 19, minute: 30 },
              { key: 'weekend', label: 'This Saturday', offsetToSaturday: true, hour: 11, minute: 0 },
            ].map((preset) => (
              <TouchableOpacity
                key={preset.key}
                style={styles.priceChip}
                onPress={() => {
                  const now = new Date();
                  let next = new Date(now);

                  if (preset.offsetToSaturday) {
                    const day = next.getDay();
                    const diff = (6 - day + 7) % 7 || 7; // 6 = Saturday, ensure future
                    next.setDate(next.getDate() + diff);
                  } else {
                    next.setDate(next.getDate() + preset.offsetDays);
                  }

                  next.setHours(preset.hour, preset.minute, 0, 0);
                  if (next < now) {
                    next.setDate(next.getDate() + 1);
                  }
                  setDate(next);
                }}
              >
                <Text style={styles.priceChipText}>{preset.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Start date</Text>
          <TouchableOpacity
            style={styles.input}
            onPress={() => setShowDate(true)}
          >
            <Text style={styles.inputText}>
              {date.toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </Text>
          </TouchableOpacity>
          <Text style={styles.helperText}>
            You can adjust this any time before players join.
          </Text>

          <Text style={styles.label}>Start time</Text>
          <View style={styles.priceRow}>
            {[18, 19, 19.5, 20, 20.5].map((slot) => {
              const hours = Math.floor(slot);
              const minutes = slot % 1 === 0.5 ? 30 : 0;
              const labelDate = new Date(date);
              labelDate.setHours(hours, minutes, 0, 0);
              const label = labelDate.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              });
              return (
                <TouchableOpacity
                  key={slot}
                  style={styles.priceChip}
                  onPress={() => {
                    const next = new Date(date);
                    next.setHours(hours, minutes, 0, 0);
                    setDate(next);
                  }}
                >
                  <Text style={styles.priceChipText}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.input}
            onPress={() => setShowTime(true)}
          >
            <Text style={styles.inputText}>
              {date.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              })}
            </Text>
          </TouchableOpacity>

          <Text style={styles.scheduleSummary}>
            You’re scheduling:{' '}
            {date.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}{' · '}
            {date.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}
          </Text>
        </View>

        {showDate && (
          <DateTimePicker
            value={date}
            mode="date"
            display="default"
            onChange={(_, d) => {
              setShowDate(false);
              if (d) setDate(new Date(d.setHours(date.getHours(), date.getMinutes())));
            }}
          />
        )}
        {showTime && (
          <DateTimePicker
            value={date}
            mode="time"
            display="default"
            onChange={(_, d) => {
              setShowTime(false);
              if (d) {
                const newDate = new Date(date);
                newDate.setHours(d.getHours());
                newDate.setMinutes(d.getMinutes());
                setDate(newDate);
              }
            }}
          />
        )}

      </ScrollView>

      {/* Sticky bottom action */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomSummary}>
          <Text style={styles.bottomSummaryTitle}>
            {selectedFacility?.name || 'Select a facility'}
          </Text>
          <Text style={styles.bottomSummaryMeta}>
            {format || 'Format not set'}{' · '}
            {maxPlayers || '—'}{' players · '}
            {date.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}{' · '}
            {date.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}{' · '}
            {priceCents === 0 ? 'Free entry' : `$${(priceCents / 100).toFixed(0)} entry`}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.saveBtn, (!selectedFacilityId || saving) && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={saving || !selectedFacilityId}
        >
          {saving ? (
            <ActivityIndicator color="#0a1a10" />
          ) : (
            <Text style={styles.saveText}>Save Run</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1a10' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a10' },
  topBar: {
    paddingTop: 54,
    paddingBottom: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backBtn: { padding: 8, width: 40 },
  topTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  form: { padding: 16, paddingBottom: 32 },
  label: { color: 'rgba(255,255,255,0.8)', marginTop: 14, marginBottom: 8, fontWeight: '700' },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#fff',
  },
  inputText: { color: '#fff', fontSize: 16 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0a1a10',
  },
  bottomSummary: { flex: 1, paddingRight: 12 },
  bottomSummaryTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  bottomSummaryMeta: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: '#34C759',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  saveText: { color: '#0a1a10', fontWeight: '900', fontSize: 15 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notAllowed: { color: 'rgba(255,255,255,0.75)', fontSize: 16, textAlign: 'center' },
  selectBox: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  selectValue: { color: '#fff', fontWeight: '700' },
  selectHelp: { marginTop: 6 },
  selectHelpText: { color: '#5ac8fa', fontWeight: '700' },
  helperText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  priceHint: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: -4,
    marginBottom: 10,
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  priceChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  priceChipSelected: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  priceChipText: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  priceChipTextSelected: {
    color: '#fff',
  },
  formatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  sectionCard: {
    backgroundColor: 'rgba(10,26,16,0.96)',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.35)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 6,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(52,199,89,0.15)',
    gap: 6,
  },
  sectionHeaderPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#34C759',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionHeaderSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.65)',
  },
  labelSmall: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 4,
  },
  scheduleSummary: {
    marginTop: 10,
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionDivider: {
    marginVertical: 12,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
});

