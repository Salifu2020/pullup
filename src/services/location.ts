import * as Location from 'expo-location';
import { Alert } from 'react-native';

export async function requestLocationPermission(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert(
      'Permission Denied',
      'Location permission is required to use PullUp. Please enable it in your device settings.',
      [{ text: 'OK' }]
    );
    return false;
  }
  return true;
}

export async function getCurrentLocation(): Promise<Location.LocationObject | null> {
  const hasPermission = await requestLocationPermission();
  if (!hasPermission) {
    return null;
  }

  try {
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return location;
  } catch (error) {
    console.error('Error getting location:', error);
    return null;
  }
}

/** Foreground location only if already granted — no permission prompt or alert. */
export async function getCurrentLocationIfPermitted(): Promise<Location.LocationObject | null> {
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  try {
    return await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
  } catch (error) {
    if (__DEV__) console.warn('getCurrentLocationIfPermitted:', error);
    return null;
  }
}
