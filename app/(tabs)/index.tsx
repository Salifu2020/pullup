import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Alert,
  FlatList,
  Text,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
  Pressable,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { ChatPitchBackground } from '../../src/components/ChatPitchBackground';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../src/contexts/AuthContext';
import { LocationProvider, useLocation } from '../../src/contexts/LocationContext';
import { Facility, Run } from '../../src/types';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { calculateDistance } from '../../src/utils/distance';
import { HomeScreenSkeleton } from '../../src/components/SkeletonLoader';
import { ErrorView } from '../../src/components/ErrorView';
import { AnimatedListItem } from '../../src/components/AnimatedList';
import { mediumHaptic } from '../../src/utils/haptics';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { openDirections } from '../../src/utils/directions';
import { DiscoverMatchRow, DiscoverMatch } from '../../src/components/DiscoverMatchRow';
import { T, Colors, FontSize, FontWeight } from '../../src/styles/typography';
import { NotificationBell } from '../../src/components/NotificationBell';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useModeSwitchOptional, enterStaffToolsFallback } from '../../src/components/ModeSwitchFeedback';

const DISCOVER_WHEN_KEY = '@pullup_discover_when_window';
const DISCOVER_SORT_KEY = '@pullup_discover_sort';

type WhenWindow = 'today' | 'tomorrow' | 'week';
type SortOption = 'soonest' | 'nearest';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function getGreetingSubtext(): string {
  const h = new Date().getHours();
  if (h >= 17) return 'Tonight’s matches near you';
  if (h < 12) return 'Find your next match';
  return 'Afternoon games near you';
}

function startOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function isSoccerFacility(facility?: Facility | null): boolean {
  const sport = (facility?.sport_type || '').toLowerCase();
  return sport.includes('soccer');
}

function HomeScreenContent() {
  const { user, isAdmin } = useAuth();
  const { location } = useLocation();
  const router = useRouter();
  const modeSwitch = useModeSwitchOptional();
  const insets = useSafeAreaInsets();
  const bottomTabBarHeight = useBottomTabBarHeight();
  const [matches, setMatches] = useState<DiscoverMatch[]>([]);
  const [userName, setUserName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [whenWindow, setWhenWindow] = useState<WhenWindow>('week');
  const [sortBy, setSortBy] = useState<SortOption>('soonest');
  const [prefsHydrated, setPrefsHydrated] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const listRef = useRef<FlatList<DiscoverMatch> | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const onListScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setShowScrollTop(event.nativeEvent.contentOffset.y > 400);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [whenRaw, sortRaw] = await Promise.all([
          AsyncStorage.getItem(DISCOVER_WHEN_KEY),
          AsyncStorage.getItem(DISCOVER_SORT_KEY),
        ]);
        if (cancelled) return;
        if (whenRaw === 'today' || whenRaw === 'tomorrow' || whenRaw === 'week') {
          setWhenWindow(whenRaw);
        }
        if (sortRaw === 'soonest' || sortRaw === 'nearest') {
          setSortBy(sortRaw);
        }
      } catch {
        // defaults
      } finally {
        if (!cancelled) setPrefsHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!prefsHydrated) return;
    AsyncStorage.setItem(DISCOVER_WHEN_KEY, whenWindow).catch(() => {});
  }, [whenWindow, prefsHydrated]);

  useEffect(() => {
    if (!prefsHydrated) return;
    AsyncStorage.setItem(DISCOVER_SORT_KEY, sortBy).catch(() => {});
  }, [sortBy, prefsHydrated]);

  const fetchUserName = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await supabase.from('users').select('name').eq('id', user.id).single();
      if (data?.name) setUserName(data.name);
    } catch {
      // ignore
    }
  }, [user]);

  const fetchMatches = useCallback(async () => {
    try {
      setError(null);
      const now = new Date();
      const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const { data, error: fetchError } = await supabase
        .from('runs')
        .select(
          `
          *,
          facility:facilities(*),
          participants:run_participants(id, user_id)
        `
        )
        .eq('status', 'active')
        .gte('start_time', new Date(now.getTime() - 90 * 60 * 1000).toISOString())
        .lte('start_time', weekEnd.toISOString())
        .order('start_time', { ascending: true })
        .limit(80);

      if (fetchError) throw fetchError;

      const mapped: DiscoverMatch[] = (data || [])
        .filter((r: Run & { facility?: Facility; participants?: { id: string; user_id: string }[] }) =>
          isSoccerFacility(r.facility)
        )
        .map((r: any) => {
          const participantCount = Array.isArray(r.participants) ? r.participants.length : 0;
          const distance =
            location && r.facility
              ? calculateDistance(
                  location.coords.latitude,
                  location.coords.longitude,
                  r.facility.latitude,
                  r.facility.longitude
                )
              : undefined;
          return {
            ...r,
            facility: r.facility,
            participant_count: participantCount,
            distance,
          } as DiscoverMatch;
        });

      setMatches(mapped);
    } catch (e: any) {
      console.error('Error fetching matches:', e);
      setError(e?.message || 'Failed to load matches.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location]);

  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    fetchUserName();
    fetchMatches();

    const runsSubscription = supabase
      .channel('discover_runs_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'runs' }, () => {
        if (isMounted) fetchMatches();
      })
      .subscribe();

    return () => {
      isMounted = false;
      runsSubscription.unsubscribe();
    };
  }, [user, fetchUserName, fetchMatches]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchMatches();
  };

  const filtered = useMemo(() => {
    const now = new Date();
    const todayStart = startOfLocalDay(now);
    const todayEnd = endOfLocalDay(now);
    const tomorrowStart = startOfLocalDay(new Date(now.getTime() + 24 * 60 * 60 * 1000));
    const tomorrowEnd = endOfLocalDay(new Date(now.getTime() + 24 * 60 * 60 * 1000));

    return matches.filter((m) => {
      const start = new Date(m.start_time);
      if (whenWindow === 'today') {
        if (start < todayStart || start > todayEnd) {
          // allow live games that started slightly before midnight window
          const diffMin = (start.getTime() - now.getTime()) / 60000;
          if (!(diffMin <= 15 && diffMin >= -90)) return false;
        }
      } else if (whenWindow === 'tomorrow') {
        if (start < tomorrowStart || start > tomorrowEnd) return false;
      }

      const q = query.trim().toLowerCase();
      if (!q) return true;
      const hay = [
        m.facility?.name,
        m.facility?.address,
        m.format,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [matches, whenWindow, query]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sortBy === 'nearest' && location) {
      list.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    } else {
      list.sort(
        (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
    }
    return list;
  }, [filtered, sortBy, location]);

  const sheetFilterCount =
    (whenWindow !== 'week' ? 1 : 0) + (location && sortBy !== 'soonest' ? 1 : 0);
  const hasActiveFilters = query.trim().length > 0 || sheetFilterCount > 0;

  const clearSheetFilters = () => {
    mediumHaptic();
    setWhenWindow('week');
    setSortBy('soonest');
  };

  const clearFilters = () => {
    mediumHaptic();
    setQuery('');
    setWhenWindow('week');
    setSortBy('soonest');
  };

  const renderItem = ({ item, index }: { item: DiscoverMatch; index: number }) => (
    <AnimatedListItem index={index}>
      <DiscoverMatchRow
        match={item}
        onPress={() => router.push({ pathname: '/run-details', params: { runId: item.id } })}
        onLongPress={async () => {
          if (!item.facility) return;
          const ok = await openDirections({
            latitude: item.facility.latitude,
            longitude: item.facility.longitude,
            address: item.facility.address,
            label: item.facility.name,
          });
          if (!ok) Alert.alert('Error', 'Could not open directions');
        }}
      />
    </AnimatedListItem>
  );

  if (loading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
        <ChatPitchBackground />
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.greetingContainer}>
              <Text style={styles.greetingText}>{getGreeting()}</Text>
              <Text style={styles.greetingSubtext}>{getGreetingSubtext()}</Text>
            </View>
          </View>
        </View>
        <HomeScreenSkeleton />
      </View>
    );
  }

  const firstName = userName ? userName.split(' ')[0] : '';

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <ChatPitchBackground />

      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.greetingContainer}>
            <Text style={styles.greetingText}>
              {getGreeting()}
              {firstName ? `, ${firstName}` : ''}
            </Text>
            <Text style={styles.greetingSubtext}>{getGreetingSubtext()}</Text>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              onPress={() => router.push('/map-browse')}
              style={styles.mapBtn}
              accessibilityRole="button"
              accessibilityLabel="Browse courts on map"
            >
              <Ionicons name="map" size={18} color="#fff" />
            </TouchableOpacity>
            <NotificationBell />
          </View>
        </View>

        <View style={styles.controlsPanel}>
          <View style={styles.searchAndSortRow}>
            <View style={styles.searchInputContainer}>
              <Ionicons
                name="search"
                size={16}
                color="rgba(255,255,255,0.5)"
                style={styles.searchIcon}
              />
              <TextInput
                placeholder="Search court or format…"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={query}
                onChangeText={setQuery}
                style={styles.search}
              />
              {query.length > 0 ? (
                <TouchableOpacity onPress={() => setQuery('')} style={styles.clearBtn}>
                  <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
                </TouchableOpacity>
              ) : null}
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

            <View style={styles.filtersSection}>
              <Text style={styles.filtersSectionLabel}>When</Text>
              <View style={styles.filtersChipRow}>
                {(
                  [
                    { key: 'today', label: 'Today' },
                    { key: 'tomorrow', label: 'Tomorrow' },
                    { key: 'week', label: 'This week' },
                  ] as const
                ).map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.chip, whenWindow === opt.key && styles.chipSelected]}
                    onPress={() => {
                      mediumHaptic();
                      setWhenWindow(opt.key);
                    }}
                  >
                    <Text
                      style={[styles.chipText, whenWindow === opt.key && styles.chipTextSelected]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.filtersSection}>
              <Text style={styles.filtersSectionLabel}>Sort</Text>
              <View style={styles.filtersChipRow}>
                <TouchableOpacity
                  style={[styles.chip, sortBy === 'soonest' && styles.chipSelected]}
                  onPress={() => {
                    mediumHaptic();
                    setSortBy('soonest');
                  }}
                >
                  <Text style={[styles.chipText, sortBy === 'soonest' && styles.chipTextSelected]}>
                    Soonest
                  </Text>
                </TouchableOpacity>
                {location ? (
                  <TouchableOpacity
                    style={[styles.chip, sortBy === 'nearest' && styles.chipSelected]}
                    onPress={() => {
                      mediumHaptic();
                      setSortBy('nearest');
                    }}
                  >
                    <Text
                      style={[styles.chipText, sortBy === 'nearest' && styles.chipTextSelected]}
                    >
                      Nearest
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {sheetFilterCount > 0 ? (
              <TouchableOpacity onPress={clearSheetFilters} style={styles.clearFiltersButton}>
                <Ionicons name="close-circle" size={14} color="#34C759" />
                <Text style={styles.clearFiltersButtonText}>Clear filters</Text>
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {error ? (
        <ErrorView message={error} onRetry={fetchMatches} />
      ) : (
        <FlatList
          ref={listRef}
          data={sorted}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={
            sorted.length === 0
              ? [styles.emptyContainer, { paddingBottom: bottomTabBarHeight + 24 }]
              : { paddingBottom: bottomTabBarHeight + 24, paddingTop: 8 }
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#ffffff"
              colors={['#ffffff']}
              progressBackgroundColor="#0a1a10"
            />
          }
          onScroll={onListScroll}
          scrollEventThrottle={16}
          ListHeaderComponent={
            sorted.length > 0 ? (
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Matches</Text>
                <Text style={styles.sectionCount}>{sorted.length}</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="football-outline" size={48} color="rgba(52,199,89,0.5)" />
              </View>
              <Text style={styles.emptyText}>
                {hasActiveFilters ? 'No matches for these filters.' : 'No matches nearby yet'}
              </Text>
              <Text style={styles.emptySubtext}>
                {hasActiveFilters
                  ? 'Try another day or clear filters.'
                  : isAdmin
                    ? 'Post the next soccer match to fill Discover.'
                    : 'New soccer matches land here when PullUp posts them. Check back soon.'}
              </Text>
              {hasActiveFilters ? (
                <TouchableOpacity onPress={clearFilters} style={styles.emptyButton}>
                  <Text style={styles.emptyButtonText}>Clear filters</Text>
                </TouchableOpacity>
              ) : isAdmin ? (
                <View style={styles.emptyActions}>
                  <TouchableOpacity
                    onPress={() => {
                      if (modeSwitch) {
                        modeSwitch.enterStaffTools({ pathname: '/admin/add-run' });
                      } else {
                        enterStaffToolsFallback(router, { pathname: '/admin/add-run' });
                      }
                    }}
                    style={[styles.emptyButton, styles.emptyButtonInStack]}
                  >
                    <Text style={styles.emptyButtonText}>Post a match</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push('/map-browse')}
                    style={styles.emptyButtonSecondary}
                  >
                    <Text style={styles.emptyButtonSecondaryText}>Browse courts</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => router.push('/map-browse')}
                  style={styles.emptyButton}
                >
                  <Text style={styles.emptyButtonText}>Browse courts</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      <ScrollToTopButton
        visible={showScrollTop}
        theme="dark"
        direction="top"
        onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        style={{ bottom: 24 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 12 },
  header: { paddingBottom: 4 },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  greetingContainer: { flex: 1, marginRight: 12 },
  greetingText: { ...T.heroTitle, lineHeight: 28 },
  greetingSubtext: {
    ...T.body,
    color: Colors.textTertiary,
    fontWeight: FontWeight.medium,
    marginTop: 4,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    paddingTop: 2,
  },
  mapBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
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
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 42,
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
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  chipSelected: { backgroundColor: '#34C759', borderColor: '#34C759' },
  chipText: { ...T.bodySmall, color: 'rgba(255,255,255,0.8)' },
  chipTextSelected: { color: Colors.textPrimary, fontWeight: FontWeight.bold },
  clearFiltersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingTop: 14,
    paddingBottom: 2,
  },
  clearFiltersButtonText: {
    color: Colors.accent,
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 8,
  },
  sectionTitle: { ...T.sectionHeader, fontWeight: FontWeight.bold, flex: 1 },
  sectionCount: { ...T.body, color: Colors.textMuted, marginRight: 4 },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(52,199,89,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyText: { ...T.emptyTitle },
  emptySubtext: { ...T.emptySubtitle, marginTop: 8, paddingHorizontal: 32 },
  emptyButton: {
    marginTop: 16,
    backgroundColor: Colors.accent,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyButtonText: { ...T.button },
  emptyActions: {
    marginTop: 16,
    alignItems: 'center',
    gap: 10,
    width: '100%',
    paddingHorizontal: 24,
  },
  emptyButtonInStack: {
    marginTop: 0,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  emptyButtonSecondary: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  emptyButtonSecondaryText: {
    ...T.button,
    color: 'rgba(255,255,255,0.85)',
  },
});

export default function HomeScreen() {
  return (
    <LocationProvider>
      <HomeScreenContent />
    </LocationProvider>
  );
}
