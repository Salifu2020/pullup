import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../styles/typography';
import { mediumHaptic } from '../utils/haptics';

const PEEK_HEIGHT = 112;
const DELTA = 0.012;

/** Soft desaturated style so the peek reads as place context, not a map app. */
const MUTED_MAP_STYLE =
  Platform.OS === 'android'
    ? [
        { elementType: 'geometry', stylers: [{ color: '#1a2a1e' }] },
        { elementType: 'labels.text.fill', stylers: [{ color: '#8aa896' }] },
        { elementType: 'labels.text.stroke', stylers: [{ color: '#1a2a1e' }] },
        { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#243528' }] },
        { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f1c14' }] },
        { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1e3324' }] },
        { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
      ]
    : undefined;

export function FacilityMapPeek({
  latitude,
  longitude,
  label,
  onPress,
}: {
  latitude: number;
  longitude: number;
  label?: string;
  onPress: () => void;
}) {
  const region = useMemo(
    () => ({
      latitude,
      longitude,
      latitudeDelta: DELTA,
      longitudeDelta: DELTA,
    }),
    [latitude, longitude]
  );

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  return (
    <TouchableOpacity
      style={styles.wrap}
      activeOpacity={0.92}
      onPress={() => {
        mediumHaptic();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel="Open directions on map"
    >
      <MapView
        provider={Platform.OS === 'ios' ? PROVIDER_DEFAULT : undefined}
        style={styles.map}
        initialRegion={region}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsCompass={false}
        showsScale={false}
        showsTraffic={false}
        showsIndoors={false}
        showsPointsOfInterest={false}
        showsUserLocation={false}
        showsMyLocationButton={false}
        liteMode={Platform.OS === 'android'}
        pointerEvents="none"
        customMapStyle={MUTED_MAP_STYLE}
      >
        <Marker
          coordinate={{ latitude, longitude }}
          title={label}
          pinColor={Colors.accent}
          tracksViewChanges={false}
        />
      </MapView>
      <View style={styles.scrim} pointerEvents="none" />
      <View style={styles.caption} pointerEvents="none">
        <Ionicons name="map-outline" size={12} color="rgba(255,255,255,0.85)" />
        <Text style={styles.captionText}>Map · tap for directions</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: PEEK_HEIGHT,
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10,26,16,0.18)',
  },
  caption: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  captionText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    fontWeight: '600',
  },
});
