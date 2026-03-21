import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { Colors, T } from '../styles/typography';

interface FillBarProps {
  current: number;
  max: number;
  /** Show the "N/M players  ·  X left" label row above the bar */
  showLabel?: boolean;
  style?: ViewStyle;
}

function fillColor(ratio: number): string {
  if (ratio >= 0.9) return Colors.error;
  if (ratio >= 0.7) return Colors.warning;
  return Colors.accent;
}

export function FillBar({ current, max, showLabel = false, style }: FillBarProps) {
  const ratio = max > 0 ? Math.min(current / max, 1) : 0;
  const color = fillColor(ratio);
  const isFull = current >= max;
  const spotsLeft = max - current;

  const widthProgress = useSharedValue(0);

  useEffect(() => {
    widthProgress.value = withSpring(ratio * 100, {
      damping: 15,
      stiffness: 120,
      mass: 0.8,
    });
  }, [ratio]);

  const animatedBarStyle = useAnimatedStyle(() => {
    return {
      width: `${widthProgress.value}%`,
      backgroundColor: color,
    };
  });

  return (
    <View style={style}>
      {showLabel && (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{`${current}/${max} players`}</Text>
          <Text style={[styles.label, { color }]}>
            {isFull ? 'Full' : `${spotsLeft} left`}
          </Text>
        </View>
      )}
      <View style={styles.track}>
        <Animated.View style={[styles.bar, animatedBarStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  label: {
    ...T.caption,
    color: Colors.textSecondary,
  },
  track: {
    height: 3,
    backgroundColor: Colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  bar: {
    height: 3,
    borderRadius: 2,
  },
});
