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
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import { FacilityFavorite } from '../src/types';
import { getFavoriteFacilities, removeFromFavorites } from '../src/services/facilityFavorites';
import { supabase } from '../src/services/supabase';
import { LocationProvider, useLocation } from '../src/contexts/LocationContext';
import { calculateDistance } from '../src/utils/distance';
import { formatDistance } from '../src/utils/formatDistance';

interface FacilityWithDistance extends FacilityFavorite {
  distance?: number;
}

function FavoritesScreenContent() {
  const { user } = useAuth();
  const { location } = useLocation();
  const router = useRouter();
  const [favorites, setFavorites] = useState<FacilityWithDistance[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    fetchFavorites();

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
      const withDistances = data.map((fav) => {
        if (location && fav.facility) {
          const distance = calculateDistance(
            location.coords.latitude,
            location.coords.longitude,
            fav.facility.latitude,
            fav.facility.longitude
          );
          return { ...fav, distance };
        }
        return fav;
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
  };

  const handleRemoveFavorite = async (facilityId: string) => {
    if (!user) return;
    try {
      await removeFromFavorites(user.id, facilityId);
      setFavorites(favorites.filter((fav) => fav.facility_id !== facilityId));
    } catch (error) {
      console.error('Error removing favorite:', error);
      Alert.alert('Error', 'Failed to remove favorite');
    }
  };

  const renderFacility = ({ item }: { item: FacilityWithDistance }) => {
    const facility = item.facility;
    if (!facility) return null;

    return (
      <TouchableOpacity
        style={styles.facilityCard}
        onPress={() => router.push(`/facility/${facility.id}`)}
      >
        {facility.image_url ? (
          <Image
            source={{ uri: facility.image_url }}
            style={styles.facilityImage}
            contentFit="cover"
            transition={200}
          />
        ) : (
          <View style={styles.facilityImagePlaceholder}>
            <Ionicons name="image-outline" size={30} color="rgba(255,255,255,0.3)" />
          </View>
        )}
        <View style={styles.facilityInfo}>
          <View style={styles.facilityHeader}>
            <Text style={styles.facilityName}>{facility.name}</Text>
            <TouchableOpacity
              onPress={() => handleRemoveFavorite(facility.id)}
              style={styles.unfavoriteBtn}
            >
              <Ionicons name="heart" size={20} color="#FF3B30" />
            </TouchableOpacity>
          </View>
          <Text style={styles.facilitySport}>{facility.sport_type}</Text>
          {facility.address && (
            <Text style={styles.facilityAddress}>{facility.address}</Text>
          )}
          {item.distance !== undefined && (
            <View style={styles.distanceContainer}>
              <Ionicons name="location-outline" size={14} color="#5ac8fa" />
              <Text style={styles.distanceText}>
                {formatDistance(item.distance)}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#007AFF" />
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
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="heart-outline" size={64} color="rgba(255,255,255,0.3)" />
            <Text style={styles.emptyText}>No favorite facilities yet</Text>
            <Text style={styles.emptySubtext}>
              Tap the heart icon on any facility to add it to favorites
            </Text>
          </View>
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
    backgroundColor: '#0b1220',
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0b1220',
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
  facilityCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  facilityImage: {
    width: 100,
    height: 100,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  facilityImagePlaceholder: {
    width: 100,
    height: 100,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  facilityInfo: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  facilityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  facilityName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
    marginRight: 8,
  },
  unfavoriteBtn: {
    padding: 4,
  },
  facilitySport: {
    color: '#34C759',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    textTransform: 'capitalize',
  },
  facilityAddress: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    marginTop: 4,
  },
  distanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 4,
  },
  distanceText: {
    color: '#5ac8fa',
    fontSize: 12,
    fontWeight: '600',
  },
});
