import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Platform,
  TextInput,
  FlatList,
  RefreshControl,
} from 'react-native';
import MapView, { Marker, Region, PROVIDER_DEFAULT } from 'react-native-maps';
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
import { FacilityCard } from '../src/components/FacilityCard';
import { Colors } from '../src/styles/typography';
import { FacilityCardSkeleton } from '../src/components/SkeletonLoader';
import { MapMarkerPulse } from '../src/components/MapMarkerPulse';
import { ChatPitchBackground, CHAT_PITCH_BASE } from '../src/components/ChatPitchBackground';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

interface FacilityWithExtras extends Facility {
  distance?: number;
  is_open?: boolean;
  upcoming_runs_count?: number;
  next_run_time?: string;
  next_run_format?: string;
  next_run_player_count?: number;
  next_run_max_players?: number;
}

function MapBrowseContent() {
  const router = useRouter();
  const { location } = useLocation();
  const mapRef = useRef<MapView>(null);
  
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [runCounts, setRunCounts] = useState<Record<string, number>>({});
  const [nextRunByFacility, setNextRunByFacility] = useState<Record<string, FacilityNextRun>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<Set<string>>(new Set());
  const [filtersCollapsed, setFiltersCollapsed] = useState(false);
  
  // Filters - visible by default
  const [selectedSportTypes, setSelectedSportTypes] = useState<Set<string>>(new Set());
  const [openNowFilter, setOpenNowFilter] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [refreshing, setRefreshing] = useState(false);

  // Initial region (defaults to US center, will be updated by user location)
  const [region, setRegion] = useState<Region>({
    latitude: 37.7749,
    longitude: -122.4194,
    latitudeDelta: 0.5,
    longitudeDelta: 0.5,
  });

  useEffect(() => {
    fetchFacilities();
    fetchRunCounts();
  }, []);

  // Update map to user location when available
  useEffect(() => {
    if (location && mapRef.current) {
      const newRegion = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.1,
        longitudeDelta: 0.1,
      };
      mapRef.current.animateToRegion(newRegion, 500);
      setRegion(newRegion);
    }
  }, [location]);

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

  const onRefresh = () => {
    setRefreshing(true);
    setHasMore(true);
    fetchFacilities();
    fetchRunCounts();
  };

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

  // Calculate facilities with extras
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

  // Get unique sport types
  const availableSportTypes = useMemo(() => {
    const sports = new Set<string>();
    facilities.forEach((f) => {
      if (f.sport_type) {
        sports.add(f.sport_type.toLowerCase());
      }
    });
    return Array.from(sports).sort();
  }, [facilities]);

  // Filter facilities (including search)
  const filteredFacilities = useMemo(() => {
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
  }, [facilitiesWithExtras, selectedSportTypes, openNowFilter, debouncedSearch]);

  const toggleSportType = (sport: string) => {
    mediumHaptic();
    const newSet = new Set(selectedSportTypes);
    if (newSet.has(sport)) {
      newSet.delete(sport);
    } else {
      newSet.add(sport);
    }
    setSelectedSportTypes(newSet);
  };

  const handleMarkerPress = useCallback((facility: FacilityWithExtras) => {
    mediumHaptic();
    setSelectedFacilityIds((prev) => {
      const next = new Set(prev);
      if (next.has(facility.id)) {
        next.delete(facility.id);
      } else {
        next.add(facility.id);
      }
      return next;
    });
    
    mapRef.current?.animateToRegion(
      {
        latitude: facility.latitude,
        longitude: facility.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      300
    );
  }, []);

  const selectedFacilities = useMemo(
    () => filteredFacilities.filter((f) => selectedFacilityIds.has(f.id)),
    [filteredFacilities, selectedFacilityIds]
  );

  const handleFacilityCardPress = (facilityId: string) => {
    router.push({
      pathname: '/facility/[facilityId]',
      params: { facilityId },
    });
  };

  const clearSelection = () => {
    mediumHaptic();
    setSelectedFacilityIds(new Set());
  };

  const centerOnUser = () => {
    if (location && mapRef.current) {
      mediumHaptic();
      mapRef.current.animateToRegion(
        {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        },
        500
      );
    }
  };

  const getMarkerColor = (facility: FacilityWithExtras) => {
    // Legacy function, replaced by MapMarkerPulse
    return '#8e8e93';
  };

  return (
    <View style={styles.container}>
      <ChatPitchBackground />
      <View style={styles.topSection}>
        {/* Header */}
        <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Explore Map</Text>
        <View style={styles.viewModeToggle}>
          <TouchableOpacity
            style={[styles.viewModeBtn, viewMode === 'map' && styles.viewModeBtnActive]}
            onPress={() => { mediumHaptic(); setViewMode('map'); }}
          >
            <Ionicons name="map" size={18} color={viewMode === 'map' ? '#fff' : 'rgba(255,255,255,0.6)'} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewModeBtn, viewMode === 'list' && styles.viewModeBtnActive]}
            onPress={() => { mediumHaptic(); setViewMode('list'); }}
          >
            <Ionicons name="list" size={18} color={viewMode === 'list' ? '#fff' : 'rgba(255,255,255,0.6)'} />
          </TouchableOpacity>
        </View>
        </View>

        {/* Search bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search facilities..."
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

      {/* Filters - visible by default, optionally collapse */}
      <View style={styles.filtersPanel}>
        <TouchableOpacity
          style={styles.filtersHeader}
          onPress={() => { mediumHaptic(); setFiltersCollapsed(!filtersCollapsed); }}
        >
          <View style={styles.filtersHeaderLeft}>
            <Ionicons name="options-outline" size={16} color="rgba(255,255,255,0.7)" />
            <Text style={styles.filtersHeaderText}>
              Filters
              {(selectedSportTypes.size > 0 || openNowFilter) && (
                <Text style={styles.filtersActiveCount}>
                  {' '}({selectedSportTypes.size + (openNowFilter ? 1 : 0)} active)
                </Text>
              )}
            </Text>
          </View>
          <Ionicons
            name={filtersCollapsed ? 'chevron-down' : 'chevron-up'}
            size={18}
            color="rgba(255,255,255,0.6)"
          />
        </TouchableOpacity>
        {!filtersCollapsed && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersContent}
          >
            <TouchableOpacity
              style={[styles.filterChip, openNowFilter && styles.filterChipActive]}
              onPress={() => {
                mediumHaptic();
                setOpenNowFilter(!openNowFilter);
              }}
            >
              <Ionicons name="time" size={14} color={openNowFilter ? '#fff' : Colors.accentLink} />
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
        )}
      </View>
      </View>

      {/* Map or List view */}
      {loading ? (
        <View style={styles.skeletonContainer}>
          <View style={styles.skeletonMapPlaceholder} />
          <View style={styles.skeletonList}>
            <FacilityCardSkeleton />
            <FacilityCardSkeleton />
            <FacilityCardSkeleton />
          </View>
        </View>
      ) : viewMode === 'map' ? (
        <>
          <MapView
            ref={mapRef}
            provider={Platform.OS === 'ios' ? PROVIDER_DEFAULT : undefined}
            style={styles.map}
            initialRegion={region}
            showsUserLocation
            showsMyLocationButton={false}
            showsCompass
            mapType="standard"
            onPress={clearSelection}
          >
            {filteredFacilities.map((facility) => (
              <Marker
                key={facility.id}
                coordinate={{
                  latitude: facility.latitude,
                  longitude: facility.longitude,
                }}
                onPress={() => handleMarkerPress(facility)}
                title={facility.name}
                description={`${facility.sport_type}${facility.upcoming_runs_count ? ` • ${facility.upcoming_runs_count} runs` : ''}`}
                tracksViewChanges={Platform.OS === 'ios' ? true : (facility.upcoming_runs_count ? facility.upcoming_runs_count > 0 : false)}
              >
                <MapMarkerPulse
                  runsCount={facility.upcoming_runs_count || 0}
                  isSelected={selectedFacilityIds.has(facility.id)}
                />
              </Marker>
            ))}
          </MapView>

          <View style={styles.floatingButtons}>
            <TouchableOpacity
              style={styles.floatingBtn}
              onPress={onRefresh}
              disabled={refreshing}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={Colors.accentLink} />
              ) : (
                <Ionicons name="refresh" size={22} color={Colors.accentLink} />
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.floatingBtn} onPress={centerOnUser}>
              <Ionicons name="locate" size={22} color={Colors.accentLink} />
            </TouchableOpacity>
          </View>

          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {filteredFacilities.length} {filteredFacilities.length === 1 ? 'facility' : 'facilities'}
            </Text>
          </View>
        </>
      ) : (
        <FlatList
          data={filteredFacilities}
          keyExtractor={(item) => item.id}
          style={styles.listView}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} progressBackgroundColor={CHAT_PITCH_BASE} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.loadingMore}>
                <ActivityIndicator size="small" color={Colors.accentLink} />
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <FacilityCard
              facility={item}
              variant="list"
              onPress={() =>
                router.push({
                  pathname: '/facility/[facilityId]',
                  params: { facilityId: item.id },
                })
              }
            />
          )}
        />
      )}

      {/* Selected Facility Card(s) - map mode, multi-select for comparison */}
      {viewMode === 'map' && selectedFacilities.length > 0 && (
        <View style={styles.selectedCardWrapper}>
          <View style={styles.selectedCardHeader}>
            <Text style={styles.selectedCardTitle}>
              {selectedFacilities.length === 1
                ? 'Selected'
                : `${selectedFacilities.length} selected for comparison`}
            </Text>
            <TouchableOpacity onPress={clearSelection} style={styles.clearSelectionBtn}>
              <Ionicons name="close-circle" size={20} color="rgba(255,255,255,0.6)" />
              <Text style={styles.clearSelectionText}>Clear</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.selectedCardsScroll}
          >
            {selectedFacilities.map((facility) => (
              <View key={facility.id} style={styles.selectedCardItem}>
                <FacilityCard
                  facility={facility}
                  variant="compact"
                  onPress={() => handleFacilityCardPress(facility.id)}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export default function MapBrowseScreen() {
  return (
    <LocationProvider>
      <MapBrowseContent />
    </LocationProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CHAT_PITCH_BASE,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: CHAT_PITCH_BASE,
  },
  skeletonContainer: {
    flex: 1,
  },
  skeletonMapPlaceholder: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  skeletonList: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  loadingMore: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  topSection: {
    paddingTop: 54,
    paddingBottom: 10,
    paddingHorizontal: 12,
    backgroundColor: Colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceCardBorder,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  viewModeToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
    padding: 3,
  },
  viewModeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewModeBtnActive: {
    backgroundColor: '#34C759',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    height: 42,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 0 },
  clearSearch: { padding: 4 },
  filtersPanel: {
    paddingVertical: 8,
  },
  filtersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  filtersHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filtersHeaderText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
  },
  filtersActiveCount: {
    color: 'rgba(255,255,255,0.5)',
    fontWeight: '500',
  },
  filtersContent: {
    paddingHorizontal: 16,
    gap: 8,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  filterChipActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  filterChipText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#fff',
    fontWeight: '700',
  },
  map: {
    flex: 1,
  },
  listView: {
    flex: 1,
  },
  mapContentWrapper: {
    flex: 1,
    position: 'relative',
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  floatingButtons: {
    position: 'absolute',
    right: 16,
    bottom: 200,
    gap: 12,
  },
  floatingBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accentLink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 5,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  countBadge: {
    position: 'absolute',
    left: 16,
    bottom: 200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  countBadgeText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  selectedCardWrapper: {
    position: 'absolute',
    bottom: 40,
    left: 16,
    right: 16,
    backgroundColor: Colors.surfaceCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    overflow: 'hidden',
    padding: 12,
  },
  selectedCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  selectedCardTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  clearSelectionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
  },
  clearSelectionText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    fontWeight: '600',
  },
  selectedCardsScroll: {
    gap: 12,
    flexDirection: 'row',
    paddingVertical: 4,
  },
  selectedCardItem: {
    width: 200,
  },
});
