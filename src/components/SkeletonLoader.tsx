import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';

interface SkeletonLoaderProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}

export function SkeletonLoader({
  width = '100%',
  height = 20,
  borderRadius = 8,
  style,
}: SkeletonLoaderProps) {
  const animatedValue = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [animatedValue]);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function FacilityCardSkeleton() {
  return (
    <View style={styles.cardContainer}>
      <SkeletonLoader width="100%" height={120} borderRadius={12} />
      <View style={styles.cardContent}>
        <SkeletonLoader width="70%" height={20} style={styles.titleSkeleton} />
        <SkeletonLoader width="40%" height={16} style={styles.subtitleSkeleton} />
        <SkeletonLoader width="30%" height={14} style={styles.distanceSkeleton} />
      </View>
    </View>
  );
}

export function RunCardSkeleton() {
  return (
    <View style={styles.runCardContainer}>
      <View style={styles.runCardHeader}>
        <SkeletonLoader width={60} height={18} />
        <SkeletonLoader width={80} height={16} />
      </View>
      <SkeletonLoader width="50%" height={16} style={styles.runTimeSkeleton} />
      <SkeletonLoader width="40%" height={14} style={styles.runPlayersSkeleton} />
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  cardContainer: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  cardContent: {
    padding: 12,
  },
  titleSkeleton: {
    marginBottom: 8,
  },
  subtitleSkeleton: {
    marginBottom: 6,
  },
  distanceSkeleton: {
    marginTop: 4,
  },
  runCardContainer: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  runCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  runTimeSkeleton: {
    marginTop: 6,
  },
  runPlayersSkeleton: {
    marginTop: 6,
  },
});
