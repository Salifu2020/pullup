import { Linking, Platform } from 'react-native';

export type DirectionsDestination = {
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  label?: string | null;
};

function encodeQuery(q: string) {
  return encodeURIComponent(q.trim());
}

function hasCoords(dest: DirectionsDestination): dest is DirectionsDestination & { latitude: number; longitude: number } {
  return typeof dest.latitude === 'number' && typeof dest.longitude === 'number';
}

/**
 * Build a best-effort directions URL.
 * - Prefers coordinates when available for accuracy
 * - Falls back to address/label search query
 */
export function buildDirectionsUrl(dest: DirectionsDestination): string {
  if (hasCoords(dest)) {
    const lat = dest.latitude;
    const lon = dest.longitude;
    const q = dest.label ?? dest.address ?? 'Destination';

    // Apple Maps: maps://?daddr=lat,lon&q=Label
    if (Platform.OS === 'ios') {
      return `maps://?daddr=${lat},${lon}&q=${encodeQuery(q)}`;
    }

    // Google navigation (Android) + works on many devices
    return `google.navigation:q=${lat},${lon}(${encodeQuery(q)})`;
  }

  const query = dest.address ?? dest.label ?? '';
  // If we don't have anything, still return a generic maps search
  const fallback = query.length > 0 ? query : 'near me';

  if (Platform.OS === 'ios') {
    return `maps://?q=${encodeQuery(fallback)}`;
  }

  // Android geo search
  return `geo:0,0?q=${encodeQuery(fallback)}`;
}

/**
 * Open external maps app for directions.
 * Falls back to web Google Maps if a native scheme isn't available.
 */
export async function openDirections(dest: DirectionsDestination): Promise<boolean> {
  const primaryUrl = buildDirectionsUrl(dest);

  try {
    const canOpen = await Linking.canOpenURL(primaryUrl);
    if (canOpen) {
      await Linking.openURL(primaryUrl);
      return true;
    }
  } catch {
    // Fall through to web fallback
  }

  // Web fallback (works anywhere)
  const webUrl = hasCoords(dest)
    ? `https://www.google.com/maps/dir/?api=1&destination=${dest.latitude},${dest.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeQuery(dest.address ?? dest.label ?? 'near me')}`;

  try {
    await Linking.openURL(webUrl);
    return true;
  } catch {
    return false;
  }
}

