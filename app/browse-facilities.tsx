import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LocationProvider, useLocation } from '../src/contexts/LocationContext';
import { Facility } from '../src/types';
import {
  isFacilityOpen,
  getFacilitiesPaginated,
  FACILITY_PAGE_SIZE,
  getFacilityUpcomingSummary,
  FacilityNextRun,
} from '../src/services/facilities';
import { calculateDistance } from '../src/utils/distance';
import { mediumHaptic } from '../src/utils/haptics';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { openDirections } from '../src/utils/directions';
import { EmptyState } from '../src/components/EmptyState';
import { AnimatedListItem } from '../src/components/AnimatedList';
import { FacilityCard, FacilityWithExtras } from '../src/components/FacilityCard';
import { ChatPitchBackground, CHAT_PITCH_BASE } from '../src/components/ChatPitchBackground';
import { Colors } from '../src/styles/typography';

type SortOption = 'name' | 'distance' | 'runs';

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

function BrowseFacilitiesContent() {
  const router = useRouter();
  const { location } = useLocation();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [runCounts, setRunCounts] = useState<Record<string, number>>({});
  const [nextRunByFacility, setNextRunByFacility] = useState<Record<string, FacilityNextRun>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [selectedSportTypes, setSelectedSportTypes] = useState<Set<string>>(new Set());
  const [openNowFilter, setOpenNowFilter] = useState(false);

  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    fetchFacilities();
    fetchRunCounts();
  }, []);

  const fetchFacilities = async (append = false) => {
    if (append) setLoadingMore(true);
    try {
      const offset = append ? facilities.length : 0;
      const { data, hasMore: more } = await getFacilitiesPaginated(offset, FACILITY_PAGE_SIZE);
      setFacilities((prev) => (append ? [...prev, ...data] : data));
      setHasMore(more);
    } catch (error) {
      console.error('Error fetching facilities:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) fetchFacilities(true);
  }, [loadingMore, hasMore, facilities.length]);

  const fetchRunCounts = async () => {
    try {
      const { counts, nextByFacility } = await getFacilityUpcomingSummary();
      setRunCounts(counts);
      setNextRunByFacility(nextByFacility);
    } catch (error) {
      console.error('Error fetching run counts:', error);
      setRunCounts({});
      setNextRunByFacility({});
    }
  };

  const facilitiesWithExtras = useMemo((): FacilityWithExtras[] => {
    return facilities.map((f) => {
      const distance = location
        ? calculateDistance(
            location.coords.latitude,
            location.coords.longitude,
            f.latitude,
            f.longitude
          )
        : undefined;
      const next = nextRunByFacility[f.id];
      return {
        ...f,
        distance,
        is_open: isFacilityOpen(f),
        upcoming_runs_count: runCounts[f.id] || 0,
        next_run_time: next?.start_time,
        next_run_format: next?.format,
        next_run_player_count: next?.player_count,
        next_run_max_players: next?.max_players,
      };
    });
  }, [facilities, location, runCounts, nextRunByFacility]);

  const availableSportTypes = useMemo(() => {
    const sports = new Set<string>();
    facilities.forEach((f) => {
      if (f.sport_type) sports.add(f.sport_type.toLowerCase());
    });
    return Array.from(sports).sort();
  }, [facilities]);

  const filtered = useMemo(() => {
    return facilitiesWithExtras.filter((f) => {
      const q = debouncedSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.sport_type.toLowerCase().includes(q) ||
        (f.address || '').toLowerCase().includes(q);

      const matchesSportType =
        selectedSportTypes.size === 0 ||
        selectedSportTypes.has(f.sport_type.toLowerCase());
      const matchesOpenNow = !openNowFilter || f.is_open;

      return matchesSearch && matchesSportType && matchesOpenNow;
    });
  }, [facilitiesWithExtras, debouncedSearch, selectedSportTypes, openNowFilter]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sortBy === 'distance') {
      list.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    } else if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'runs') {
      list.sort(
        (a, b) =>
          (b.upcoming_runs_count ?? 0) - (a.upcoming_runs_count ?? 0)
      );
    }
    return list;
  }, [filtered, sortBy]);

  const toggleSportType = (sport: string) => {
    mediumHaptic();
    const newSet = new Set(selectedSportTypes);
    if (newSet.has(sport)) newSet.delete(sport);
    else newSet.add(sport);
    setSelectedSportTypes(newSet);
  };

  const clearFilters = () => {
    mediumHaptic();
    setSearchQuery('');
    setSelectedSportTypes(new Set());
    setOpenNowFilter(false);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedSportTypes.size > 0 ||
    openNowFilter;

  const onRefresh = () => {
    setRefreshing(true);
    setHasMore(true);
    fetchFacilities();
    fetchRunCounts();
  };

  const renderItem = useCallback(
    ({ item, index }: { item: FacilityWithExtras; index: number }) => (
      <AnimatedListItem index={index}>
        <FacilityCard
          facility={item}
          variant="list"
          onPress={() =>
            router.push({
              pathname: '/facility/[facilityId]',
              params: { facilityId: item.id },
            })
          }
          onLongPress={() =>
            openDirections({
              latitude: item.latitude,
              longitude: item.longitude,
              address: item.address,
              label: item.name,
            })
          }
        />
      </AnimatedListItem>
    ),
    [router]
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ChatPitchBackground />
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ChatPitchBackground />
      <ScreenHeader
        title="Browse Facilities"
        actions={[
          {
            icon: 'map',
            onPress: () => router.push('/map-browse'),
            color: '#34C759',
          },
        ]}
      />

      <View style={styles.controlsPanel}>
      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, sport, or address..."
          placeholderTextColor="rgba(255,255,255,0.5)"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearSearch}>
            <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filters - always visible */}
      <View style={styles.filtersSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersRow}
        >
          <TouchableOpacity
            style={[styles.filterChip, openNowFilter && styles.filterChipActive]}
            onPress={() => {
              mediumHaptic();
              setOpenNowFilter(!openNowFilter);
            }}
          >
            <Ionicons name="time" size={14} color={openNowFilter ? '#fff' : '#34C759'} />
            <Text style={[styles.filterChipText, openNowFilter && styles.filterChipTextActive]}>
              Open Now
            </Text>
          </TouchableOpacity>
          {availableSportTypes.map((sport) => {
            const isSelected = selectedSportTypes.has(sport);
            return (
              <TouchableOpacity
                key={sport}
                style={[styles.filterChip, isSelected && styles.filterChipActive]}
                onPress={() => toggleSportType(sport)}
              >
                <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                  {sport.charAt(0).toUpperCase() + sport.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Sort */}
        <View style={styles.sortRow}>
          <Text style={styles.sortLabel}>Sort:</Text>
          {(['distance', 'name', 'runs'] as SortOption[]).map((opt) => (
            <TouchableOpacity
              key={opt}
              style={[styles.sortChip, sortBy === opt && styles.sortChipActive]}
              onPress={() => {
                mediumHaptic();
                setSortBy(opt);
              }}
            >
              <Text style={[styles.sortChipText, sortBy === opt && styles.sortChipTextActive]}>
                {opt === 'distance' ? 'Nearest' : opt === 'name' ? 'Name' : 'Most Runs'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {hasActiveFilters && (
          <TouchableOpacity onPress={clearFilters} style={styles.clearFilters}>
            <Ionicons name="close-circle" size={14} color="#34C759" />
            <Text style={styles.clearFiltersText}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
      </View>

      <FlatList
        data={sorted}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={
          sorted.length === 0 ? styles.emptyContainer : styles.listContent
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} progressBackgroundColor={CHAT_PITCH_BASE} />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.loadingMore}>
              <ActivityIndicator size="small" color="#34C759" />
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            iconColor="rgba(52,199,89,0.5)"
            title={hasActiveFilters ? 'No facilities match' : 'Nobody’s pulled up nearby'}
            subtitle={
              hasActiveFilters
                ? 'Try adjusting your search or filters.'
                : 'Browse the map or check Discover for upcoming matches.'
            }
            action={
              hasActiveFilters
                ? { label: 'Clear filters', icon: 'close-circle', onPress: clearFilters }
                : { label: 'Open Discover', icon: 'football-outline', onPress: () => router.push('/(tabs)') }
            }
          />
        }
      />
    </View>
  );
}

export default function BrowseFacilitiesScreen() {
  return (
    <LocationProvider>
      <BrowseFacilitiesContent />
    </LocationProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CHAT_PITCH_BASE },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: CHAT_PITCH_BASE,
  },
  controlsPanel: {
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 18,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 10,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 0 },
  clearSearch: { padding: 4 },
  filtersSection: { paddingHorizontal: 2, paddingBottom: 2 },
  filtersRow: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  filterChipActive: { backgroundColor: '#34C759', borderColor: '#34C759' },
  filterChipText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
  filterChipTextActive: { color: '#fff', fontWeight: '700' },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  sortLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600' },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  sortChipActive: { backgroundColor: 'rgba(52,199,89,0.2)', borderWidth: 1, borderColor: '#34C759' },
  sortChipText: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600' },
  sortChipTextActive: { color: '#34C759', fontWeight: '700' },
  clearFilters: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start' },
  clearFiltersText: { color: '#34C759', fontSize: 13, fontWeight: '600' },
  listContent: { padding: 16, paddingBottom: 32 },
  emptyContainer: { flexGrow: 1 },
  loadingMore: { paddingVertical: 16, alignItems: 'center' },
});
