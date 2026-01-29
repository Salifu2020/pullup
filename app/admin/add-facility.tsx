import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase } from '../../src/services/supabase';
import { pickImage, uploadImageToStorage } from '../../src/services/imageUpload';
import * as SecureStore from 'expo-secure-store';

export default function AddFacilityScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ 
    selectedLat?: string; 
    selectedLng?: string;
    facilityId?: string;
  }>();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sportType, setSportType] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [saving, setSaving] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [facilityLoaded, setFacilityLoaded] = useState(false);
  
  // Amenities and operating hours
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [operatingHours, setOperatingHours] = useState<{ [key: string]: string }>({});
  
  const availableAmenities = ['Parking', 'Restrooms', 'Equipment', 'Water', 'Lighting', 'Seating'];
  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const dayLabels: { [key: string]: string } = {
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday',
  };

  // Save form state before navigating away
  const saveFormState = async () => {
    try {
      await SecureStore.setItemAsync('facility_form_state', JSON.stringify({
        name,
        sportType,
        address,
        latitude,
        longitude,
        imageUri,
        existingImageUrl,
        facilityId: params.facilityId,
      }));
    } catch (error) {
      console.error('Error saving form state:', error);
    }
  };

  // Restore form state when component mounts
  const restoreFormState = async () => {
    try {
      const saved = await SecureStore.getItemAsync('facility_form_state');
      if (saved) {
        const state = JSON.parse(saved);
        // Only restore if it's for the same facility (or new facility)
        if (state.facilityId === params.facilityId || (!params.facilityId && !state.facilityId)) {
          if (state.name) setName(state.name);
          if (state.sportType) setSportType(state.sportType);
          if (state.address) setAddress(state.address);
          // Don't restore coordinates if we have new ones from map picker
          if (!params.selectedLat && !params.selectedLng) {
            if (state.latitude) setLatitude(state.latitude);
            if (state.longitude) setLongitude(state.longitude);
          }
          if (state.imageUri) setImageUri(state.imageUri);
          if (state.existingImageUrl) setExistingImageUrl(state.existingImageUrl);
          // Clear saved state after restoring
          await SecureStore.deleteItemAsync('facility_form_state');
        }
      }
    } catch (error) {
      console.error('Error restoring form state:', error);
    }
  };

  // Update coordinates when returning from map picker
  useFocusEffect(
    useCallback(() => {
      if (params.selectedLat && params.selectedLng) {
        const lat = parseFloat(params.selectedLat);
        const lng = parseFloat(params.selectedLng);
        if (!isNaN(lat) && !isNaN(lng)) {
          console.log('Updating coordinates from map picker:', lat, lng);
          setLatitude(lat.toString());
          setLongitude(lng.toString());
          // Clear the params to avoid updating again on next focus
          router.setParams({
            selectedLat: undefined,
            selectedLng: undefined,
          });
        }
      }
    }, [params.selectedLat, params.selectedLng, router])
  );

  useEffect(() => {
    (async () => {
      if (!user) return;
      const { data, error } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();
      setIsAdmin(!!data && !error);
      
      // Restore form state first (if navigating back from map picker)
      await restoreFormState();
      
      // Update coordinates from map picker if provided (this takes precedence over restored state)
      if (params.selectedLat && params.selectedLng) {
        const lat = parseFloat(params.selectedLat);
        const lng = parseFloat(params.selectedLng);
        if (!isNaN(lat) && !isNaN(lng)) {
          console.log('Setting coordinates from map picker:', lat, lng);
          setLatitude(lat.toString());
          setLongitude(lng.toString());
        }
      }
      
      // If facilityId is provided, load the facility for editing
      // Only load if we haven't already loaded it and form is empty
      if (params.facilityId && !facilityLoaded && !name) {
        setIsEditing(true);
        await loadFacility(params.facilityId);
        setFacilityLoaded(true);
      }
      
      setLoading(false);
    })();
  }, [user, params.facilityId, params.selectedLat, params.selectedLng]);

  const loadFacility = async (facilityId: string) => {
    try {
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .eq('id', facilityId)
        .single();
      
      if (error) throw error;
      
      if (data) {
        setName(data.name || '');
        setSportType(data.sport_type || '');
        setAddress(data.address || '');
        setLatitude(data.latitude?.toString() || '');
        setLongitude(data.longitude?.toString() || '');
        setExistingImageUrl(data.image_url || null);
        setSelectedAmenities(data.amenities || []);
        setOperatingHours(data.operating_hours || {});
      }
    } catch (error: any) {
      console.error('Error loading facility:', error);
      Alert.alert('Error', 'Failed to load facility');
      router.back();
    }
  };

  const handlePickImage = async () => {
    const uri = await pickImage();
    if (uri) {
      setImageUri(uri);
    }
  };

  const save = async () => {
    if (!isAdmin) {
      Alert.alert('Not allowed', 'You are not an admin.');
      return;
    }
    if (!name.trim() || !sportType.trim() || !latitude.trim() || !longitude.trim()) {
      Alert.alert('Missing info', 'Name, sport type, latitude and longitude are required.');
      return;
    }
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      Alert.alert('Invalid coords', 'Latitude/longitude must be numbers.');
      return;
    }

    setSaving(true);
    try {
      let imageUrl: string | null = existingImageUrl;

      // Upload new image if selected
      if (imageUri) {
        setUploadingImage(true);
        const facilityId = isEditing ? params.facilityId! : `facility-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        console.log('Starting image upload for facility:', facilityId);
        imageUrl = await uploadImageToStorage(imageUri, facilityId);
        setUploadingImage(false);
        if (!imageUrl) {
          Alert.alert('Warning', 'Image upload failed, but facility will be saved without image.');
          // Don't keep existing image if upload failed - set to null
          imageUrl = null;
        } else {
          console.log('Image upload successful, URL:', imageUrl);
        }
      }

      if (isEditing && params.facilityId) {
        // Update existing facility
        console.log('Updating facility with image URL:', imageUrl);
        const { error, data } = await supabase
          .from('facilities')
          .update({
            name: name.trim(),
            sport_type: sportType.trim().toLowerCase(),
            address: address.trim() || null,
            latitude: lat,
            longitude: lng,
            image_url: imageUrl,
            amenities: selectedAmenities.length > 0 ? selectedAmenities : null,
            operating_hours: Object.keys(operatingHours).length > 0 ? operatingHours : null,
          })
          .eq('id', params.facilityId)
          .select();
        if (error) throw error;
        console.log('Facility updated, returned data:', data);
        Alert.alert('Saved', 'Facility updated.');
      } else {
        // Create new facility
        console.log('Creating facility with image URL:', imageUrl);
        const { error, data } = await supabase.from('facilities').insert({
          name: name.trim(),
          sport_type: sportType.trim().toLowerCase(),
          address: address.trim() || null,
          latitude: lat,
          longitude: lng,
          image_url: imageUrl,
          amenities: selectedAmenities.length > 0 ? selectedAmenities : null,
          operating_hours: Object.keys(operatingHours).length > 0 ? operatingHours : null,
        }).select();
        if (error) throw error;
        console.log('Facility created, returned data:', data);
        Alert.alert('Saved', 'Facility added.');
      }
      // Clear saved form state after successful save
      await SecureStore.deleteItemAsync('facility_form_state').catch(() => {});
      router.back();
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e.message || `Failed to ${isEditing ? 'update' : 'add'} facility`);
    } finally {
      setSaving(false);
      setUploadingImage(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>{isEditing ? 'Edit Facility' : 'Add Facility'}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.center}>
          <Text style={styles.notAllowed}>Admin access required.</Text>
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
        <Text style={styles.topTitle}>Add Facility</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.form}>
        <Text style={styles.label}>Facility Image (optional)</Text>
        {imageUri ? (
          <View style={styles.imageContainer}>
            <Image source={{ uri: imageUri }} style={styles.imagePreview} />
            <TouchableOpacity
              style={styles.removeImageBtn}
              onPress={() => setImageUri(null)}
            >
              <Ionicons name="close-circle" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        ) : existingImageUrl ? (
          <View style={styles.imageContainer}>
            <Image source={{ uri: existingImageUrl }} style={styles.imagePreview} />
            <TouchableOpacity
              style={styles.removeImageBtn}
              onPress={() => {
                setExistingImageUrl(null);
                setImageUri(null);
              }}
            >
              <Ionicons name="close-circle" size={24} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.changeImageBtn}
              onPress={handlePickImage}
              disabled={uploadingImage}
            >
              <Ionicons name="camera-outline" size={20} color="#fff" />
              <Text style={styles.changeImageText}>Change Image</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.imagePickerBtn}
            onPress={handlePickImage}
            disabled={uploadingImage}
          >
            <Ionicons name="image-outline" size={24} color="#fff" />
            <Text style={styles.imagePickerText}>Pick Image</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.label}>Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Facility name" placeholderTextColor="rgba(255,255,255,0.5)" />

        <Text style={styles.label}>Sport type</Text>
        <TextInput style={styles.input} value={sportType} onChangeText={setSportType} placeholder="soccer, basketball..." placeholderTextColor="rgba(255,255,255,0.5)" />

        <Text style={styles.label}>Address (optional)</Text>
        <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="123 Main St" placeholderTextColor="rgba(255,255,255,0.5)" />

        <Text style={styles.label}>Location</Text>
        <TouchableOpacity
          style={styles.mapPickerButton}
          onPress={async () => {
            // Save form state before navigating
            await saveFormState();
            // Pass facilityId to preserve editing context
            router.push({
              pathname: '/admin/pick-location',
              params: {
                initialLat: latitude || undefined,
                initialLng: longitude || undefined,
                ...(params.facilityId && { facilityId: params.facilityId }),
              },
            });
          }}
        >
          <Ionicons name="map" size={20} color="#fff" />
          <Text style={styles.mapPickerText}>Pick Location on Map</Text>
        </TouchableOpacity>

        <View style={styles.coordinatesRow}>
          <View style={styles.coordinateInput}>
            <Text style={styles.coordinateLabel}>Latitude</Text>
            <TextInput
              style={styles.input}
              value={latitude}
              onChangeText={setLatitude}
              placeholder="40.7128"
              keyboardType="numeric"
              placeholderTextColor="rgba(255,255,255,0.5)"
            />
          </View>
          <View style={styles.coordinateInput}>
            <Text style={styles.coordinateLabel}>Longitude</Text>
            <TextInput
              style={styles.input}
              value={longitude}
              onChangeText={setLongitude}
              placeholder="-74.0060"
              keyboardType="numeric"
              placeholderTextColor="rgba(255,255,255,0.5)"
            />
          </View>
        </View>
        <Text style={styles.coordinateHint}>
          Tap "Pick Location on Map" above or enter coordinates manually
        </Text>

        {/* Amenities Section */}
        <Text style={styles.label}>Amenities (optional)</Text>
        <View style={styles.amenitiesContainer}>
          {availableAmenities.map((amenity) => {
            const isSelected = selectedAmenities.includes(amenity);
            return (
              <TouchableOpacity
                key={amenity}
                style={[
                  styles.amenityChip,
                  isSelected && styles.amenityChipSelected,
                ]}
                onPress={() => {
                  if (isSelected) {
                    setSelectedAmenities(selectedAmenities.filter((a) => a !== amenity));
                  } else {
                    setSelectedAmenities([...selectedAmenities, amenity]);
                  }
                }}
              >
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={isSelected ? '#34C759' : 'rgba(255,255,255,0.6)'}
                />
                <Text
                  style={[
                    styles.amenityChipText,
                    isSelected && styles.amenityChipTextSelected,
                  ]}
                >
                  {amenity}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Operating Hours Section */}
        <Text style={styles.label}>Operating Hours (optional)</Text>
        <View style={styles.operatingHoursContainer}>
          {daysOfWeek.map((day) => (
            <View key={day} style={styles.hoursRow}>
              <Text style={styles.hoursDayLabel}>{dayLabels[day]}</Text>
              <TextInput
                style={styles.hoursInput}
                value={operatingHours[day] || ''}
                onChangeText={(text) => {
                  setOperatingHours({
                    ...operatingHours,
                    [day]: text.trim() || undefined,
                  });
                }}
                placeholder="9:00 AM - 5:00 PM"
                placeholderTextColor="rgba(255,255,255,0.5)"
              />
              {operatingHours[day] && (
                <TouchableOpacity
                  onPress={() => {
                    const newHours = { ...operatingHours };
                    delete newHours[day];
                    setOperatingHours(newHours);
                  }}
                  style={styles.clearHoursBtn}
                >
                  <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.6)" />
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving || uploadingImage}>
          {saving || uploadingImage ? (
            <ActivityIndicator color="#0b1220" />
          ) : (
            <Text style={styles.saveText}>{isEditing ? 'Update Facility' : 'Save Facility'}</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b1220' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b1220' },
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
  backBtn: { padding: 8, width: 40 },
  topTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  form: { padding: 16 },
  label: { color: 'rgba(255,255,255,0.8)', marginTop: 14, marginBottom: 8, fontWeight: '700' },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#fff',
  },
  saveBtn: {
    marginTop: 24,
    backgroundColor: '#34C759',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveText: { color: '#0b1220', fontWeight: '900', fontSize: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  notAllowed: { color: 'rgba(255,255,255,0.75)', fontSize: 16, textAlign: 'center' },
  imagePickerBtn: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  imagePickerText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  imageContainer: {
    position: 'relative',
    marginBottom: 8,
  },
  imagePreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  removeImageBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    padding: 4,
  },
  mapPickerButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  mapPickerText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  coordinatesRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  coordinateInput: {
    flex: 1,
  },
  coordinateLabel: {
    color: 'rgba(255,255,255,0.8)',
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '600',
  },
  coordinateHint: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    marginTop: 4,
    fontStyle: 'italic',
  },
  changeImageBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  changeImageText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  amenitiesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  amenityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  amenityChipSelected: {
    backgroundColor: 'rgba(52, 199, 89, 0.15)',
    borderColor: '#34C759',
  },
  amenityChipText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  amenityChipTextSelected: {
    color: '#34C759',
  },
  operatingHoursContainer: {
    marginBottom: 8,
  },
  hoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 12,
  },
  hoursDayLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
    width: 80,
  },
  hoursInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
  },
  clearHoursBtn: {
    padding: 4,
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
});

