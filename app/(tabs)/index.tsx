import React, { useEffect, useState, useMemo, useRef } from 'react';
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
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { LocationProvider, useLocation } from '../../src/contexts/LocationContext';
import { useNotificationCenter } from '../../src/contexts/NotificationCenterContext';
import { Facility } from '../../src/types';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { calculateDistance } from '../../src/utils/distance';
import { formatDistance } from '../../src/utils/formatDistance';
import { FacilityCardSkeleton } from '../../src/components/SkeletonLoader';
import { ErrorView } from '../../src/components/ErrorView';
import { mediumHaptic } from '../../src/utils/haptics';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { SmartSuggestions } from '../../src/components/SmartSuggestions';
import { openDirections } from '../../src/utils/directions';

type SortOption = 'name' | 'distance';

interface FacilityWithDistance extends Facility {
  distance?: number;
  upcoming_runs_count?: number;
  next_run_time?: string;
}

// Separate component for facility card to use hooks
function FacilityCard({ item, router }: { item: FacilityWithDistance; router: any }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const getTimingBadge = (
    startTimeISO: string
  ): { label: 'Live now' | 'Starting soon'; variant: 'live' | 'soon' } | null => {
    const start = new Date(startTimeISO).getTime();
    if (Number.isNaN(start)) return null;
    const now = Date.now();

    const minutesUntil = (start - now) / (1000 * 60);
    // "Live now" window: from 15 minutes before start up to 90 minutes after start
    if (minutesUntil <= 15 && minutesUntil >= -90) {
      return { label: 'Live now', variant: 'live' };
    }
    // "Starting soon" window: within the next 60 minutes
    if (minutesUntil > 15 && minutesUntil <= 60) {
      return { label: 'Starting soon', variant: 'soon' };
    }
    return null;
  };

  const formatNextRun = (startTimeISO: string) => {
    const d = new Date(startTimeISO);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const isToday = d >= startOfToday && d < startOfTomorrow;
    const isTomorrow = d >= startOfTomorrow && d < new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);

    if (isToday) return `Today ${time}`;
    if (isTomorrow) return `Tomorrow ${time}`;

    const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${date} ${time}`;
  };

  const timingBadge = item.next_run_time ? getTimingBadge(item.next_run_time) : null;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
      tension: 300,
      friction: 10,
    }).start();
    mediumHaptic();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 300,
      friction: 10,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => router.push({ pathname: '/facility/[facilityId]', params: { facilityId: item.id } })}
        onLongPress={async () => {
          const ok = await openDirections({
            latitude: item.latitude,
            longitude: item.longitude,
            address: item.address,
            label: item.name,
          });
          if (!ok) Alert.alert('Error', 'Could not open directions');
        }}
      >
        <View style={styles.imageContainer}>
          {item.image_url ? (
            <Image 
              source={{ uri: item.image_url }} 
              style={styles.cardImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
              placeholder={{ blurhash: 'LGF5]+Yk^6#M@-5c,1J5@[or[Q6.' }}
              recyclingKey={item.id}
              onError={(error) => {
                console.error('Image load error for facility:', item.name, 'URL:', item.image_url, 'Error:', error);
              }}
              onLoad={() => {
                console.log('Image loaded successfully for facility:', item.name);
              }}
            />
          ) : (
            <View style={styles.cardImagePlaceholder}>
              <Ionicons name="image-outline" size={32} color="rgba(255,255,255,0.3)" />
            </View>
          )}
          {/* Gradient overlay */}
          <LinearGradient
            colors={['transparent', 'rgba(11,18,32,0.7)']}
            style={styles.imageGradient}
          />
          {/* Sport badge */}
          {typeof item.sport_type === 'string' && item.sport_type.trim().length > 0 ? (
            <View style={styles.sportBadge}>
              <Text style={styles.sportBadgeText}>{item.sport_type}</Text>
            </View>
          ) : null}
          {/* Rating badge */}
          {item.average_rating && typeof item.average_rating === 'number' && item.average_rating > 0 ? (
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={10} color="#FFD700" />
              <Text style={styles.ratingText}>{item.average_rating.toFixed(1)}</Text>
            </View>
          ) : null}
          {/* Timing badge */}
          {timingBadge ? (
            <View
              style={[
                styles.timingBadge,
                timingBadge.variant === 'live' ? styles.timingBadgeLive : styles.timingBadgeSoon,
              ]}
            >
              <View style={styles.timingDot} />
              <Text style={styles.timingBadgeText}>{timingBadge.label}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.cardContent}>
          <Text style={styles.facility} numberOfLines={1}>{item.name && typeof item.name === 'string' ? item.name : 'Unnamed Facility'}</Text>
          <View style={styles.cardMetaRow}>
            {item.distance !== undefined && item.distance !== null && !isNaN(item.distance) ? (
              <View style={styles.distanceBadge}>
                <Ionicons name="location" size={10} color="#5ac8fa" />
                <Text style={styles.distanceText}>{formatDistance(item.distance)}</Text>
              </View>
            ) : (
              <View />
            )}

            <TouchableOpacity
              style={styles.directionsButton}
              activeOpacity={0.85}
              onPress={async () => {
                const ok = await openDirections({
                  latitude: item.latitude,
                  longitude: item.longitude,
                  address: item.address,
                  label: item.name,
                });
                if (!ok) Alert.alert('Error', 'Could not open directions');
              }}
            >
              <Ionicons name="navigate-outline" size={14} color="rgba(255,255,255,0.85)" />
              <Text style={styles.directionsButtonText}>Directions</Text>
            </TouchableOpacity>

            <View style={styles.viewRunsHint}>
              <Text style={styles.viewRunsText}>View runs</Text>
              {typeof item.upcoming_runs_count === 'number' ? (
                <View
                  style={[
                    styles.runCountBadge,
                    item.upcoming_runs_count > 0 ? styles.runCountBadgeActive : styles.runCountBadgeEmpty,
                  ]}
                >
                  <Text
                    style={[
                      styles.runCountText,
                      item.upcoming_runs_count > 0 ? styles.runCountTextActive : styles.runCountTextEmpty,
                    ]}
                  >
                    {item.upcoming_runs_count.toString()}
                  </Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
            </View>
          </View>

          {item.next_run_time ? (
            <View style={styles.nextRunRow}>
              <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.7)" />
              <Text style={styles.nextRunText}>{`Next run: ${formatNextRun(item.next_run_time)}`}</Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

function HomeScreenContent() {
  const { user } = useAuth();
  const { location } = useLocation();
  const { unreadCount } = useNotificationCenter();
  const router = useRouter();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [runCountsByFacilityId, setRunCountsByFacilityId] = useState<Record<string, number>>({});
  const [nextRunByFacilityId, setNextRunByFacilityId] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [selectedSportTypes, setSelectedSportTypes] = useState<Set<string>>(new Set());
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const listRef = useRef<FlatList<FacilityWithDistance> | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setAdminCheckLoading(false);
      setUserAvatar(null);
      return;
    }
    
    let isMounted = true;
    
    fetchFacilities();
    checkAdmin();
    fetchUserProfile();

    const facilitiesSubscription = supabase
      .channel('facilities_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'facilities',
        },
        () => {
          if (isMounted) {
            fetchFacilities();
          }
        }
      )
      .subscribe();

    const userProfileSubscription = supabase
      .channel('user_profile_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${user.id}`,
        },
        () => {
          if (isMounted) {
            fetchUserProfile();
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      facilitiesSubscription.unsubscribe();
      userProfileSubscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const fetchUserProfile = async () => {
    if (!user) return;
    
    try {
      const { data, error } = await supabase
        .from('users')
        .select('avatar_url')
        .eq('id', user.id)
        .single();
      
      if (error) throw error;
      setUserAvatar(data?.avatar_url || null);
    } catch (error) {
      console.error('Error fetching user profile:', error);
    }
  };

  const checkAdmin = async () => {
    if (!user) {
      setIsAdmin(false);
      setAdminCheckLoading(false);
      return;
    }
    
    try {
      setAdminCheckLoading(true);
      const { data, error } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();
      
      if (error) {
        console.error('Admin check error:', error);
        throw error;
      }
      
      const isAdminUser = !!data;
      // Use functional update to ensure we're using the latest state
      setIsAdmin((prev) => {
        console.log('Setting isAdmin:', { prev, new: isAdminUser, userId: user.id });
        return isAdminUser;
      });
      setAdminCheckLoading((prev) => {
        console.log('Setting adminCheckLoading to false, was:', prev);
        return false;
      });
      
      if (!isAdminUser) {
        console.log('User is not an admin. To become admin, run this SQL in Supabase:');
        console.log(`INSERT INTO public.admins (user_id) VALUES ('${user.id}');`);
      }
    } catch (error) {
      console.error('Error checking admin:', error);
      setIsAdmin(false);
      setAdminCheckLoading(false);
    }
  };

  const fetchFacilities = async () => {
    try {
      setError(null);
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      console.log(
        'Fetched facilities:',
        data?.map((f) => ({ id: f.id, name: f.name, image_url: f.image_url }))
      );
      const facilitiesData = (data || []) as Facility[];
      setFacilities(facilitiesData);

      // Fetch lightweight "upcoming runs" counts so users know where to tap to find games.
      try {
        const ids = facilitiesData.map((f) => f.id).filter(Boolean);
        if (ids.length === 0) {
          setRunCountsByFacilityId({});
          setNextRunByFacilityId({});
        } else {
          const now = new Date().toISOString();
          const { data: runsData, error: runsError } = await supabase
            .from('runs')
            .select('facility_id,start_time')
            .in('facility_id', ids)
            .gte('start_time', now)
            .neq('status', 'cancelled');

          if (runsError) throw runsError;

          const counts: Record<string, number> = {};
          const next: Record<string, string> = {};
          (runsData || []).forEach((r: any) => {
            const fid = r?.facility_id;
            const start = r?.start_time;
            if (typeof fid === 'string') {
              counts[fid] = (counts[fid] || 0) + 1;
              if (typeof start === 'string') {
                if (!next[fid] || new Date(start).getTime() < new Date(next[fid]).getTime()) {
                  next[fid] = start;
                }
              }
            }
          });
          setRunCountsByFacilityId(counts);
          setNextRunByFacilityId(next);
        }
      } catch (e) {
        console.warn('Failed to fetch upcoming run counts:', e);
        // Don't block the Home screen if this fails.
        setRunCountsByFacilityId({});
        setNextRunByFacilityId({});
      }
    } catch (error: any) {
      console.error('Error fetching facilities:', error);
      setError(error.message || 'Failed to load facilities. Please check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchFacilities();
  };

  // Get unique sport types from facilities
  const availableSportTypes = useMemo(() => {
    const sports = new Set<string>();
    facilities.forEach((f) => {
      if (f.sport_type) {
        sports.add(f.sport_type.toLowerCase());
      }
    });
    return Array.from(sports).sort();
  }, [facilities]);

  // Calculate distances and create facilities with distance
  const facilitiesWithDistance = useMemo((): FacilityWithDistance[] => {
    if (!location) {
      return facilities.map((f) => ({
        ...f,
        upcoming_runs_count: runCountsByFacilityId[f.id],
        next_run_time: nextRunByFacilityId[f.id],
      }));
    }

    return facilities.map((facility) => {
      const distance = calculateDistance(
        location.coords.latitude,
        location.coords.longitude,
        facility.latitude,
        facility.longitude
      );
      return {
        ...facility,
        distance,
        upcoming_runs_count: runCountsByFacilityId[facility.id],
        next_run_time: nextRunByFacilityId[facility.id],
      };
    });
  }, [facilities, location, runCountsByFacilityId, nextRunByFacilityId]);

  // Filter facilities by search query and sport type
  const filtered = useMemo(() => {
    return facilitiesWithDistance.filter((f) => {
      // Text search filter
      const q = query.trim().toLowerCase();
      const matchesSearch =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.sport_type.toLowerCase().includes(q) ||
        (f.address || '').toLowerCase().includes(q);

      // Sport type filter
      const matchesSportType =
        selectedSportTypes.size === 0 ||
        selectedSportTypes.has(f.sport_type.toLowerCase());

      return matchesSearch && matchesSportType;
    });
  }, [facilitiesWithDistance, query, selectedSportTypes]);

  // Sort facilities
  const sorted = useMemo(() => {
    const sortedList = [...filtered];
    if (sortBy === 'distance') {
      sortedList.sort((a, b) => {
        // Facilities with distance come first
        if (a.distance !== undefined && b.distance !== undefined) {
          return a.distance - b.distance;
        }
        if (a.distance !== undefined) return -1;
        if (b.distance !== undefined) return 1;
        return 0;
      });
    } else if (sortBy === 'name') {
      sortedList.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sortedList;
  }, [filtered, sortBy]);

  // Toggle sport type filter
  const toggleSportType = (sportType: string) => {
    mediumHaptic();
    const newSet = new Set(selectedSportTypes);
    if (newSet.has(sportType)) {
      newSet.delete(sportType);
    } else {
      newSet.add(sportType);
    }
    setSelectedSportTypes(newSet);
  };

  // Clear all filters
  const clearFilters = () => {
    mediumHaptic();
    setQuery('');
    setSelectedSportTypes(new Set());
  };

  // Check if any filters are active
  const hasActiveFilters = query.trim().length > 0 || selectedSportTypes.size > 0;

  const renderItem = ({ item }: { item: FacilityWithDistance }) => {
    return <FacilityCard item={item} router={router} />;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerRight}>
            {!adminCheckLoading && isAdmin && (
              <>
                <TouchableOpacity
                  onPress={() => router.push('/admin/dashboard')}
                  style={styles.adminBtn}
                  testID="admin-settings-button"
                >
                  <Ionicons name="settings" size={18} color="#fff" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => router.push('/admin/add-facility')}
                  style={styles.adminBtn}
                  testID="admin-add-button"
                >
                  <Ionicons name="add" size={18} color="#fff" />
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity
              onPress={() => router.push('/profile')}
              style={styles.profileButton}
            >
              {userAvatar ? (
                <Image
                  source={{ uri: userAvatar }}
                  style={styles.profileAvatar}
                  contentFit="cover"
                  transition={200}
                />
              ) : (
                <Ionicons name="person-circle-outline" size={20} color="#fff" />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/notifications')}
              style={styles.notificationButton}
            >
              <Ionicons name="notifications-outline" size={20} color="#fff" />
              {unreadCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount.toString()}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Discover</Text>
        </View>

        {/* Inline Sport Filters, Search, and Sort */}
        <View style={styles.controlsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sportFiltersContainer}
            style={styles.sportFiltersScrollView}
          >
            {availableSportTypes.map((sportType) => {
              if (!sportType || typeof sportType !== 'string') return null;
              const isSelected = selectedSportTypes.has(sportType);
              return (
                <TouchableOpacity
                  key={sportType}
                  style={[styles.sportChip, isSelected && styles.sportChipSelected]}
                  onPress={() => toggleSportType(sportType)}
                >
                  <Text
                    style={[styles.sportChipText, isSelected && styles.sportChipTextSelected]}
                  >
                    {`${String(sportType).charAt(0).toUpperCase()}${String(sportType).slice(1)}`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          
          {/* Compact Search Bar */}
          <View style={styles.searchInputContainer}>
            <Ionicons name="search" size={14} color="rgba(255,255,255,0.5)" style={styles.searchIcon} />
            <TextInput
              placeholder="Search..."
              placeholderTextColor="rgba(255,255,255,0.6)"
              value={query}
              onChangeText={setQuery}
              style={styles.search}
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} style={styles.clearBtn}>
                <Ionicons name="close-circle" size={14} color="rgba(255,255,255,0.5)" />
              </TouchableOpacity>
            )}
          </View>
          
          {location && (
            <View style={styles.sortContainer}>
              <TouchableOpacity
                style={[styles.sortBtn, sortBy === 'distance' && styles.sortBtnActive]}
                onPress={() => {
                  mediumHaptic();
                  setSortBy('distance');
                }}
              >
                <Ionicons
                  name="locate"
                  size={14}
                  color={sortBy === 'distance' ? '#fff' : 'rgba(255,255,255,0.6)'}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sortBtn, sortBy === 'name' && styles.sortBtnActive]}
                onPress={() => {
                  mediumHaptic();
                  setSortBy('name');
                }}
              >
                <Ionicons
                  name="text"
                  size={14}
                  color={sortBy === 'name' ? '#fff' : 'rgba(255,255,255,0.6)'}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Clear filters button - only show when filters are active */}
        {hasActiveFilters && (
          <TouchableOpacity onPress={clearFilters} style={styles.clearFiltersButton}>
            <Ionicons name="close-circle" size={14} color="#5ac8fa" />
            <Text style={styles.clearFiltersButtonText}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
      {loading && !refreshing ? (
        <FlatList
          ref={listRef as any}
          data={[1, 2, 3, 4, 5]}
          keyExtractor={(item) => item.toString()}
          renderItem={() => <FacilityCardSkeleton />}
          contentContainerStyle={styles.listContainer}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            const layoutH = e.nativeEvent.layoutMeasurement.height;
            const contentH = e.nativeEvent.contentSize.height;
            setShowScrollTop(y > 400);
            setShowScrollBottom(contentH - (y + layoutH) > 400);
          }}
          scrollEventThrottle={16}
        />
      ) : error ? (
        <ErrorView message={error} onRetry={fetchFacilities} />
      ) : (
        <FlatList
          ref={listRef as any}
          data={sorted}
          keyExtractor={(item) => item?.id || String(Math.random())}
          renderItem={renderItem}
          contentContainerStyle={sorted.length === 0 ? styles.emptyContainer : undefined}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            const layoutH = e.nativeEvent.layoutMeasurement.height;
            const contentH = e.nativeEvent.contentSize.height;
            setShowScrollTop(y > 400);
            setShowScrollBottom(contentH - (y + layoutH) > 400);
          }}
          scrollEventThrottle={16}
          ListHeaderComponent={
            user && !hasActiveFilters ? (
              <View>
                <SmartSuggestions
                  userId={user.id}
                  userLocation={location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : undefined}
                />
                {sorted.length > 0 && (
                  <View style={styles.sectionHeader}>
                    <Ionicons name="business" size={18} color="#666" />
                    <Text style={styles.sectionHeaderText}>Facilities</Text>
                  </View>
                )}
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {hasActiveFilters
                  ? 'No facilities match your filters.'
                  : !adminCheckLoading && isAdmin
                    ? 'No facilities yet. Tap + to add your first facility.'
                    : 'No facilities yet. Check back soon.'}
              </Text>
              {!hasActiveFilters ? (
                <Text style={styles.emptySubtext}>
                  Facilities are where you’ll find upcoming runs.
                </Text>
              ) : null}
              {hasActiveFilters && (
                <TouchableOpacity onPress={clearFilters} style={styles.clearFiltersButton}>
                  <Text style={styles.clearFiltersButtonText}>Clear Filters</Text>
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
        style={{ bottom: 76 }}
      />

      <ScrollToTopButton
        visible={showScrollBottom}
        theme="dark"
        direction="bottom"
        onPress={() => listRef.current?.scrollToEnd({ animated: true })}
        style={{ bottom: 24 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0b1220',
    paddingHorizontal: 12,
    paddingTop: 54,
  },
  header: {
    paddingBottom: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  sortContainer: {
    flexDirection: 'row',
    gap: 6,
    flexShrink: 0,
  },
  sortBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortBtnActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
  },
  profileButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    overflow: 'hidden',
  },
  profileAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  notificationButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: '#0b1220',
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  adminBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  sportFiltersScrollView: {
    flexShrink: 1,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 10,
    paddingHorizontal: 8,
    height: 36,
    minWidth: 120,
    maxWidth: 200,
  },
  searchIcon: {
    marginRight: 6,
  },
  search: {
    flex: 1,
    color: '#fff',
    paddingVertical: 0,
    fontSize: 13,
  },
  clearBtn: {
    marginLeft: 8,
    padding: 4,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBtnActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  filtersPanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  filtersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  filtersTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  clearFiltersBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  clearFiltersText: {
    color: '#5ac8fa',
    fontSize: 14,
    fontWeight: '600',
  },
  sportFiltersContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 8,
  },
  sportChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  sportChipSelected: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  sportChipText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
  },
  sportChipTextSelected: {
    color: '#fff',
    fontWeight: '700',
  },
  clearFiltersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  clearFiltersButtonText: {
    color: '#5ac8fa',
    fontSize: 13,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0b1220',
  },
  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  imageContainer: {
    position: 'relative',
    height: 120,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  cardImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
  },
  sportBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(52, 199, 89, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sportBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  ratingText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  timingBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
  },
  timingBadgeLive: {
    backgroundColor: 'rgba(255, 59, 48, 0.92)',
  },
  timingBadgeSoon: {
    backgroundColor: 'rgba(255, 149, 0, 0.92)',
  },
  timingDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: '#fff',
    opacity: 0.95,
  },
  timingBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  cardContent: {
    padding: 12,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  facility: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 6,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    fontSize: 12,
    color: '#5ac8fa',
    fontWeight: '600',
  },
  directionsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  directionsButtonText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '700',
  },
  viewRunsHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  viewRunsText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '700',
  },
  nextRunRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nextRunText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '600',
  },
  runCountBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  runCountBadgeActive: {
    backgroundColor: 'rgba(90, 200, 250, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(90, 200, 250, 0.35)',
  },
  runCountBadgeEmpty: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  runCountText: {
    fontSize: 11,
    fontWeight: '800',
  },
  runCountTextActive: {
    color: '#5ac8fa',
  },
  runCountTextEmpty: {
    color: 'rgba(255,255,255,0.7)',
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.75)',
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 13,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
    paddingHorizontal: 24,
    lineHeight: 18,
  },
  listContainer: {
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  sectionHeaderText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.8)',
  },
});

export default function HomeScreen() {
  return (
    <LocationProvider>
      <HomeScreenContent />
    </LocationProvider>
  );
}
