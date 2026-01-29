import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../src/contexts/AuthContext';
import { LocationProvider, useLocation } from '../src/contexts/LocationContext';
import { Facility, RunTagSuggestion, RunTagCategory } from '../src/types';
import { supabase } from '../src/services/supabase';
import { getTagSuggestionsByCategory, getCategoryDisplayName, DEFAULT_TAG_SUGGESTIONS } from '../src/services/runTags';

const FORMATS = ['5v5', '7v7', '11v11', 'Singles', 'Doubles', 'Pickup'];
const DURATIONS = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 90, label: '1.5 hours' },
  { value: 120, label: '2 hours' },
  { value: 150, label: '2.5 hours' },
  { value: 180, label: '3 hours' },
];

function CreateRunScreenContent() {
  const router = useRouter();
  const { user } = useAuth();
  const { location } = useLocation();
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedFormat, setSelectedFormat] = useState(FORMATS[0]);
  const [selectedDuration, setSelectedDuration] = useState(90); // Default 90 minutes
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<Record<RunTagCategory, RunTagSuggestion[]>>({
    intensity: [],
    skill: [],
    social: [],
    equipment: [],
    special: [],
  });
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchFacilities();
    fetchTagSuggestions();
  }, []);

  const fetchTagSuggestions = async () => {
    try {
      const grouped = await getTagSuggestionsByCategory();
      setTagSuggestions(grouped);
    } catch (error) {
      console.error('Error fetching tag suggestions:', error);
      // Use default tags as fallback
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

    setLoading(true);
    try {
      let maxPlayers = 10;
      if (selectedFormat.includes('5v5')) maxPlayers = 10;
      else if (selectedFormat.includes('7v7')) maxPlayers = 14;
      else if (selectedFormat.includes('11v11')) maxPlayers = 22;
      else if (selectedFormat === 'Singles') maxPlayers = 2;
      else if (selectedFormat === 'Doubles') maxPlayers = 4;

      const { data, error } = await supabase
        .from('runs')
        .insert({
          facility_id: selectedFacility.id,
          start_time: startTime.toISOString(),
          format: selectedFormat,
          max_players: maxPlayers,
          duration_minutes: selectedDuration,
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

  const filteredFacilities = facilities.filter((facility) =>
    facility.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Create Run</Text>
      </View>

      <ScrollView style={styles.content}>
        <Text style={styles.label}>Select Facility</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search facilities..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        <ScrollView style={styles.facilityList} nestedScrollEnabled>
          {filteredFacilities.map((facility) => (
            <TouchableOpacity
              key={facility.id}
              style={[
                styles.facilityItem,
                selectedFacility?.id === facility.id && styles.facilityItemSelected,
              ]}
              onPress={() => setSelectedFacility(facility)}
            >
              <Text style={styles.facilityName}>{facility.name}</Text>
              <Text style={styles.facilityType}>{facility.sport_type}</Text>
              {selectedFacility?.id === facility.id && (
                <Ionicons name="checkmark-circle" size={24} color="#007AFF" />
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.label}>Date & Time</Text>
        <TouchableOpacity
          style={styles.dateButton}
          onPress={() => setShowDatePicker(true)}
        >
          <Text style={styles.dateText}>
            {selectedDate.toLocaleDateString()} at{' '}
            {selectedDate.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}
          </Text>
          <Ionicons name="calendar" size={20} color="#666" />
        </TouchableOpacity>

        {showDatePicker && (
          <DateTimePicker
            value={selectedDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, date) => {
              setShowDatePicker(Platform.OS === 'ios');
              if (date) {
                setSelectedDate(date);
                if (Platform.OS === 'android') {
                  setShowTimePicker(true);
                }
              }
            }}
            minimumDate={new Date()}
          />
        )}

        {showTimePicker && (
          <DateTimePicker
            value={selectedDate}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, date) => {
              setShowTimePicker(Platform.OS === 'ios');
              if (date) {
                const newDate = new Date(selectedDate);
                newDate.setHours(date.getHours());
                newDate.setMinutes(date.getMinutes());
                setSelectedDate(newDate);
              }
            }}
          />
        )}

        <Text style={styles.label}>Format</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.formatList}>
          {FORMATS.map((format) => (
            <TouchableOpacity
              key={format}
              style={[
                styles.formatChip,
                selectedFormat === format && styles.formatChipSelected,
              ]}
              onPress={() => setSelectedFormat(format)}
            >
              <Text
                style={[
                  styles.formatText,
                  selectedFormat === format && styles.formatTextSelected,
                ]}
              >
                {format}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.label}>Expected Duration</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.formatList}>
          {DURATIONS.map((duration) => (
            <TouchableOpacity
              key={duration.value}
              style={[
                styles.formatChip,
                selectedDuration === duration.value && styles.formatChipSelected,
              ]}
              onPress={() => setSelectedDuration(duration.value)}
            >
              <Text
                style={[
                  styles.formatText,
                  selectedDuration === duration.value && styles.formatTextSelected,
                ]}
              >
                {duration.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        
        {/* Show estimated end time */}
        <View style={styles.endTimePreview}>
          <Ionicons name="time-outline" size={18} color="#666" />
          <Text style={styles.endTimeText}>
            Ends around{' '}
            {new Date(selectedDate.getTime() + selectedDuration * 60000).toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            })}
          </Text>
        </View>

        <Text style={styles.label}>Tags (Optional)</Text>
        <Text style={styles.tagHint}>Help players find your run by adding relevant tags</Text>
        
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
                    >
                      {tag.icon && (
                        <Ionicons
                          name={tag.icon as any}
                          size={14}
                          color={isSelected ? '#fff' : tag.color}
                          style={styles.tagIcon}
                        />
                      )}
                      <Text
                        style={[
                          styles.tagText,
                          isSelected && styles.tagTextSelected,
                        ]}
                      >
                        {tag.display_name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })}

        {selectedTags.length > 0 && (
          <View style={styles.selectedTagsPreview}>
            <Text style={styles.selectedTagsLabel}>Selected: {selectedTags.length} tag{selectedTags.length !== 1 ? 's' : ''}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.createButton, loading && styles.createButtonDisabled]}
          onPress={handleCreateRun}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.createButtonText}>Create Run</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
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
    backgroundColor: '#fff',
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
  },
  content: {
    flex: 1,
    padding: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    marginTop: 16,
    color: '#000',
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  facilityList: {
    maxHeight: 200,
    marginBottom: 16,
  },
  facilityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 8,
  },
  facilityItemSelected: {
    borderColor: '#007AFF',
    backgroundColor: '#F0F8FF',
  },
  facilityName: {
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
  },
  facilityType: {
    fontSize: 14,
    color: '#666',
    marginRight: 8,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
  },
  dateText: {
    fontSize: 16,
    color: '#000',
  },
  formatList: {
    marginBottom: 24,
  },
  formatChip: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ddd',
    marginRight: 8,
  },
  formatChipSelected: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  formatText: {
    fontSize: 16,
    color: '#000',
  },
  formatTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  createButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  createButtonDisabled: {
    opacity: 0.6,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  endTimePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  endTimeText: {
    fontSize: 14,
    color: '#666',
  },
  tagHint: {
    fontSize: 13,
    color: '#8e8e93',
    marginBottom: 12,
    marginTop: -8,
  },
  tagCategory: {
    marginBottom: 16,
  },
  tagCategoryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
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
    borderColor: '#ddd',
    backgroundColor: '#fff',
  },
  tagIcon: {
    marginRight: 4,
  },
  tagText: {
    fontSize: 13,
    color: '#333',
  },
  tagTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  selectedTagsPreview: {
    backgroundColor: '#f0f8ff',
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
  },
  selectedTagsLabel: {
    fontSize: 13,
    color: '#007AFF',
    fontWeight: '500',
  },
});
