import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import { FacilityFavorite } from '../src/types';
import { getFavoriteFacilities, removeFromFavorites } from '../src/services/facilityFavorites';
import { supabase } from '../src/services/supabase';
import { LocationProvider, useLocation } from '../src/contexts/LocationContext';
import { calculateDistance } from '../src/utils/distance';
import { isFacilityOpen, getFacilityUpcomingSummary, FacilityNextRun } from '../src/services/facilities';
import { FacilityCardSkeleton } from '../src/components/SkeletonLoader';
import { FacilityCard } from '../src/components/FacilityCard';
import { EmptyState } from '../src/components/EmptyState';

interface FacilityWithDistance extends FacilityFavorite {
  distance?: number;
}

function FavoritesScreenContent() {
  const { user } = useAuth();
  const { location } = useLocation();
  const router = useRouter();
  const [favorites, setFavorites] = useState<FacilityWithDistance[]>([]);
  const [runCounts, setRunCounts] = useState<Record<string, number>>({});
  const [nextRunByFacility, setNextRunByFacility] = useState<Record<string, FacilityNextRun>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    fetchFavorites();
    fetchRunCounts();

    // Subscribe to real-time changes
    const subscription = supabase
      .channel('favorites_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'facility_favorites',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          fetchFavorites();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [user]);

  const fetchFavorites = async () => {
    if (!user) return;
    try {
      const data = await getFavoriteFacilities(user.id);

      // Calculate distances if location is available
      const withDistances: FacilityWithDistance[] = data.map((fav) => {
        if (location && fav.facility) {
          const distance = calculateDistance(
            location.coords.latitude,
            location.coords.longitude,
            fav.facility.latitude,
            fav.facility.longitude
          );
          return { ...fav, distance };
        }
        return { ...fav, distance: undefined };
      });

      // Sort by distance if available
      const sorted = withDistances.sort((a, b) => {
        if (a.distance !== undefined && b.distance !== undefined) {
          return a.distance - b.distance;
        }
        if (a.distance !== undefined) return -1;
        if (b.distance !== undefined) return 1;
        return 0;
      });

      setFavorites(sorted);
    } catch (error) {
      console.error('Error fetching favorites:', error);
      Alert.alert('Error', 'Failed to load favorite facilities');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchFavorites();
    fetchRunCounts();
  };

  const handleRemoveFavorite = async (facilityId: string) => {
    if (!user) return;
    Alert.alert(
      'Remove from favorites?',
      'This facility will be removed from your favorites. You can add it back anytime.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeFromFavorites(user.id, facilityId);
              setFavorites((prev) => prev.filter((fav) => fav.facility_id !== facilityId));
            } catch (error) {
              console.error('Error removing favorite:', error);
              Alert.alert('Error', 'Failed to remove favorite');
            }
          },
        },
      ]
    );
  };

  const renderFacility = ({ item }: { item: FacilityWithDistance }) => {
    const facility = item.facility;
    if (!facility) return null;

    const next = nextRunByFacility[facility.id];
    const enrichedFacility = {
      ...facility,
      distance: item.distance,
      upcoming_runs_count: runCounts[facility.id] ?? 0,
      next_run_time: next?.start_time,
      next_run_format: next?.format,
      next_run_player_count: next?.player_count,
      next_run_max_players: next?.max_players,
      is_open: isFacilityOpen(facility),
    };

    return (
      <View style={styles.cardWrapper}>
        <FacilityCard
          facility={enrichedFacility}
          variant="list"
          onPress={() => router.push(`/facility/${facility.id}`)}
          showUnfavorite
          onUnfavorite={() => handleRemoveFavorite(facility.id)}
        />
        <TouchableOpacity
          style={styles.removeBtn}
          onPress={() => handleRemoveFavorite(facility.id)}
        >
          <Ionicons name="heart-dislike-outline" size={16} color="rgba(255,59,48,0.9)" />
          <Text style={styles.removeBtnText}>Remove from favorites</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Favorites</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ padding: 16 }}>
          <FacilityCardSkeleton />
          <FacilityCardSkeleton />
          <FacilityCardSkeleton />
        </View>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Favorites</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.center}>
          <Text style={styles.notSignedIn}>Please sign in to view favorites</Text>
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
        <Text style={styles.topTitle}>Favorites</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={favorites}
        keyExtractor={(item) => item.id}
        renderItem={renderFacility}
        contentContainerStyle={
          favorites.length === 0 ? styles.emptyContainer : styles.listContainer
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="heart-outline"
            iconColor="rgba(255,59,48,0.5)"
            title="No favorites yet"
            subtitle="Tap the heart icon on any facility to save it here for quick access."
            action={{ label: 'Browse Facilities', icon: 'compass-outline', onPress: () => router.push('/browse-facilities') }}
          />
        }
      />
    </View>
  );
}

export default function FavoritesScreen() {
  return (
    <LocationProvider>
      <FavoritesScreenContent />
    </LocationProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a1a10',
  },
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
  backBtn: {
    padding: 8,
    width: 40,
  },
  topTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  notSignedIn: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 16,
    textAlign: 'center',
  },
  cardWrapper: {
    marginBottom: 16,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: -4,
    marginHorizontal: 4,
  },
  removeBtnText: {
    color: 'rgba(255,59,48,0.9)',
    fontSize: 13,
    fontWeight: '600',
  },
  listContainer: {
    padding: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
  },
  emptySubtext: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
});
