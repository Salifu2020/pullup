import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Alert,
  FlatList,
  Text,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
  Pressable,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
  runOnJS,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { ChatPitchBackground } from '../../src/components/ChatPitchBackground';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { LocationProvider, useLocation } from '../../src/contexts/LocationContext';
import { Facility, Run } from '../../src/types';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { calculateDistance } from '../../src/utils/distance';
import { formatDistance } from '../../src/utils/formatDistance';
import { HomeScreenSkeleton } from '../../src/components/SkeletonLoader';
import { ErrorView } from '../../src/components/ErrorView';
import { AnimatedListItem } from '../../src/components/AnimatedList';
import { mediumHaptic } from '../../src/utils/haptics';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { AnimatedPressable } from '../../src/components/AnimatedPressable';
import { SmartSuggestions } from '../../src/components/SmartSuggestions';
import { WeatherSuggestions } from '../../src/components/WeatherSuggestions';
import { openDirections } from '../../src/utils/directions';
import { isFacilityOpen } from '../../src/services/facilities';
import { FacilityCard } from '../../src/components/FacilityCard';
import { cacheFacilities, getCachedFacilities } from '../../src/services/offlineCache';
import { parseFacilities } from '../../src/utils/validation';
import { getFacilityUpcomingSummary, FacilityNextRun } from '../../src/services/facilities';
import { T, Colors, FontSize, FontWeight } from '../../src/styles/typography';
import { NotificationBell } from '../../src/components/NotificationBell';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

type SortOption = 'name' | 'distance';

interface FacilityWithDistance extends Facility {
  distance?: number;
  upcoming_runs_count?: number;
  next_run_time?: string;
  next_run_format?: string;
  next_run_player_count?: number;
  next_run_max_players?: number;
  is_open?: boolean;
}

interface QuickJoinRun extends Run {
  facility?: Facility;
  participant_count?: number;
  distance?: number;
}

// ── Greeting helper ────────────────────────────────────────────
function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// ── Quick Join Card ────────────────────────────────────────────
function QuickJoinCard({ run, router }: { run: QuickJoinRun; router: any }) {
  const start = new Date(run.start_time);
  const now = new Date();
  const diffMin = Math.round((start.getTime() - now.getTime()) / 60000);
  const isLive = diffMin <= 15 && diffMin >= -90;
  const isSoon = diffMin > 0 && diffMin <= 60;

  const timeLabel = isLive
    ? 'Happening now'
    : isSoon
    ? `Starts in ${diffMin}m`
    : start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  const spotsLeft = run.max_players - (run.participant_count || 0);

  return (
    <AnimatedPressable
      haptic
      scaleValue={0.96}
      style={[
        styles.quickJoinCard,
        isLive && styles.quickJoinCardLive,
        isSoon && styles.quickJoinCardSoon,
      ]}
      activeOpacity={1}
      onPress={() => router.push({ pathname: '/run-details', params: { runId: run.id } })}
    >
      <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={isLive ? ['rgba(255,59,48,0.15)', 'rgba(255,59,48,0.05)'] : ['rgba(52,199,89,0.15)', 'rgba(52,199,89,0.05)']}
        style={styles.quickJoinGradient}
      >
        <View style={styles.quickJoinLeft}>
          <View style={[styles.quickJoinDot, isLive && styles.quickJoinDotLive]} />
          <View style={styles.quickJoinInfo}>
            <Text style={styles.quickJoinTime}>{timeLabel}</Text>
            <Text style={styles.quickJoinFacility} numberOfLines={1}>
              {run.facility?.name || 'Unknown Facility'} · {run.format}
            </Text>
            {run.distance !== undefined && (
              <Text style={styles.quickJoinDistance}>{formatDistance(run.distance)} away</Text>
            )}
          </View>
        </View>
        <View style={styles.quickJoinRight}>
          <Text style={styles.quickJoinSpots}>{spotsLeft > 0 ? `${spotsLeft} spots` : 'Full'}</Text>
          <View style={[styles.quickJoinBtn, spotsLeft <= 0 && styles.quickJoinBtnFull]}>
            <Text style={styles.quickJoinBtnText}>{spotsLeft > 0 ? 'Join' : 'View'}</Text>
            <Ionicons name="arrow-forward" size={14} color="#fff" />
          </View>
        </View>
      </LinearGradient>
    </AnimatedPressable>
  );
}

// ── Main Home Screen ───────────────────────────────────────────
const AnimatedFlatList = Animated.createAnimatedComponent(FlatList) as typeof FlatList;

function HomeScreenContent() {
  const { user } = useAuth();
  const { location } = useLocation();
  const router = useRouter();
  const bottomTabBarHeight = useBottomTabBarHeight();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [runCountsByFacilityId, setRunCountsByFacilityId] = useState<Record<string, number>>({});
  const [nextRunByFacilityId, setNextRunByFacilityId] = useState<Record<string, FacilityNextRun>>({});
  const [quickJoinRun, setQuickJoinRun] = useState<QuickJoinRun | null>(null);
  const [userName, setUserName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [selectedSportTypes, setSelectedSportTypes] = useState<Set<string>>(new Set());
  const [openNowFilter, setOpenNowFilter] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const listRef = useRef<FlatList<FacilityWithDistance> | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // ── Animated header scroll values ──
  const scrollY = useSharedValue(0);

  const updateScrollButtons = (y: number) => {
    setShowScrollTop(y > 400);
  };

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
      runOnJS(updateScrollButtons)(event.contentOffset.y);
    },
  });

  const greetingAnimStyle = useAnimatedStyle(() => {
    const opacity = interpolate(scrollY.value, [0, 40], [1, 0], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.value, [0, 40], [0, -20], Extrapolation.CLAMP);
    return { 
      opacity, 
      transform: [{ translateY }],
    };
  });

  const stickyHeaderBlurStyle = useAnimatedStyle(() => {
    const opacity = interpolate(scrollY.value, [20, 60], [0, 1], Extrapolation.CLAMP);
    return { opacity };
  });

  const compactTitleStyle = useAnimatedStyle(() => {
    const opacity = interpolate(scrollY.value, [24, 56], [0, 1], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.value, [24, 56], [8, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    fetchFacilities();
    fetchUserName();
    fetchQuickJoin();

    const facilitiesSubscription = supabase
      .channel('facilities_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'facilities' }, () => {
        if (isMounted) fetchFacilities();
      })
      .subscribe();

    return () => {
      isMounted = false;
      facilitiesSubscription.unsubscribe();
    };
  }, [user]);

  const fetchUserName = async () => {
    if (!user) return;
    try {
      const { data } = await supabase.from('users').select('name').eq('id', user.id).single();
      if (data?.name) setUserName(data.name);
    } catch {}
  };

  const fetchQuickJoin = async () => {
    if (!user) return;
    try {
      const now = new Date().toISOString();
      const twoHoursFromNow = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('runs')
        .select('*, facility:facilities(*), participants:run_participants(id, user_id)')
        .gte('start_time', new Date(Date.now() - 90 * 60 * 1000).toISOString())
        .lte('start_time', twoHoursFromNow)
        .neq('status', 'cancelled')
        .order('start_time', { ascending: true })
        .limit(5);

      if (error || !data || data.length === 0) { setQuickJoinRun(null); return; }

      // Find the best run: prefer live, then soonest with spots
      let best: QuickJoinRun | null = null;
      for (const r of data) {
        const participantCount = Array.isArray(r.participants) ? r.participants.length : 0;
        const alreadyJoined = Array.isArray(r.participants) && r.participants.some((p: any) => p.user_id === user.id);
        if (alreadyJoined) continue;
        const spotsLeft = r.max_players - participantCount;
        if (spotsLeft <= 0) continue;

        let dist: number | undefined;
        if (location && r.facility) {
          dist = calculateDistance(location.coords.latitude, location.coords.longitude, r.facility.latitude, r.facility.longitude);
        }

        const run: QuickJoinRun = { ...r, participant_count: participantCount, distance: dist };
        if (!best) { best = run; continue; }
        // Prefer live runs
        const bestDiff = new Date(best.start_time).getTime() - Date.now();
        const thisDiff = new Date(run.start_time).getTime() - Date.now();
        if (thisDiff < bestDiff) best = run;
      }
      setQuickJoinRun(best);
    } catch { setQuickJoinRun(null); }
  };

  const fetchFacilities = async () => {
    try {
      setError(null);
      const { data, error } = await supabase.from('facilities').select('*').order('name', { ascending: true });
      if (error) throw error;
      const facilitiesData = parseFacilities(data ?? []);
      setFacilities(facilitiesData);
      cacheFacilities(facilitiesData).catch(() => {});

      try {
        const ids = facilitiesData.map((f) => f.id).filter(Boolean);
        if (ids.length === 0) {
          setRunCountsByFacilityId({});
          setNextRunByFacilityId({});
        } else {
          const { counts, nextByFacility } = await getFacilityUpcomingSummary();
          const scopedCounts: Record<string, number> = {};
          const scopedNext: Record<string, FacilityNextRun> = {};
          ids.forEach((id) => {
            if (counts[id]) scopedCounts[id] = counts[id];
            if (nextByFacility[id]) scopedNext[id] = nextByFacility[id];
          });
          setRunCountsByFacilityId(scopedCounts);
          setNextRunByFacilityId(scopedNext);
        }
      } catch (e) {
        console.warn('Failed to fetch upcoming run counts:', e);
        setRunCountsByFacilityId({});
        setNextRunByFacilityId({});
      }
    } catch (error: any) {
      console.error('Error fetching facilities:', error);
      try {
        const cached = await getCachedFacilities();
        if (cached && cached.length > 0) { setFacilities(cached); setError(null); }
        else { setError(error.message || 'Failed to load facilities.'); }
      } catch { setError(error.message || 'Failed to load facilities.'); }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchFacilities();
    fetchQuickJoin();
  };

  const availableSportTypes = useMemo(() => {
    const sports = new Set<string>();
    facilities.forEach((f) => { if (f.sport_type) sports.add(f.sport_type.toLowerCase()); });
    return Array.from(sports).sort();
  }, [facilities]);

  const facilitiesWithDistance = useMemo((): FacilityWithDistance[] => {
    return facilities.map((f) => {
      const dist = location
        ? calculateDistance(location.coords.latitude, location.coords.longitude, f.latitude, f.longitude)
        : undefined;
      return {
        ...f,
        distance: dist,
        upcoming_runs_count: runCountsByFacilityId[f.id] ?? 0,
        next_run_time: nextRunByFacilityId[f.id]?.start_time,
        next_run_format: nextRunByFacilityId[f.id]?.format,
        next_run_player_count: nextRunByFacilityId[f.id]?.player_count,
        next_run_max_players: nextRunByFacilityId[f.id]?.max_players,
        is_open: isFacilityOpen(f),
      };
    });
  }, [facilities, location, runCountsByFacilityId, nextRunByFacilityId]);

  const filtered = useMemo(() => {
    return facilitiesWithDistance.filter((f) => {
      const q = query.trim().toLowerCase();
      const matchesSearch = !q || f.name.toLowerCase().includes(q) || f.sport_type.toLowerCase().includes(q) || (f.address || '').toLowerCase().includes(q);
      const matchesSportType = selectedSportTypes.size === 0 || selectedSportTypes.has(f.sport_type.toLowerCase());
      const matchesOpenNow = !openNowFilter || f.is_open;
      return matchesSearch && matchesSportType && matchesOpenNow;
    });
  }, [facilitiesWithDistance, query, selectedSportTypes, openNowFilter]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sortBy === 'distance') list.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    else if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [filtered, sortBy]);

  const toggleSportType = (sportType: string) => {
    mediumHaptic();
    const s = new Set(selectedSportTypes);
    s.has(sportType) ? s.delete(sportType) : s.add(sportType);
    setSelectedSportTypes(s);
  };
  const clearSheetFilters = () => {
    mediumHaptic();
    setSelectedSportTypes(new Set());
    setOpenNowFilter(false);
    setSortBy('distance');
  };
  const clearFilters = () => {
    mediumHaptic();
    setQuery('');
    setSelectedSportTypes(new Set());
    setOpenNowFilter(false);
    setSortBy('distance');
  };
  const sheetFilterCount =
    selectedSportTypes.size +
    (openNowFilter ? 1 : 0) +
    (location && sortBy !== 'distance' ? 1 : 0);
  const hasActiveFilters = query.trim().length > 0 || sheetFilterCount > 0;

  const renderItem = ({ item, index }: { item: FacilityWithDistance; index: number }) => (
    <AnimatedListItem index={index}>
      <FacilityCard
        facility={item}
        variant="full"
        appearance={(item.upcoming_runs_count ?? 0) === 0 ? 'dark' : 'default'}
        onPress={() => router.push({ pathname: '/facility/[facilityId]', params: { facilityId: item.id } })}
        onLongPress={async () => {
          const ok = await openDirections({ latitude: item.latitude, longitude: item.longitude, address: item.address, label: item.name });
          if (!ok) Alert.alert('Error', 'Could not open directions');
        }}
      />
    </AnimatedListItem>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ChatPitchBackground />
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.greetingContainer}>
              <Text style={styles.greetingText}>{getGreeting()}</Text>
              <Text style={styles.greetingSubtext}>Find your next game</Text>
            </View>
          </View>
        </View>
        <HomeScreenSkeleton />
      </View>
    );
  }

  const firstName = userName ? userName.split(' ')[0] : '';
  const showForYou = !hasActiveFilters && (!!quickJoinRun || !!user || !!location);

  return (
    <View style={styles.container}>
      <ChatPitchBackground />

      {/* Compact title appears as greeting collapses */}
      <Animated.View style={[styles.stickyHeaderBlur, stickyHeaderBlurStyle]} pointerEvents="none">
        <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View style={[styles.compactTitleBar, compactTitleStyle]} pointerEvents="none">
        <Text style={styles.compactTitle}>Discover</Text>
      </Animated.View>

      {/* ── Header ───────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Animated.View style={[styles.greetingContainer, greetingAnimStyle]}>
            <Text style={styles.greetingText}>
              {getGreeting()}{firstName ? `, ${firstName}` : ''}
            </Text>
            <Text style={styles.greetingSubtext}>Find your next game</Text>
          </Animated.View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              onPress={() => router.push('/browse-facilities')}
              style={styles.headerIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Browse facilities list"
            >
              <Ionicons name="list" size={18} color="rgba(255,255,255,0.75)" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/map-browse')}
              style={styles.mapBtn}
              accessibilityRole="button"
              accessibilityLabel="Browse map"
            >
              <Ionicons name="map" size={18} color="#fff" />
            </TouchableOpacity>
            <NotificationBell />
          </View>
        </View>

        <View style={styles.controlsPanel}>
          <View style={styles.searchAndSortRow}>
            <View style={styles.searchInputContainer}>
              <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={styles.searchIcon} />
              <TextInput
                placeholder="Search facilities..."
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={query}
                onChangeText={setQuery}
                style={styles.search}
              />
              {query.length > 0 && (
                <TouchableOpacity onPress={() => setQuery('')} style={styles.clearBtn}>
                  <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity
              style={[styles.filtersBtn, sheetFilterCount > 0 && styles.filtersBtnActive]}
              onPress={() => {
                mediumHaptic();
                setFiltersOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Open filters"
            >
              <Ionicons
                name="options-outline"
                size={18}
                color={sheetFilterCount > 0 ? '#fff' : 'rgba(255,255,255,0.75)'}
              />
              {sheetFilterCount > 0 ? (
                <View style={styles.filtersBadge}>
                  <Text style={styles.filtersBadgeText}>{sheetFilterCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <Modal
        visible={filtersOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <Pressable style={styles.filtersBackdrop} onPress={() => setFiltersOpen(false)}>
          <Pressable style={styles.filtersSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.filtersSheetHeader}>
              <Text style={styles.filtersSheetTitle}>Filters</Text>
              <TouchableOpacity onPress={() => setFiltersOpen(false)} hitSlop={12}>
                <Ionicons name="close" size={20} color="rgba(255,255,255,0.6)" />
              </TouchableOpacity>
            </View>

            {location ? (
              <View style={styles.filtersSection}>
                <Text style={styles.filtersSectionLabel}>Sort</Text>
                <View style={styles.filtersChipRow}>
                  <TouchableOpacity
                    style={[styles.sportChip, sortBy === 'distance' && styles.sportChipSelected]}
                    onPress={() => {
                      mediumHaptic();
                      setSortBy('distance');
                    }}
                  >
                    <Text style={[styles.sportChipText, sortBy === 'distance' && styles.sportChipTextSelected]}>
                      Distance
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.sportChip, sortBy === 'name' && styles.sportChipSelected]}
                    onPress={() => {
                      mediumHaptic();
                      setSortBy('name');
                    }}
                  >
                    <Text style={[styles.sportChipText, sortBy === 'name' && styles.sportChipTextSelected]}>
                      Name
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            <View style={styles.filtersSection}>
              <Text style={styles.filtersSectionLabel}>Availability</Text>
              <View style={styles.filtersChipRow}>
                <AnimatedPressable
                  haptic
                  scaleValue={0.96}
                  style={[styles.openNowChip, openNowFilter && styles.openNowChipSelected]}
                  onPress={() => setOpenNowFilter(!openNowFilter)}
                >
                  <Ionicons name="time" size={14} color={openNowFilter ? '#fff' : '#34C759'} />
                  <Text style={[styles.openNowChipText, openNowFilter && styles.openNowChipTextSelected]}>
                    Open Now
                  </Text>
                </AnimatedPressable>
              </View>
            </View>

            {availableSportTypes.length > 0 ? (
              <View style={styles.filtersSection}>
                <Text style={styles.filtersSectionLabel}>Sport</Text>
                <View style={styles.filtersChipRow}>
                  {availableSportTypes.map((sportType) => {
                    if (!sportType || typeof sportType !== 'string') return null;
                    const isSelected = selectedSportTypes.has(sportType);
                    return (
                      <AnimatedPressable
                        haptic
                        scaleValue={0.96}
                        key={sportType}
                        style={[styles.sportChip, isSelected && styles.sportChipSelected]}
                        onPress={() => toggleSportType(sportType)}
                      >
                        <Text style={[styles.sportChipText, isSelected && styles.sportChipTextSelected]}>
                          {`${sportType.charAt(0).toUpperCase()}${sportType.slice(1)}`}
                        </Text>
                      </AnimatedPressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {sheetFilterCount > 0 ? (
              <TouchableOpacity onPress={clearSheetFilters} style={styles.clearFiltersButton}>
                <Ionicons name="close-circle" size={14} color="#34C759" />
                <Text style={styles.clearFiltersButtonText}>Clear filters</Text>
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Content ──────────────────────────────────── */}
      {error ? (
        <ErrorView message={error} onRetry={fetchFacilities} />
      ) : (
        <Animated.FlatList
          ref={listRef as any}
          data={sorted}
          keyExtractor={(item: FacilityWithDistance) => item?.id || String(Math.random())}
          renderItem={renderItem}
          contentContainerStyle={
            sorted.length === 0
              ? [styles.emptyContainer, { paddingBottom: bottomTabBarHeight + 24 }]
              : { paddingBottom: bottomTabBarHeight + 24 }
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} progressBackgroundColor="#0a1a10" />}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          ListHeaderComponent={
            <View>
              {showForYou && quickJoinRun ? (
                <View style={styles.forYouBlock}>
                  <QuickJoinCard run={quickJoinRun} router={router} />
                </View>
              ) : null}

              {sorted.length > 0 && (
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Facilities</Text>
                  <Text style={styles.sectionCount}>{sorted.length}</Text>
                </View>
              )}
            </View>
          }
          ListFooterComponent={
            showForYou && (location || user) ? (
              <View style={styles.forYouFooter}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>For you</Text>
                </View>
                {location ? <WeatherSuggestions /> : null}
                {user ? (
                  <SmartSuggestions
                    hideHeader
                    userId={user.id}
                    userLocation={
                      location
                        ? { latitude: location.coords.latitude, longitude: location.coords.longitude }
                        : undefined
                    }
                  />
                ) : null}
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="search-outline" size={48} color="rgba(52,199,89,0.5)" />
              </View>
              <Text style={styles.emptyText}>
                {hasActiveFilters ? 'No facilities match your filters.' : 'Nobody’s pulled up nearby'}
              </Text>
              <Text style={styles.emptySubtext}>
                {hasActiveFilters
                  ? 'Try adjusting your search or filters.'
                  : 'Host a run and give the map something to show.'}
              </Text>
              {hasActiveFilters ? (
                <TouchableOpacity onPress={clearFilters} style={styles.emptyButton}>
                  <Text style={styles.emptyButtonText}>Clear filters</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => router.push('/create-run')}
                  style={styles.emptyButton}
                >
                  <Text style={styles.emptyButtonText}>Host a run</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      <ScrollToTopButton visible={showScrollTop} theme="dark" direction="top" onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })} style={{ bottom: 24 }} />
    </View>
  );
}


// ── Styles ──────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 12, paddingTop: 54 },
  header: { paddingBottom: 4 },
  headerTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 },
  greetingContainer: { flex: 1, marginRight: 12 },
  greetingText: { ...T.heroTitle, lineHeight: 28 },
  greetingSubtext: { ...T.body, color: Colors.textTertiary, fontWeight: FontWeight.medium, marginTop: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0, paddingTop: 2 },

  headerIconBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  mapBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#34C759',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#34C759', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.35, shadowRadius: 6, elevation: 4,
  },

  controlsPanel: {
    backgroundColor: Colors.surfaceCard,
    borderWidth: 1,
    borderColor: Colors.surfaceCardBorder,
    borderRadius: 18,
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  searchAndSortRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2, gap: 8 },
  searchInputContainer: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14, paddingHorizontal: 12, height: 42,
  },
  searchIcon: { marginRight: 8 },
  search: { flex: 1, color: '#fff', paddingVertical: 0, fontSize: FontSize.body },
  clearBtn: { marginLeft: 8, padding: 6 },
  filtersBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filtersBtnActive: { backgroundColor: '#34C759', borderColor: '#34C759' },
  filtersBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filtersBadgeText: { color: '#0a1a10', fontSize: 10, fontWeight: FontWeight.bold },
  filtersBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  filtersSheet: {
    backgroundColor: '#0d2618',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  filtersSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  filtersSheetTitle: { color: '#fff', fontSize: 17, fontWeight: FontWeight.bold },
  filtersSection: { marginTop: 10, gap: 8 },
  filtersSectionLabel: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  filtersChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sportChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  sportChipSelected: { backgroundColor: '#34C759', borderColor: '#34C759' },
  sportChipText: { ...T.bodySmall, color: 'rgba(255,255,255,0.8)' },
  sportChipTextSelected: { color: Colors.textPrimary, fontWeight: FontWeight.bold },
  openNowChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: 'rgba(52,199,89,0.12)', borderWidth: 1, borderColor: 'rgba(52,199,89,0.35)' },
  openNowChipSelected: { backgroundColor: '#34C759', borderColor: '#34C759' },
  openNowChipText: { color: '#34C759', fontSize: FontSize.bodySmall, fontWeight: FontWeight.semiBold },
  openNowChipTextSelected: { color: Colors.textPrimary, fontWeight: FontWeight.bold },
  clearFiltersButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingTop: 14, paddingBottom: 2 },
  clearFiltersButtonText: { color: Colors.accent, fontSize: FontSize.bodySmall, fontWeight: FontWeight.semiBold },

  forYouBlock: {
    marginTop: 6,
    marginBottom: 4,
    gap: 8,
  },
  forYouFooter: {
    marginTop: 12,
    marginBottom: 8,
    gap: 8,
  },

  // ── Section Headers ────
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 10, paddingBottom: 8 },
  sectionTitle: { ...T.sectionHeader, fontWeight: FontWeight.bold, flex: 1 },
  sectionCount: { ...T.body, color: Colors.textMuted, marginRight: 4 },

  // ── Quick Join ────
  quickJoinCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
  },
  quickJoinCardSoon: { borderLeftColor: Colors.accentWarm },
  quickJoinCardLive: { borderLeftColor: Colors.error },
  quickJoinGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, gap: 12 },
  quickJoinLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  quickJoinDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#34C759' },
  quickJoinDotLive: { backgroundColor: '#FF3B30' },
  quickJoinInfo: { flex: 1 },
  quickJoinTime: { ...T.cardTitle },
  quickJoinFacility: { ...T.bodySmall, color: Colors.textSecondary, fontWeight: FontWeight.medium, marginTop: 2 },
  quickJoinDistance: { ...T.caption, color: 'rgba(255,255,255,0.45)', fontWeight: FontWeight.medium, marginTop: 2 },
  quickJoinRight: { alignItems: 'flex-end', gap: 6 },
  quickJoinSpots: { ...T.caption },
  quickJoinBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#34C759', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  quickJoinBtnFull: { backgroundColor: 'rgba(255,255,255,0.12)' },
  quickJoinBtnText: { ...T.buttonSmall },

  // ── Loading / Empty ────
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent', paddingHorizontal: 12, paddingTop: 54 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  emptyIconCircle: { width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(52,199,89,0.08)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyText: { ...T.emptyTitle },
  emptySubtext: { ...T.emptySubtitle, marginTop: 8, paddingHorizontal: 32 },
  emptyButton: { marginTop: 16, backgroundColor: Colors.accent, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  emptyButtonText: { ...T.button },

  stickyHeaderBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 56,
    zIndex: 10,
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  compactTitleBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
    zIndex: 11,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 10,
  },
  compactTitle: {
    ...T.sectionHeader,
    color: Colors.textPrimary,
    fontWeight: FontWeight.bold,
  },
});

export default function HomeScreen() {
  return (
    <LocationProvider>
      <HomeScreenContent />
    </LocationProvider>
  );
}
