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
  { value: 300, label: '$3' },
  { value: 500, label: '$5' },
  { value: 1000, label: '$10' },
  { value: 1500, label: '$15' },
  { value: 2000, label: '$20' },
];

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
  const [priceCents, setPriceCents] = useState(500);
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

      <ScrollView contentContainerStyle={styles.form}>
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

        <Text style={styles.label}>Entry fee</Text>
        <Text style={styles.priceHint}>Players must pay this amount to join</Text>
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
          style={styles.input}
          value={maxPlayers}
          onChangeText={setMaxPlayers}
          keyboardType="numeric"
          placeholder="10"
          placeholderTextColor="rgba(255,255,255,0.5)"
        />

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

        <Text style={styles.label}>Start time</Text>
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

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#0a1a10" /> : <Text style={styles.saveText}>Save Run</Text>}
        </TouchableOpacity>
      </ScrollView>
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
  form: { padding: 16 },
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
  saveBtn: {
    marginTop: 24,
    backgroundColor: '#34C759',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveText: { color: '#0a1a10', fontWeight: '900', fontSize: 16 },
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
});

