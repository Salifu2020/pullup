import React, { useEffect } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { Colors } from '../styles/typography';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withDelay,
  Easing,
  interpolate,
  SharedValue
} from 'react-native-reanimated';

interface MapMarkerPulseProps {
  runsCount: number;
  isSelected?: boolean;
}

export function MapMarkerPulse({ runsCount, isSelected = false }: MapMarkerPulseProps) {
  // Determine color logic
  let baseColor = '#8e8e93'; // Grey for 0 runs
  if (isSelected) {
    baseColor = Colors.accentLink;
  } else if (runsCount > 0) {
    baseColor = '#34C759'; // Green for active runs
  }

  // Animation values for the outer rings
  const ring1Progress = useSharedValue(0);
  const ring2Progress = useSharedValue(0);

  // We only want to animate if there are active runs and it's not selected (or maybe even when selected)
  // Let's animate whenever runsCount > 0
  const isPulsing = runsCount > 0;

  useEffect(() => {
    if (isPulsing) {
      ring1Progress.value = 0;
      ring2Progress.value = 0;

      // Base duration based on how "hot" it is. Capped at a minimum speed.
      // E.g., 1 run = 2.5s loop, 5+ runs = 1.2s loop.
      const duration = Math.max(1200, 2500 - (runsCount * 260));

      ring1Progress.value = withRepeat(
        withTiming(1, { duration, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );

      // Second ring follows out of phase slightly
      ring2Progress.value = withRepeat(
        withDelay(
          duration / 2,
          withTiming(1, { duration, easing: Easing.out(Easing.ease) })
        ),
        -1,
        false
      );
    } else {
      // Stop animations
      ring1Progress.value = 0;
      ring2Progress.value = 0;
    }
  }, [isPulsing, runsCount, ring1Progress, ring2Progress]);

  const useRingStyle = (progress: SharedValue<number>) => {
    return useAnimatedStyle(() => {
      // Scale from 1 to 2.5
      const scale = interpolate(progress.value, [0, 1], [1, 2.5]);
      // Fade out from 0.4 to 0
      const opacity = interpolate(progress.value, [0, 0.8, 1], [0.4, 0.1, 0]);

      return {
        transform: [{ scale }],
        opacity,
        backgroundColor: baseColor,
      };
    });
  };

  const ring1Style = useRingStyle(ring1Progress);
  const ring2Style = useRingStyle(ring2Progress);

  return (
    <View style={styles.container}>
      {isPulsing && (
        <>
          <Animated.View style={[styles.ring, ring1Style]} />
          <Animated.View style={[styles.ring, ring2Style]} />
        </>
      )}
      <View style={[styles.dot, { backgroundColor: baseColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 4,
  },
  ring: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
  },
});
