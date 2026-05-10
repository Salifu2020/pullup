import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  TextInput,
  FlatList,
} from 'react-native';
import MapView, { Region, Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { LocationProvider, useLocation } from '../../src/contexts/LocationContext';
import * as Location from 'expo-location';
import { FontSize, FontWeight } from '../../src/styles/typography';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

function PickLocationContent() {
  const router = useRouter();
  const params = useLocalSearchParams<{ 
    initialLat?: string; 
    initialLng?: string;
    onSelect?: string;
    facilityId?: string;
  }>();
  const { location: currentLocation } = useLocation();
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [mapRegion, setMapRegion] = useState<Region | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const initializeMap = async () => {
      if (params.initialLat && params.initialLng) {
        const lat = parseFloat(params.initialLat);
        const lng = parseFloat(params.initialLng);
        if (!isNaN(lat) && !isNaN(lng)) {
          setSelectedLocation({ lat, lng });
          setMapRegion({
            latitude: lat,
            longitude: lng,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          });
          setLoading(false);
          return;
        }
      }

      if (currentLocation) {
        const lat = currentLocation.coords.latitude;
        const lng = currentLocation.coords.longitude;
        setMapRegion({
          latitude: lat,
          longitude: lng,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
        setSelectedLocation({ lat, lng });
      } else {
        setMapRegion({
          latitude: 40.7128,
          longitude: -74.0060,
          latitudeDelta: 0.1,
          longitudeDelta: 0.1,
        });
      }
      setLoading(false);
    };

    initializeMap();
  }, [currentLocation, params.initialLat, params.initialLng]);

  const handleMapPress = (event: any) => {
    const { latitude, longitude } = event.nativeEvent.coordinate;
    setSelectedLocation({ lat: latitude, lng: longitude });
  };

  const handleUseCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required to use your current location.');
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const lat = location.coords.latitude;
      const lng = location.coords.longitude;
      setSelectedLocation({ lat, lng });
      setMapRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
    } catch (error: any) {
      Alert.alert('Error', 'Failed to get current location');
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5`,
        {
          headers: {
            'User-Agent': 'PullUp App',
          },
        }
      );
      const data = await response.json();
      setSearchResults(data);
    } catch (error: any) {
      console.error('Search error:', error);
      Alert.alert('Search Error', 'Failed to search for locations. Please try again.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (result: { lat: string; lon: string; display_name: string }) => {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    
    if (!isNaN(lat) && !isNaN(lng)) {
      setSelectedLocation({ lat, lng });
      setMapRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
      setSearchQuery(result.display_name);
      setSearchResults([]);
    }
  };

  const handleConfirm = () => {
    if (!selectedLocation) {
      Alert.alert('No Location Selected', 'Please tap on the map to select a location.');
      return;
    }

    router.replace({
      pathname: '/admin/add-facility',
      params: {
        selectedLat: selectedLocation.lat.toString(),
        selectedLng: selectedLocation.lng.toString(),
        ...(params.facilityId && { facilityId: params.facilityId }),
      },
    });
  };

  if (loading || !mapRegion) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
        <Text style={styles.loadingText}>Loading map...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader title="Pick location" subtitle="Facility coordinates" />

      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <Ionicons name="search" size={18} color={AdminColors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search for a location..."
            placeholderTextColor={AdminColors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => { setSearchQuery(''); setSearchResults([]); }}>
              <Ionicons name="close-circle" size={18} color={AdminColors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        {searching && (
          <View style={styles.searchingIndicator}>
            <ActivityIndicator size="small" color={AdminColors.accentStrong} />
            <Text style={styles.searchingText}>Searching...</Text>
          </View>
        )}
        {searchResults.length > 0 && (
          <FlatList
            data={searchResults}
            keyExtractor={(item, index) => `${item.lat}-${item.lon}-${index}`}
            style={styles.searchResults}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.searchResultItem}
                onPress={() => handleSelectSearchResult(item)}
              >
                <Ionicons name="location" size={18} color={AdminColors.accentStrong} />
                <Text style={styles.searchResultText} numberOfLines={2}>
                  {item.display_name}
                </Text>
              </TouchableOpacity>
            )}
          />
        )}
      </View>

      <View style={styles.mapContainer}>
        <MapView
          provider={Platform.OS === 'ios' ? PROVIDER_DEFAULT : undefined}
          style={styles.map}
          initialRegion={mapRegion}
          onPress={handleMapPress}
          showsUserLocation={true}
          showsMyLocationButton={true}
        >
          {selectedLocation && (
            <Marker
              coordinate={{
                latitude: selectedLocation.lat,
                longitude: selectedLocation.lng,
              }}
              title="Selected Location"
            />
          )}
        </MapView>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity
          style={styles.currentLocationButton}
          onPress={handleUseCurrentLocation}
        >
          <Ionicons name="locate" size={20} color={AdminColors.accentStrong} />
          <Text style={styles.currentLocationText}>Use My Location</Text>
        </TouchableOpacity>

        {selectedLocation && (
          <View style={styles.coordinatesDisplay}>
            <Text style={styles.coordinatesLabel}>Selected Coordinates:</Text>
            <Text style={styles.coordinatesText}>
              {selectedLocation.lat.toFixed(6)}, {selectedLocation.lng.toFixed(6)}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.confirmButton,
            !selectedLocation && styles.confirmButtonDisabled,
          ]}
          onPress={handleConfirm}
          disabled={!selectedLocation}
        >
          <Text style={styles.confirmButtonText}>Confirm Location</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function PickLocationScreen() {
  return (
    <LocationProvider>
      <PickLocationContent />
    </LocationProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AdminColors.bg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: AdminColors.bg,
  },
  loadingText: {
    marginTop: 12,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textSecondary,
  },
  searchContainer: {
    borderBottomWidth: 1,
    borderBottomColor: AdminColors.borderMuted,
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 1000,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AdminColors.surfaceMuted,
    borderRadius: AdminRadii.control,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.text,
  },
  searchingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    gap: 8,
  },
  searchingText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textSecondary,
  },
  searchResults: {
    maxHeight: 200,
    backgroundColor: AdminColors.surfaceRaised,
    borderRadius: AdminRadii.control,
    marginTop: 8,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: AdminColors.borderMuted,
    gap: 10,
  },
  searchResultText: {
    flex: 1,
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.text,
  },
  mapContainer: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  controls: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: AdminColors.border,
  },
  currentLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: AdminColors.surfaceMuted,
    borderRadius: AdminRadii.control,
    marginBottom: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  currentLocationText: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: AdminColors.accentStrong,
  },
  coordinatesDisplay: {
    backgroundColor: AdminColors.surfaceMuted,
    padding: 12,
    borderRadius: AdminRadii.control,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  coordinatesLabel: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textMuted,
    marginBottom: 4,
  },
  coordinatesText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.bold,
    color: AdminColors.text,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  confirmButton: {
    backgroundColor: AdminColors.accent,
    padding: 16,
    borderRadius: AdminRadii.control,
    alignItems: 'center',
  },
  confirmButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  confirmButtonText: {
    color: '#0a1a10',
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
  },
});
