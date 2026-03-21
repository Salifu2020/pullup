import React, { useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { Colors } from '../styles/typography';

const { width: W, height: H } = Dimensions.get('window');

interface BlobProps {
  color: string;
  initialX: number;
  initialY: number;
  duration: number;
  invert?: boolean;
}

function Blob({ color, initialX, initialY, duration, invert = false }: BlobProps) {
  const tX = useSharedValue(initialX);
  const tY = useSharedValue(initialY);

  useEffect(() => {
    tX.value = withRepeat(
      withSequence(
        withTiming(initialX + (invert ? -W * 0.4 : W * 0.4), { duration, easing: Easing.inOut(Easing.ease) }),
        withTiming(initialX, { duration, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    tY.value = withRepeat(
      withSequence(
        withTiming(initialY + (invert ? H * 0.3 : -H * 0.3), { duration: duration * 1.2, easing: Easing.inOut(Easing.ease) }),
        withTiming(initialY, { duration: duration * 1.2, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tX.value }, { translateY: tY.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: W * 1.2,
          height: W * 1.2,
          borderRadius: W * 0.6,
          backgroundColor: color,
          opacity: 0.45,
        },
        animatedStyle,
      ]}
    />
  );
}

export function AmbientBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#051009' }]} />
      
      {/* Animated Blobs */}
      <Blob color="rgba(52,199,89,0.85)" initialX={-W * 0.3} initialY={-H * 0.1} duration={14000} />
      <Blob color="rgba(175,82,222,0.65)" initialX={W * 0.4} initialY={H * 0.2} duration={18000} invert />
      <Blob color="rgba(0,199,190,0.75)" initialX={-W * 0.2} initialY={H * 0.6} duration={16000} />

      {/* Extreme blur layer to turn blobs into a mesh gradient */}
      <BlurView intensity={100} tint="dark" style={StyleSheet.absoluteFill} />
      
      {/* Heavy noise/dark overlay */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5, 16, 9, 0.4)' }]} />
    </View>
  );
}

export default AmbientBackground;
