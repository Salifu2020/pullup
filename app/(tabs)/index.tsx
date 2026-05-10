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
  ScrollView,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import BackgroundParticles from '../../src/components/BackgroundParticles';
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
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { AnimatedPressable } from '../../src/components/AnimatedPressable';
import { SmartSuggestions } from '../../src/components/SmartSuggestions';
import { RunsNearYou } from '../../src/components/RunsNearYou';
import { WeatherSuggestions } from '../../src/components/WeatherSuggestions';
import { openDirections } from '../../src/utils/directions';
import { isFacilityOpen } from '../../src/services/facilities';
import { FacilityCard } from '../../src/components/FacilityCard';
import { cacheFacilities, getCachedFacilities } from '../../src/services/offlineCache';
import { parseFacilities } from '../../src/utils/validation';
import { T, Colors, FontSize, FontWeight } from '../../src/styles/typography';
import { NotificationBell } from '../../src/components/NotificationBell';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';

type SortOption = 'name' | 'distance';

interface FacilityWithDistance extends Facility {
  distance?: number;
  upcoming_runs_count?: number;
  next_run_time?: string;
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

function getGreetingEmoji(): string {
  const h = new Date().getHours();
  if (h < 6) return '🌙';
  if (h < 12) return '☀️';
  if (h < 17) return '⛅';
  if (h < 20) return '🌇';
  return '🌙';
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
      style={[
        styles.quickJoinCard,
        isLive && styles.quickJoinCardLive,
        isSoon && styles.quickJoinCardSoon,
      ]}
      activeOpacity={0.85}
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
  const [nextRunByFacilityId, setNextRunByFacilityId] = useState<Record<string, string>>({});
  const [quickJoinRun, setQuickJoinRun] = useState<QuickJoinRun | null>(null);
  const [userName, setUserName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [selectedSportTypes, setSelectedSportTypes] = useState<Set<string>>(new Set());
  const [openNowFilter, setOpenNowFilter] = useState(false);
  const listRef = useRef<FlatList<FacilityWithDistance> | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // ── Animated header scroll values ──
  const scrollY = useSharedValue(0);

  const updateScrollButtons = (y: number, layoutH: number, contentH: number) => {
    setShowScrollTop(y > 400);
    setShowScrollBottom(contentH - (y + layoutH) > 400);
  };

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
      runOnJS(updateScrollButtons)(event.contentOffset.y, event.layoutMeasurement.height, event.contentSize.height);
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
        if (ids.length === 0) { setRunCountsByFacilityId({}); setNextRunByFacilityId({}); }
        else {
          const now = new Date().toISOString();
          const { data: runsData, error: runsError } = await supabase
            .from('runs').select('facility_id,start_time').in('facility_id', ids).gte('start_time', now).neq('status', 'cancelled');
          if (runsError) throw runsError;
          const counts: Record<string, number> = {};
          const next: Record<string, string> = {};
          (runsData || []).forEach((r: any) => {
            const fid = r?.facility_id;
            const start = r?.start_time;
            if (typeof fid === 'string') {
              counts[fid] = (counts[fid] || 0) + 1;
              if (typeof start === 'string') {
                if (!next[fid] || new Date(start).getTime() < new Date(next[fid]).getTime()) next[fid] = start;
              }
            }
          });
          setRunCountsByFacilityId(counts);
          setNextRunByFacilityId(next);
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
        next_run_time: nextRunByFacilityId[f.id],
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

  const homeStats = useMemo(() => {
    const openNow = facilitiesWithDistance.filter((f) => !!f.is_open).length;
    const nearby = facilitiesWithDistance.filter((f) => (f.distance ?? Infinity) <= 3).length;
    const withRuns = facilitiesWithDistance.filter((f) => (f.upcoming_runs_count ?? 0) > 0).length;
    return { openNow, nearby, withRuns };
  }, [facilitiesWithDistance]);

  const toggleSportType = (sportType: string) => {
    mediumHaptic();
    const s = new Set(selectedSportTypes);
    s.has(sportType) ? s.delete(sportType) : s.add(sportType);
    setSelectedSportTypes(s);
  };
  const clearFilters = () => { mediumHaptic(); setQuery(''); setSelectedSportTypes(new Set()); setOpenNowFilter(false); };
  const hasActiveFilters = query.trim().length > 0 || selectedSportTypes.size > 0 || openNowFilter;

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

        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.greetingContainer}>
              <View style={styles.greetingRow}>
                <View style={styles.greetingAccentDot} />
                <Text style={styles.greetingText}>{getGreeting()} {getGreetingEmoji()}</Text>
              </View>
              <Text style={styles.greetingSubtext}>Find your next game</Text>
            </View>
          </View>
        </View>
        <HomeScreenSkeleton />
      </View>
    );
  }

  const firstName = userName ? userName.split(' ')[0] : '';

  return (
    <View style={styles.container}>
      <BackgroundParticles />

      {/* ── Sticky Blur Header (appears on scroll) ──────── */}
      <Animated.View style={[styles.stickyHeaderBlur, stickyHeaderBlurStyle]} pointerEvents="none">
        <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
      </Animated.View>

      {/* ── Header ───────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          {/* Greeting — collapses on scroll */}
          <Animated.View style={[styles.greetingContainer, greetingAnimStyle]}>
            <View style={styles.greetingRow}>
              <View style={styles.greetingAccentDot} />
              <Text style={styles.greetingText}>
                {getGreeting()}{firstName ? `, ${firstName}` : ''} {getGreetingEmoji()}
              </Text>
            </View>
            <Text style={styles.greetingSubtext}>Find your next game</Text>
          </Animated.View>

          {/* Action Buttons */}
          <View style={styles.headerRight}>
            <TouchableOpacity
              onPress={() => router.push('/browse-facilities')}
              style={styles.listBtn}
              accessibilityRole="button"
              accessibilityLabel="Browse facilities list"
            >
              <Ionicons name="list" size={18} color="#fff" />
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

        {/* ── Personalization stats ──────────────────────────────── */}
        {!hasActiveFilters && (
          <View style={styles.personalizedStatsRow}>
            <View style={styles.personalizedStatChip}>
              <Ionicons name="flash-outline" size={14} color={Colors.accentWarm} />
              <Text style={styles.personalizedStatText}>{homeStats.withRuns} active facilities</Text>
            </View>
            <View style={styles.personalizedStatChip}>
              <Ionicons name="time-outline" size={14} color={Colors.accent} />
              <Text style={styles.personalizedStatText}>{homeStats.openNow} open now</Text>
            </View>
            <View style={styles.personalizedStatChip}>
              <Ionicons name="locate-outline" size={14} color="#5ac8fa" />
              <Text style={styles.personalizedStatText}>{homeStats.nearby} nearby</Text>
            </View>
          </View>
        )}

        {/* ── Filters Row ──────────────────────────────── */}
        {/* ── Search & Sort Row ──────────────────────────────── */}
        <View style={styles.searchAndSortRow}>
          <View style={styles.searchInputContainer}>
            <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={styles.searchIcon} />
            <TextInput 
              placeholder="Search..." 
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

          {location && (
            <View style={styles.sortContainer}>
              <TouchableOpacity style={[styles.sortBtn, sortBy === 'distance' && styles.sortBtnActive]} onPress={() => { mediumHaptic(); setSortBy('distance'); }}>
                <Ionicons name="locate" size={16} color={sortBy === 'distance' ? '#fff' : 'rgba(255,255,255,0.6)'} />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.sortBtn, sortBy === 'name' && styles.sortBtnActive]} onPress={() => { mediumHaptic(); setSortBy('name'); }}>
                <Ionicons name="text" size={16} color={sortBy === 'name' ? '#fff' : 'rgba(255,255,255,0.6)'} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Filter Chips Row ──────────────────────────────── */}
        <View style={styles.filterChipsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sportFiltersContainer}
            style={styles.sportFiltersScrollView}
          >
            <AnimatedPressable
              haptic
              style={[styles.openNowChip, openNowFilter && styles.openNowChipSelected]}
              onPress={() => { setOpenNowFilter(!openNowFilter); }}
            >
              <Ionicons name="time" size={14} color={openNowFilter ? '#fff' : '#34C759'} />
              <Text style={[styles.openNowChipText, openNowFilter && styles.openNowChipTextSelected]}>Open Now</Text>
            </AnimatedPressable>
            {availableSportTypes.map((sportType) => {
              if (!sportType || typeof sportType !== 'string') return null;
              const isSelected = selectedSportTypes.has(sportType);
              return (
                <AnimatedPressable haptic key={sportType} style={[styles.sportChip, isSelected && styles.sportChipSelected]} onPress={() => toggleSportType(sportType)}>
                  <Text style={[styles.sportChipText, isSelected && styles.sportChipTextSelected]}>
                    {`${sportType.charAt(0).toUpperCase()}${sportType.slice(1)}`}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>
        </View>

        {hasActiveFilters && (
          <TouchableOpacity onPress={clearFilters} style={styles.clearFiltersButton}>
            <Ionicons name="close-circle" size={14} color="#34C759" />
            <Text style={styles.clearFiltersButtonText}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>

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
              {/* Quick Join */}
              {quickJoinRun && !hasActiveFilters && (
                <View style={styles.sectionBlock}>
                  <View style={styles.bestNextRunBanner}>
                    <Ionicons name="sparkles-outline" size={14} color={Colors.accent} />
                    <Text style={styles.bestNextRunBannerText}>Best next run for you</Text>
                  </View>
                  <View style={[styles.sectionHeaderRow, styles.sectionHeaderAccent]}>
                    <View style={styles.sectionAccentBar} />
                    <Ionicons name="flash" size={18} color={Colors.accentWarm} />
                    <Text style={styles.sectionTitle}>Quick Join</Text>
                  </View>
                  <QuickJoinCard run={quickJoinRun} router={router} />
                </View>
              )}

              {/* Smart Suggestions */}
              {user && !hasActiveFilters && (
                <SmartSuggestions
                  userId={user.id}
                  userLocation={location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : undefined}
                />
              )}

              {/* Weather Suggestions */}
              {location && !hasActiveFilters && (
                <WeatherSuggestions />
              )}

              {/* Runs Near You */}
              {user && !hasActiveFilters && (
                <RunsNearYou
                  userId={user.id}
                  userLocation={location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : undefined}
                />
              )}

              {/* Facilities Section Header */}
              {sorted.length > 0 && (
                <View style={[styles.sectionHeaderRow, styles.sectionHeaderAccentGreen]}>
                  <View style={[styles.sectionAccentBar, styles.sectionAccentBarGreen]} />
                  <Ionicons name="business" size={18} color={Colors.accent} />
                  <Text style={styles.sectionTitle}>Facilities</Text>
                  <Text style={styles.sectionCount}>{sorted.length}</Text>
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="search-outline" size={48} color="rgba(52,199,89,0.5)" />
              </View>
              <Text style={styles.emptyText}>
                {hasActiveFilters ? 'No facilities match your filters.' : 'No facilities yet.'}
              </Text>
              <Text style={styles.emptySubtext}>
                {hasActiveFilters ? 'Try adjusting your search or filters.' : 'Facilities are where you\'ll find upcoming runs. Check back soon!'}
              </Text>
              {hasActiveFilters && (
                <TouchableOpacity onPress={clearFilters} style={styles.emptyButton}>
                  <Text style={styles.emptyButtonText}>Clear Filters</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      <ScrollToTopButton visible={showScrollTop} theme="dark" direction="top" onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })} style={{ bottom: 76 }} />
      <ScrollToTopButton visible={showScrollBottom} theme="dark" direction="bottom" onPress={() => listRef.current?.scrollToEnd({ animated: true })} style={{ bottom: 24 }} />
    </View>
  );
}


// ── Styles ──────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 12, paddingTop: 54 },
  header: { paddingBottom: 8 },
  headerTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 },
  greetingContainer: { flex: 1, marginRight: 12 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  greetingAccentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.accentWarm,
    shadowColor: Colors.accentWarm,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 2,
  },
  greetingText: { ...T.heroTitle, lineHeight: 28 },
  greetingSubtext: { ...T.body, color: Colors.textTertiary, fontWeight: FontWeight.medium, marginTop: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0, paddingTop: 2 },

  listBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center', marginRight: 4,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  mapBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#34C759',
    alignItems: 'center', justifyContent: 'center', marginRight: 4,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84, elevation: 5,
  },
  // ── Filters & Search ────
  searchAndSortRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, paddingBottom: 14, gap: 10 },
  searchInputContainer: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', borderRadius: 16, paddingHorizontal: 12, height: 44 },
  searchIcon: { marginRight: 8 },
  search: { flex: 1, color: '#fff', paddingVertical: 0, fontSize: FontSize.body },
  clearBtn: { marginLeft: 8, padding: 6 },
  sortContainer: { flexDirection: 'row', gap: 8, flexShrink: 0 },
  sortBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  sortBtnActive: { backgroundColor: '#34C759', borderColor: '#34C759', shadowColor: '#34C759', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  
  filterChipsRow: { paddingHorizontal: 4, paddingBottom: 12, marginTop: -2 },
  sportFiltersScrollView: { flexGrow: 0 },
  sportFiltersContainer: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  sportChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  sportChipSelected: { backgroundColor: '#34C759', borderColor: '#34C759', shadowColor: '#34C759', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  sportChipText: { ...T.bodySmall, color: 'rgba(255,255,255,0.8)' },
  sportChipTextSelected: { color: Colors.textPrimary, fontWeight: FontWeight.bold },
  openNowChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(52,199,89,0.12)', borderWidth: 1, borderColor: 'rgba(52,199,89,0.4)' },
  openNowChipSelected: { backgroundColor: '#34C759', borderColor: '#34C759', shadowColor: '#34C759', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  openNowChipText: { color: '#34C759', fontSize: FontSize.bodySmall, fontWeight: FontWeight.semiBold },
  openNowChipTextSelected: { color: Colors.textPrimary, fontWeight: FontWeight.bold },
  clearFiltersButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 16 },
  clearFiltersButtonText: { color: Colors.accent, fontSize: FontSize.bodySmall, fontWeight: FontWeight.semiBold },
  personalizedStatsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 10,
    flexWrap: 'wrap',
  },
  personalizedStatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  personalizedStatText: {
    ...T.micro,
    color: Colors.textSecondary,
    fontWeight: FontWeight.bold,
  },

  // ── Section Headers ────
  sectionBlock: { marginBottom: 8 },
  bestNextRunBanner: {
    marginTop: 2,
    marginBottom: 6,
    marginHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bestNextRunBannerText: {
    ...T.micro,
    color: Colors.accent,
    fontWeight: FontWeight.bold,
  },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 12, paddingBottom: 10 },
  sectionHeaderAccent: { paddingLeft: 10, marginLeft: 4, borderLeftWidth: 3, borderLeftColor: Colors.accentWarm, borderRadius: 1 },
  sectionHeaderAccentGreen: { paddingLeft: 10, marginLeft: 4, borderLeftWidth: 3, borderLeftColor: Colors.accent, borderRadius: 1 },
  sectionAccentBar: { width: 3, height: 16, borderRadius: 1.5, backgroundColor: Colors.accentWarm },
  sectionAccentBarGreen: { backgroundColor: Colors.accent },
  sectionTitle: { ...T.sectionHeader, fontWeight: FontWeight.bold, flex: 1 },
  sectionCount: { ...T.body, color: Colors.textMuted, marginRight: 4 },

  // ── Quick Join ────
  quickJoinCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderLeftWidth: 4,
    borderLeftColor: Colors.accentWarm,
  },
  quickJoinCardSoon: { borderLeftColor: Colors.accentWarm },
  quickJoinCardLive: { borderLeftColor: Colors.error },
  quickJoinGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, gap: 12 },
  quickJoinLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  quickJoinDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#34C759' },
  quickJoinDotLive: { backgroundColor: '#FF3B30' },
  quickJoinInfo: { flex: 1 },
  quickJoinTime: { ...T.cardTitle, },
  quickJoinFacility: { ...T.bodySmall, color: Colors.textSecondary, fontWeight: FontWeight.medium, marginTop: 2 },
  quickJoinDistance: { ...T.caption, color: 'rgba(255,255,255,0.45)', fontWeight: FontWeight.medium, marginTop: 2 },
  quickJoinRight: { alignItems: 'flex-end', gap: 6 },
  quickJoinSpots: { ...T.caption },
  quickJoinBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#34C759', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  quickJoinBtnFull: { backgroundColor: 'rgba(255,255,255,0.12)' },
  quickJoinBtnText: { ...T.buttonSmall },

  // ── Loading / Empty ────
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  emptyIconCircle: { width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(52,199,89,0.08)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyText: { ...T.emptyTitle },
  emptySubtext: { ...T.emptySubtitle, marginTop: 8, paddingHorizontal: 32 },
  emptyButton: { marginTop: 16, backgroundColor: Colors.accent, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  emptyButtonText: { ...T.button },

  // ── Sticky Header Blur ─────
  stickyHeaderBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 100,
    zIndex: 10,
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },

});

export default function HomeScreen() {
  return (
    <LocationProvider>
      <HomeScreenContent />
    </LocationProvider>
  );
}
