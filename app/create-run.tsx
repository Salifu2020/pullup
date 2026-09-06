import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Modal,
  Pressable,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../src/contexts/AuthContext';
import { LocationProvider, useLocation } from '../src/contexts/LocationContext';
import { Facility, RunTagSuggestion, RunTagCategory } from '../src/types';
import { supabase } from '../src/services/supabase';
import { getFavoriteFacilities } from '../src/services/facilityFavorites';
import { getTagSuggestionsByCategory, getCategoryDisplayName, DEFAULT_TAG_SUGGESTIONS } from '../src/services/runTags';
import { isRematchRunShape, isFacility } from '../src/utils/validation';
import { nextWeekStartFrom, findRunNearFacilityTime } from '../src/utils/nextWeekRun';
import { Colors, FontSize, FontWeight } from '../src/styles/typography';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';
import { calculateDistance } from '../src/utils/distance';
import { ChatPitchBackground, CHAT_PITCH_BASE } from '../src/components/ChatPitchBackground';
import { AnimatedPressable } from '../src/components/AnimatedPressable';
import {
  PICKUP_UNLIMITED_MAX_PLAYERS,
  isPickupFormat,
  getDefaultMaxPlayersForFormat,
} from '../src/utils/runPickup';

const FORMATS = ['5v5', '6v6', '7v7', '8v8', '9v9', '10v10', '11v11', 'Pickup'];
const PRICE_OPTIONS = [
  { value: 0, label: '$0 (Free)' },
  { value: 300, label: '$3' },
  { value: 500, label: '$5' },
  { value: 1000, label: '$10' },
  { value: 1500, label: '$15' },
  { value: 2000, label: '$20' },
];
const DURATIONS = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 90, label: '1.5 hours' },
  { value: 120, label: '2 hours' },
  { value: 150, label: '2.5 hours' },
  { value: 180, label: '3 hours' },
];

function formatWhenPreview(d: Date): string {
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function CreateRunScreenContent() {
  const router = useRouter();
  const { rematchRunId, facilityId } = useLocalSearchParams<{ rematchRunId?: string; facilityId?: string }>();
  const { user } = useAuth();
  const { location } = useLocation();
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedFormat, setSelectedFormat] = useState(FORMATS[0]);
  const [selectedDuration, setSelectedDuration] = useState(90);
  const [selectedPriceCents, setSelectedPriceCents] = useState(0);
  const [maxPlayers, setMaxPlayers] = useState<string>(getDefaultMaxPlayersForFormat(FORMATS[0]));
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<Record<RunTagCategory, RunTagSuggestion[]>>({
    intensity: [],
    skill: [],
    social: [],
    equipment: [],
    special: [],
  });
  const [loading, setLoading] = useState(false);
  const [facilityPickerOpen, setFacilityPickerOpen] = useState(true);
  const [moreDetailsExpanded, setMoreDetailsExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [favoriteFacilities, setFavoriteFacilities] = useState<Facility[]>([]);
  const [recentFacilityIds, setRecentFacilityIds] = useState<string[]>([]);
  const [existingNextRunId, setExistingNextRunId] = useState<string | null>(null);

  useEffect(() => {
    fetchFacilities();
    fetchTagSuggestions();
    if (user) {
      fetchFavorites();
      fetchRecentlyUsed();
    }
  }, [user]);

  // Same time next week: pre-fill from previous run
  useEffect(() => {
    if (!rematchRunId) return;
    let isMounted = true;
    const loadRematchRun = async () => {
      try {
        const { data: runData, error } = await supabase
          .from('runs')
          .select('*, facility:facilities(*)')
          .eq('id', rematchRunId)
          .single();

        if (error || !runData || !isMounted) return;
        if (!isRematchRunShape(runData)) return;

        const run = runData;
        if (run.facility && isFacility(run.facility)) {
          setSelectedFacility(run.facility);
        }

        if (run.format && FORMATS.includes(run.format)) {
          setSelectedFormat(run.format);
          if (isPickupFormat(run.format)) {
            setMaxPlayers(String(PICKUP_UNLIMITED_MAX_PLAYERS));
          } else {
            setMaxPlayers(String(run.max_players ?? parseInt(getDefaultMaxPlayersForFormat(run.format), 10)));
          }
        } else {
          setMaxPlayers(String(run.max_players ?? parseInt(getDefaultMaxPlayersForFormat(FORMATS[0]), 10)));
        }
        setSelectedDuration(run.duration_minutes ?? 90);
        setSelectedPriceCents(run.price_cents ?? 0);
        setSelectedTags(Array.isArray(run.tags) ? run.tags : []);

        const nextStart = nextWeekStartFrom(run.start_time);
        setSelectedDate(nextStart);

        const format = run.format && FORMATS.includes(run.format) ? run.format : FORMATS[0];
        const duration = run.duration_minutes ?? 90;
        const price = run.price_cents ?? 0;
        const tags = Array.isArray(run.tags) ? run.tags : [];
        if (format !== '5v5' || duration !== 90 || price !== 0 || tags.length > 0) {
          setMoreDetailsExpanded(true);
        }
        setFacilityPickerOpen(false);

        if (run.facility_id) {
          const existingId = await findRunNearFacilityTime(run.facility_id, nextStart);
          if (isMounted && existingId && existingId !== rematchRunId) {
            setExistingNextRunId(existingId);
          }
        }
      } catch (e) {
        console.error('Error loading rematch run:', e);
      }
    };
    loadRematchRun();
    return () => { isMounted = false; };
  }, [rematchRunId]);

  // Pre-select facility when facilityId passed (e.g. from run-recap or direct link)
  useEffect(() => {
    if (facilityId && facilities.length > 0 && !rematchRunId) {
      const f = facilities.find((x) => x.id === facilityId);
      if (f) {
        setSelectedFacility(f);
        setFacilityPickerOpen(false);
      }
    }
  }, [facilityId, facilities, rematchRunId]);

  const fetchFavorites = async () => {
    if (!user) return;
    try {
      const favs = await getFavoriteFacilities(user.id);
      setFavoriteFacilities(favs.map((f) => f.facility).filter((f): f is Facility => !!f));
    } catch (e) {
      console.error('Error fetching favorites:', e);
    }
  };

  const fetchRecentlyUsed = async () => {
    if (!user) return;
    try {
      const seen = new Set<string>();
      const ids: string[] = [];

      const { data: createdRuns } = await supabase
        .from('runs')
        .select('facility_id')
        .eq('created_by', user.id)
        .order('start_time', { ascending: false })
        .limit(15);
      (createdRuns || []).forEach((r: { facility_id?: string }) => {
        if (r.facility_id && !seen.has(r.facility_id)) {
          seen.add(r.facility_id);
          ids.push(r.facility_id);
        }
      });

      const { data: participated } = await supabase
        .from('run_participants')
        .select('run_id')
        .eq('user_id', user.id)
        .limit(50);
      if ((participated || []).length > 0) {
        const runIds = (participated || []).map((p: { run_id: string }) => p.run_id);
        const { data: participantRuns } = await supabase
          .from('runs')
          .select('facility_id, start_time')
          .in('id', runIds)
          .order('start_time', { ascending: false });
        (participantRuns || []).forEach((r: { facility_id?: string }) => {
          if (r.facility_id && !seen.has(r.facility_id)) {
            seen.add(r.facility_id);
            ids.push(r.facility_id);
          }
        });
      }
      setRecentFacilityIds(ids);
    } catch (e) {
      console.error('Error fetching recently used:', e);
    }
  };

  const fetchTagSuggestions = async () => {
    try {
      const grouped = await getTagSuggestionsByCategory();
      setTagSuggestions(grouped);
    } catch (error) {
      console.error('Error fetching tag suggestions:', error);
      const grouped: Record<RunTagCategory, RunTagSuggestion[]> = {
        intensity: DEFAULT_TAG_SUGGESTIONS.filter(t => t.category === 'intensity'),
        skill: DEFAULT_TAG_SUGGESTIONS.filter(t => t.category === 'skill'),
        social: DEFAULT_TAG_SUGGESTIONS.filter(t => t.category === 'social'),
        equipment: DEFAULT_TAG_SUGGESTIONS.filter(t => t.category === 'equipment'),
        special: [],
      };
      setTagSuggestions(grouped);
    }
  };

  const toggleTag = (tagName: string) => {
    mediumHaptic();
    setSelectedTags(prev =>
      prev.includes(tagName)
        ? prev.filter(t => t !== tagName)
        : [...prev, tagName]
    );
  };

  const fetchFacilities = async () => {
    try {
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .order('name');

      if (error) throw error;
      setFacilities(data || []);
    } catch (error: any) {
      console.error('Error fetching facilities:', error);
      Alert.alert('Error', 'Failed to load facilities');
    }
  };

  const handleCreateRun = async () => {
    if (!selectedFacility) {
      Alert.alert('Error', 'Please select a facility');
      return;
    }

    if (!user) {
      Alert.alert('Error', 'You must be logged in to create a run');
      return;
    }

    const startTime = new Date(selectedDate);
    if (startTime < new Date()) {
      Alert.alert('Error', 'Start time must be in the future');
      return;
    }

    if (selectedFacility) {
      const clashId = await findRunNearFacilityTime(selectedFacility.id, startTime);
      if (clashId) {
        Alert.alert(
          'Already on the board',
          'Someone already posted a run at this spot around that time.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'View run',
              onPress: () => router.replace({ pathname: '/run-details', params: { runId: clashId } }),
            },
          ]
        );
        return;
      }
    }

    const mp = isPickupFormat(selectedFormat)
      ? PICKUP_UNLIMITED_MAX_PLAYERS
      : parseInt(maxPlayers, 10);
    if (!isPickupFormat(selectedFormat) && (Number.isNaN(mp) || mp <= 0)) {
      Alert.alert('Max players', 'Enter a valid number of players.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('runs')
        .insert({
          facility_id: selectedFacility.id,
          start_time: startTime.toISOString(),
          format: selectedFormat,
          max_players: mp,
          duration_minutes: selectedDuration,
          price_cents: selectedPriceCents,
          tags: selectedTags.length > 0 ? selectedTags : null,
          created_by: user.id,
          status: 'active',
        })
        .select()
        .single();

      if (error) throw error;

      await supabase.from('run_participants').insert({
        run_id: data.id,
        user_id: user.id,
        checked_in: false,
      });

      successHaptic();
      Alert.alert('Success', 'Run created!', [
        {
          text: 'OK',
          onPress: () => router.replace('/(tabs)'),
        },
      ]);
    } catch (error: any) {
      console.error('Error creating run:', error);
      Alert.alert('Error', error.message || 'Failed to create run');
    } finally {
      setLoading(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const matchesSearch = (f: Facility) =>
    !q || f.name.toLowerCase().includes(q) || f.sport_type.toLowerCase().includes(q) || (f.address || '').toLowerCase().includes(q);

  type SectionKey = 'favorites' | 'recent' | 'nearby' | 'all';

  const groupedFacilities = useMemo((): { key: SectionKey; title: string; data: Facility[] }[] => {
    const favoriteIds = new Set(favoriteFacilities.map((f) => f.id));
    const recentIds = new Set(recentFacilityIds);
    const usedIds = new Set<string>();

    const favorites: Facility[] = [];
    favoriteFacilities.forEach((f) => {
      if (matchesSearch(f)) {
        favorites.push(f);
        usedIds.add(f.id);
      }
    });

    const recent: Facility[] = [];
    recentFacilityIds.forEach((id) => {
      if (usedIds.has(id)) return;
      const f = facilities.find((x) => x.id === id);
      if (f && matchesSearch(f)) {
        recent.push(f);
        usedIds.add(id);
      }
    });

    const withDistance = facilities
      .filter((f) => !usedIds.has(f.id) && matchesSearch(f))
      .map((f) => ({
        ...f,
        _distance: location
          ? calculateDistance(
              location.coords.latitude,
              location.coords.longitude,
              f.latitude,
              f.longitude
            )
          : Infinity,
      }))
      .sort((a, b) => a._distance - b._distance);

    const rest = withDistance.map(({ _distance, ...f }) => f);
    const nearby: Facility[] = location ? rest : [];
    const all: Facility[] = !location
      ? facilities.filter((f) => !usedIds.has(f.id) && matchesSearch(f)).sort((a, b) => a.name.localeCompare(b.name))
      : [];

    const sections: { key: SectionKey; title: string; data: Facility[] }[] = [];
    if (favorites.length > 0) sections.push({ key: 'favorites', title: 'Favorites', data: favorites });
    if (recent.length > 0) sections.push({ key: 'recent', title: 'Recently used', data: recent });
    if (nearby.length > 0) sections.push({ key: 'nearby', title: 'Nearby', data: nearby });
    if (all.length > 0) sections.push({ key: 'all', title: 'All facilities', data: all });

    return sections;
  }, [facilities, favoriteFacilities, recentFacilityIds, location, q]);

  const canCreate = selectedFacility && !loading;
  const startTime = selectedDate;
  const validationMessage = useMemo(() => {
    if (!selectedFacility) return 'Select a facility to continue.';
    if (startTime < new Date()) return 'Pick a future date and time.';
    return null;
  }, [selectedFacility, startTime]);
  const progressSteps = useMemo(() => {
    return [
      { key: 'facility', label: 'Court', done: !!selectedFacility },
      { key: 'when', label: 'When', done: startTime >= new Date() },
      { key: 'review', label: 'Post', done: !!selectedFacility && startTime >= new Date() },
    ];
  }, [selectedFacility, startTime]);
  const isPickup = isPickupFormat(selectedFormat);
  const maxPlayersPreview = (() => {
    if (isPickup) return PICKUP_UNLIMITED_MAX_PLAYERS;
    const mp = parseInt(maxPlayers, 10);
    if (!Number.isNaN(mp) && mp > 0) return mp;
    return parseInt(getDefaultMaxPlayersForFormat(selectedFormat), 10);
  })();

  return (
    <View style={styles.container}>
      <ChatPitchBackground />
      {/* Header */}
      <ScreenHeader title={rematchRunId ? 'Same time next week' : 'Create Run'} />
      {rematchRunId ? (
        <Text style={styles.rematchHint}>
          Court, format, and fee are ready for {formatWhenPreview(selectedDate)}. Confirm and post — or open More details to tweak.
        </Text>
      ) : null}
      {existingNextRunId ? (
        <TouchableOpacity
          style={styles.existingNextBanner}
          onPress={() =>
            router.replace({ pathname: '/run-details', params: { runId: existingNextRunId } })
          }
          activeOpacity={0.85}
        >
          <Ionicons name="checkmark-circle" size={18} color="#34C759" />
          <Text style={styles.existingNextBannerText}>This slot is already posted. View that run.</Text>
        </TouchableOpacity>
      ) : null}
      <View style={styles.progressContainer}>
        {progressSteps.map((step, index) => (
          <View key={step.key} style={styles.progressStep}>
            <View style={[styles.progressDot, step.done && styles.progressDotDone]}>
              <Text style={[styles.progressDotText, step.done && styles.progressDotTextDone]}>{index + 1}</Text>
            </View>
            <Text style={[styles.progressLabel, step.done && styles.progressLabelDone]}>{step.label}</Text>
          </View>
        ))}
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Court */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderPill}>
              <Ionicons name="location-outline" size={14} color={Colors.accent} />
              <Text style={styles.sectionHeaderPillText}>Court</Text>
            </View>
            <Text style={styles.sectionHeaderSubtitle}>Where you’re playing</Text>
          </View>

          {selectedFacility && !facilityPickerOpen ? (
            <TouchableOpacity
              style={styles.selectedFacilityChip}
              onPress={() => {
                mediumHaptic();
                setFacilityPickerOpen(true);
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.facilityIcon, styles.facilityIconSelected]}>
                <Ionicons name="location" size={16} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.facilityNameSelected}>{selectedFacility.name}</Text>
                <Text style={styles.facilityType}>{selectedFacility.sport_type}</Text>
              </View>
              <Text style={styles.changeFacilityText}>Change</Text>
            </TouchableOpacity>
          ) : (
            <>
              <Text style={styles.label}>Facility</Text>
              <View style={[styles.inputContainer, searchFocused && styles.inputContainerFocused]}>
                <Ionicons name="search" size={18} color={Colors.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search facilities..."
                  placeholderTextColor={Colors.textMuted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView style={styles.facilityList} nestedScrollEnabled>
                {groupedFacilities.map((section) => (
                  <View key={section.key} style={styles.sectionGroup}>
                    <View style={styles.sectionHeader}>
                      <Ionicons
                        name={
                          section.key === 'favorites'
                            ? 'heart'
                            : section.key === 'recent'
                              ? 'time'
                              : section.key === 'nearby'
                                ? 'navigate'
                                : 'business'
                        }
                        size={14}
                        color={Colors.textMuted}
                      />
                      <Text style={styles.sectionTitle}>{section.title}</Text>
                    </View>
                    {section.data.map((facility) => {
                      const isSelected = selectedFacility?.id === facility.id;
                      return (
                        <TouchableOpacity
                          key={facility.id}
                          style={[styles.facilityItem, isSelected && styles.facilityItemSelected]}
                          onPress={() => {
                            mediumHaptic();
                            setSelectedFacility(facility);
                            setFacilityPickerOpen(false);
                            setSearchQuery('');
                          }}
                          activeOpacity={0.7}
                        >
                          <View style={styles.facilityItemLeft}>
                            <View style={[styles.facilityIcon, isSelected && styles.facilityIconSelected]}>
                              <Ionicons
                                name="location"
                                size={16}
                                color={isSelected ? '#fff' : Colors.accent}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.facilityName, isSelected && styles.facilityNameSelected]}>
                                {facility.name}
                              </Text>
                              <Text style={styles.facilityType}>{facility.sport_type}</Text>
                            </View>
                          </View>
                          {isSelected && (
                            <Ionicons name="checkmark-circle" size={22} color={Colors.accent} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
                {groupedFacilities.length === 0 && (
                  <View style={styles.emptyFacilities}>
                    <Ionicons name="search-outline" size={28} color={Colors.textMuted} />
                    <Text style={styles.emptyFacilitiesText}>No facilities found</Text>
                  </View>
                )}
              </ScrollView>
            </>
          )}
        </View>

        {/* When */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderPill}>
              <Ionicons name="time-outline" size={14} color="#5ac8fa" />
              <Text style={styles.sectionHeaderPillText}>When</Text>
            </View>
            <Text style={styles.sectionHeaderSubtitle}>Pick a time and post</Text>
          </View>

          <Text style={styles.labelSmall}>Quick picks</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
          >
            {[
              { key: 'tonight', label: 'Tonight', offsetDays: 0, hour: 19, minute: 30 },
              { key: 'tomorrow', label: 'Tomorrow', offsetDays: 1, hour: 19, minute: 30 },
              { key: 'weekend', label: 'This Saturday', offsetToSaturday: true, hour: 11, minute: 0 },
            ].map((preset) => (
              <TouchableOpacity
                key={preset.key}
                style={styles.chip}
                activeOpacity={0.7}
                onPress={() => {
                  mediumHaptic();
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
                  setSelectedDate(next);
                }}
              >
                <Text style={styles.chipText}>{preset.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => { mediumHaptic(); setShowDatePicker(true); }}
            activeOpacity={0.7}
          >
            <View style={styles.dateLeft}>
              <View style={styles.dateIcon}>
                <Ionicons name="calendar" size={18} color={Colors.accent} />
              </View>
              <Text style={styles.dateText}>
                {selectedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                {'  ·  '}
                {selectedDate.toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
          </TouchableOpacity>

          <Text style={styles.helperText}>
            You can adjust this any time before players join.
          </Text>

          <Text style={styles.labelSmall}>Quick times</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
          >
            {[18, 19, 19.5, 20, 20.5].map((slot) => {
              const hours = Math.floor(slot);
              const minutes = slot % 1 === 0.5 ? 30 : 0;
              const labelDate = new Date(selectedDate);
              labelDate.setHours(hours, minutes, 0, 0);
              const label = labelDate.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              });
              return (
                <TouchableOpacity
                  key={slot}
                  style={styles.chip}
                  activeOpacity={0.7}
                  onPress={() => {
                    mediumHaptic();
                    const next = new Date(selectedDate);
                    next.setHours(hours, minutes, 0, 0);
                    setSelectedDate(next);
                  }}
                >
                  <Text style={styles.chipText}>{label}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={styles.chip}
              activeOpacity={0.7}
              onPress={() => {
                mediumHaptic();
                setShowDatePicker(true);
              }}
            >
              <Text style={styles.chipText}>Custom…</Text>
            </TouchableOpacity>
          </ScrollView>

          <Text style={styles.scheduleSummary}>
            You’re scheduling:{' '}
            {selectedDate.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}{' · '}
            {selectedDate.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}
          </Text>
        </View>

        <Modal
          visible={showDatePicker || showTimePicker}
          transparent
          animationType="slide"
          onRequestClose={() => { setShowDatePicker(false); setShowTimePicker(false); }}
        >
          <Pressable
            style={styles.datePickerOverlay}
            onPress={() => { setShowDatePicker(false); setShowTimePicker(false); }}
          >
            <Pressable style={styles.datePickerSheet} onPress={(e) => e.stopPropagation()}>
              <View style={styles.datePickerHeader}>
                <Text style={styles.datePickerTitle}>Select Date & Time</Text>
                <TouchableOpacity
                  onPress={() => { setShowDatePicker(false); setShowTimePicker(false); mediumHaptic(); }}
                  style={styles.datePickerDoneBtn}
                >
                  <Text style={styles.datePickerDoneText}>Done</Text>
                </TouchableOpacity>
              </View>
              {Platform.OS === 'ios' ? (
                <DateTimePicker
                  value={selectedDate}
                  mode="datetime"
                  display="spinner"
                  onChange={(_, date) => date && setSelectedDate(date)}
                  minimumDate={new Date()}
                  minuteInterval={5}
                />
              ) : (
                <>
                  <Text style={styles.datePickerLabel}>Date</Text>
                  <DateTimePicker
                    value={selectedDate}
                    mode="date"
                    display="spinner"
                    onChange={(_, date) => date && setSelectedDate(date)}
                    minimumDate={new Date()}
                  />
                  <Text style={styles.datePickerLabel}>Time</Text>
                  <DateTimePicker
                    value={selectedDate}
                    mode="time"
                    display="spinner"
                    onChange={(_, date) => {
                      if (date) {
                        const d = new Date(selectedDate);
                        d.setHours(date.getHours());
                        d.setMinutes(date.getMinutes());
                        setSelectedDate(d);
                      }
                    }}
                    minuteInterval={5}
                  />
                </>
              )}
            </Pressable>
          </Pressable>
        </Modal>

        {/* More details */}
        <View style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.moreDetailsToggle}
            onPress={() => {
              mediumHaptic();
              setMoreDetailsExpanded((v) => !v);
            }}
            activeOpacity={0.85}
          >
            <View style={styles.moreDetailsToggleLeft}>
              <Ionicons name="options-outline" size={16} color={Colors.accent} />
              <Text style={styles.moreDetailsTitle}>More details</Text>
            </View>
            <Text style={styles.moreDetailsSummary}>
              {selectedFormat} · {isPickup ? 'Unlimited' : `${maxPlayersPreview}`} ·{' '}
              {selectedPriceCents === 0 ? 'Free' : `$${(selectedPriceCents / 100).toFixed(0)}`}
            </Text>
            <Ionicons
              name={moreDetailsExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color="rgba(255,255,255,0.45)"
            />
          </TouchableOpacity>

          {moreDetailsExpanded ? (
            <View style={styles.moreDetailsBody}>
              <Text style={styles.label}>Format</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {FORMATS.map((format) => {
                  const isSelected = selectedFormat === format;
                  return (
                    <TouchableOpacity
                      key={format}
                      style={[styles.chip, isSelected && styles.chipSelected]}
                      onPress={() => {
                        mediumHaptic();
                        setSelectedFormat(format);
                        setMaxPlayers(getDefaultMaxPlayersForFormat(format));
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                        {format}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>Max players</Text>
              <TextInput
                style={[styles.input, isPickup && { opacity: 0.75 }]}
                value={isPickup ? 'Unlimited' : maxPlayers}
                onChangeText={setMaxPlayers}
                keyboardType="numeric"
                placeholder={getDefaultMaxPlayersForFormat(selectedFormat)}
                placeholderTextColor={Colors.textMuted}
                editable={!isPickup}
              />

              <Text style={styles.label}>Entry fee</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {PRICE_OPTIONS.map((opt) => {
                  const isSelected = selectedPriceCents === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.chip, isSelected && styles.chipSelected]}
                      onPress={() => {
                        mediumHaptic();
                        setSelectedPriceCents(opt.value);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>Duration</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {DURATIONS.map((duration) => {
                  const isSelected = selectedDuration === duration.value;
                  return (
                    <TouchableOpacity
                      key={duration.value}
                      style={[styles.chip, isSelected && styles.chipSelected]}
                      onPress={() => {
                        mediumHaptic();
                        setSelectedDuration(duration.value);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                        {duration.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.endTimePreview}>
                <Ionicons name="time-outline" size={16} color={Colors.accent} />
                <Text style={styles.endTimeText}>
                  Ends around{' '}
                  {new Date(selectedDate.getTime() + selectedDuration * 60000).toLocaleTimeString(
                    'en-US',
                    { hour: 'numeric', minute: '2-digit', hour12: true }
                  )}
                </Text>
              </View>

              <Text style={styles.label}>
                Tags <Text style={styles.optionalLabel}>Optional</Text>
              </Text>
              {(Object.keys(tagSuggestions) as RunTagCategory[]).map((category) => {
                const tags = tagSuggestions[category];
                if (tags.length === 0) return null;
                return (
                  <View key={category} style={styles.tagCategory}>
                    <Text style={styles.tagCategoryLabel}>{getCategoryDisplayName(category)}</Text>
                    <View style={styles.tagGrid}>
                      {tags.map((tag) => {
                        const isSelected = selectedTags.includes(tag.tag_name);
                        return (
                          <TouchableOpacity
                            key={tag.tag_name}
                            style={[
                              styles.tagChip,
                              isSelected && { backgroundColor: tag.color, borderColor: tag.color },
                            ]}
                            onPress={() => toggleTag(tag.tag_name)}
                            activeOpacity={0.7}
                          >
                            {tag.icon ? (
                              <Ionicons
                                name={tag.icon as any}
                                size={13}
                                color={isSelected ? '#fff' : tag.color}
                                style={styles.tagIcon}
                              />
                            ) : null}
                            <Text style={[styles.tagText, isSelected && styles.tagTextSelected]}>
                              {tag.display_name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>

        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <Ionicons name="eye-outline" size={16} color={Colors.accent} />
            <Text style={styles.previewTitle}>Run Preview</Text>
          </View>
          <Text style={styles.previewFacility}>{selectedFacility?.name || 'Select a facility'}</Text>
          <Text style={styles.previewMeta}>
            {selectedFormat} • {isPickup ? 'Unlimited players' : `${maxPlayersPreview} players`} • {new Date(selectedDate.getTime() + selectedDuration * 60000).toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })} end
          </Text>
          <Text style={styles.previewMetaMuted}>
            {selectedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at{' '}
            {selectedDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}{' '}
            • {selectedPriceCents === 0 ? 'Free entry' : `$${(selectedPriceCents / 100).toFixed(0)} entry`}
          </Text>
        </View>

        {validationMessage && (
          <View style={styles.validationBanner}>
            <Ionicons name="alert-circle-outline" size={15} color={Colors.warning} />
            <Text style={styles.validationText}>{validationMessage}</Text>
          </View>
        )}

      </ScrollView>

      {/* Sticky bottom action */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomSummary}>
          <Text style={styles.bottomSummaryTitle}>
            {selectedFacility?.name || 'Select a facility'}
          </Text>
          <Text style={styles.bottomSummaryMeta} numberOfLines={2}>
            {selectedFormat}{' · '}
            {isPickup ? 'Unlimited players' : `${maxPlayersPreview} players`}{' · '}
            {selectedDate.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}{' · '}
            {selectedDate.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}{' · '}
            {selectedPriceCents === 0
              ? 'Free entry'
              : `$${(selectedPriceCents / 100).toFixed(0)} entry`}
          </Text>
        </View>
        <AnimatedPressable
          scaleValue={0.96}
          haptic
          style={[
            styles.bottomCreateBtn,
            (!canCreate || loading) && styles.bottomCreateBtnDisabled,
          ]}
          onPress={handleCreateRun}
          disabled={!canCreate || loading}
          activeOpacity={1}
        >
          <LinearGradient
            colors={
              canCreate && !loading
                ? ['#34C759', '#1B7A42']
                : ['rgba(52,199,89,0.3)', 'rgba(27,122,66,0.3)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.bottomCreateBtnGradient}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="add-circle" size={18} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.bottomCreateBtnText}>Create Run</Text>
              </>
            )}
          </LinearGradient>
        </AnimatedPressable>
      </View>
    </View>
  );
}

export default function CreateRunScreen() {
  return (
    <LocationProvider>
      <CreateRunScreenContent />
    </LocationProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CHAT_PITCH_BASE,
  },
  rematchHint: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    color: 'rgba(255,255,255,0.5)',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  existingNextBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.28)',
  },
  existingNextBannerText: {
    flex: 1,
    color: '#34C759',
    fontSize: 13,
    fontWeight: '700',
  },


  // ── Content ─────────────────────────────────────────────
  progressContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceCardBorder,
    backgroundColor: Colors.surfaceCard,
  },
  progressStep: {
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  progressDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressDotDone: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  progressDotText: {
    fontSize: 11,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
  },
  progressDotTextDone: {
    color: '#fff',
  },
  progressLabel: {
    fontSize: 10,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  progressLabelDone: {
    color: Colors.textSecondary,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingBottom: 120,
  },

  // ── Step indicators ─────────────────────────────────────
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 12,
    gap: 10,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontSize: FontSize.micro,
    fontWeight: FontWeight.bold,
    color: Colors.accent,
  },
  stepLabel: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  requiredLabel: {
    fontSize: 11,
    color: Colors.accent,
    fontWeight: FontWeight.semiBold,
    textTransform: 'uppercase',
    marginLeft: 6,
  },
  priceHint: {
    fontSize: 13,
    color: Colors.textMuted,
    marginBottom: 10,
    marginTop: -4,
  },
  optionalLabel: {
    fontSize: FontSize.micro,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },

  // ── Search input ────────────────────────────────────────
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    gap: 10,
    marginBottom: 12,
  },
  inputContainerFocused: {
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.bgCardElevated,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textPrimary,
    paddingVertical: 14,
  },

  // ── Facility list ───────────────────────────────────────
  facilityList: {
    maxHeight: 260,
    marginBottom: 4,
  },
  sectionGroup: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  facilityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: Colors.bgCard,
  },
  facilityItemSelected: {
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.accentSubtle,
  },
  facilityItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  facilityIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facilityIconSelected: {
    backgroundColor: Colors.accent,
  },
  facilityName: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textPrimary,
  },
  facilityNameSelected: {
    color: Colors.accent,
    fontWeight: FontWeight.bold,
  },
  facilityType: {
    fontSize: FontSize.caption,
    color: Colors.textMuted,
    marginTop: 2,
  },
  emptyFacilities: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyFacilitiesText: {
    fontSize: FontSize.bodySmall,
    color: Colors.textMuted,
    fontWeight: FontWeight.semiBold,
  },

  // ── Date button ─────────────────────────────────────────
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 4,
  },
  dateLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dateIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textPrimary,
  },
  datePickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  datePickerSheet: {
    backgroundColor: Colors.surfaceCard,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 34,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  datePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  datePickerTitle: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  datePickerDoneBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: Colors.accent,
    borderRadius: 12,
  },
  datePickerDoneText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
  datePickerLabel: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    marginTop: 12,
    marginBottom: 4,
    textTransform: 'uppercase',
  },

  // ── Chips (Format / Duration) ───────────────────────────
  chipScroll: {
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.bgCard,
    marginRight: 8,
  },
  chipSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  chipText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
  },
  chipTextSelected: {
    color: '#fff',
    fontWeight: FontWeight.bold,
  },

  // ── End time preview ────────────────────────────────────
  endTimePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.accentSubtle,
    padding: 12,
    borderRadius: 10,
    marginBottom: 4,
  },
  endTimeText: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.accent,
  },

  // ── Tags ────────────────────────────────────────────────
  tagHint: {
    fontSize: FontSize.bodySmall,
    color: Colors.textMuted,
    marginBottom: 16,
    marginTop: -4,
  },
  tagCategory: {
    marginBottom: 16,
  },
  tagCategoryLabel: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.textTertiary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tagGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.bgCard,
  },
  tagIcon: {
    marginRight: 5,
  },
  tagText: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
  },
  tagTextSelected: {
    color: '#fff',
    fontWeight: FontWeight.bold,
  },
  selectedTagsPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.accentSubtle,
    padding: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  selectedTagsLabel: {
    fontSize: FontSize.bodySmall,
    color: Colors.accent,
    fontWeight: FontWeight.semiBold,
  },
  previewCard: {
    marginTop: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 14,
    padding: 14,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  previewTitle: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  previewFacility: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  previewMeta: {
    fontSize: FontSize.bodySmall,
    color: Colors.textSecondary,
    fontWeight: FontWeight.semiBold,
    marginBottom: 2,
  },
  previewMetaMuted: {
    fontSize: FontSize.caption,
    color: Colors.textMuted,
  },
  validationBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,149,0,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,149,0,0.25)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  validationText: {
    fontSize: FontSize.caption,
    color: Colors.warning,
    fontWeight: FontWeight.semiBold,
  },

  // ── Create button ───────────────────────────────────────
  createButton: {
    marginTop: 28,
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  createButtonDisabled: {
    shadowOpacity: 0,
    elevation: 0,
  },
  createButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  createButtonText: {
    color: '#fff',
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
  },

  // Shared helpers / sections
  helperText: {
    fontSize: FontSize.bodySmall,
    color: Colors.textMuted,
    marginTop: 6,
    marginBottom: 10,
  },
  sectionCard: {
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    backgroundColor: Colors.surfaceCard,
  },
  selectedFacilityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.28)',
  },
  changeFacilityText: {
    color: Colors.accent,
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.bold,
  },
  moreDetailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  moreDetailsToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  moreDetailsTitle: {
    color: '#fff',
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
  },
  moreDetailsSummary: {
    flex: 1,
    textAlign: 'right',
    color: 'rgba(255,255,255,0.45)',
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
  },
  moreDetailsBody: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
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
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionHeaderSubtitle: {
    fontSize: FontSize.bodySmall,
    color: Colors.textSecondary,
  },
  labelSmall: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    marginTop: 4,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scheduleSummary: {
    marginTop: 10,
    fontSize: FontSize.bodySmall,
    color: Colors.textSecondary,
    fontWeight: FontWeight.semiBold,
  },
  sectionDivider: {
    marginVertical: 12,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },

  // ── Sticky bottom action ──────────────────────────────
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceCardBorder,
    backgroundColor: Colors.surfaceCard,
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
    fontWeight: '600',
  },
  bottomCreateBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#34C759',
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  bottomCreateBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  bottomCreateBtnGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomCreateBtnText: {
    color: '#0a1a10',
    fontWeight: '900',
    fontSize: 15,
  },
});
