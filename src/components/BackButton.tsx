import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { mediumHaptic } from '../utils/haptics';

interface BackButtonProps {
  onPress?: () => void;
  /** 'dark' = dark pill on any bg (default), 'light' = light pill for dark bg only */
  variant?: 'dark' | 'light';
  size?: number;
}

/**
 * Universal back button that is visible on both light and dark backgrounds.
 * Uses a solid dark translucent circle behind a white arrow.
 */
export function BackButton({ onPress, variant = 'dark', size = 24 }: BackButtonProps) {
  const router = useRouter();

  const handlePress = () => {
    mediumHaptic();
    if (onPress) {
      onPress();
    } else {
      router.back();
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      style={[styles.button, variant === 'light' ? styles.buttonLight : styles.buttonDark]}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityLabel="Go back"
      accessibilityRole="button"
    >
      <Ionicons name="arrow-back" size={size} color="#fff" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Works on ANY background — light maps, white pages, dark pages */
  buttonDark: {
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  /** Subtle version for screens that already have a dark header */
  buttonLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
});
