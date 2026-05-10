import React, { useEffect } from 'react';
import { StyleSheet, Dimensions, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
  Easing,
} from 'react-native-reanimated';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface ParticleConfig {
  initialX: number;
  initialY: number;
  size: number;
  duration: number;
  delay: number;
  color: string;
}

const PARTICLE_CONFIGS: ParticleConfig[] = [
  { initialX: SCREEN_W * 0.12, initialY: SCREEN_H * 0.10, size: 6,  duration: 4000, delay: 0,    color: 'rgba(27,122,66,0.18)' },
  { initialX: SCREEN_W * 0.85, initialY: SCREEN_H * 0.15, size: 4,  duration: 3500, delay: 600,  color: 'rgba(52,199,89,0.15)' },
  { initialX: SCREEN_W * 0.25, initialY: SCREEN_H * 0.32, size: 8,  duration: 5000, delay: 200,  color: 'rgba(27,122,66,0.12)' },
  { initialX: SCREEN_W * 0.72, initialY: SCREEN_H * 0.38, size: 5,  duration: 3800, delay: 800,  color: 'rgba(52,199,89,0.14)' },
  { initialX: SCREEN_W * 0.50, initialY: SCREEN_H * 0.55, size: 10, duration: 4500, delay: 400,  color: 'rgba(27,122,66,0.10)' },
  { initialX: SCREEN_W * 0.08, initialY: SCREEN_H * 0.65, size: 5,  duration: 3200, delay: 1000, color: 'rgba(52,199,89,0.12)' },
  { initialX: SCREEN_W * 0.90, initialY: SCREEN_H * 0.72, size: 7,  duration: 4200, delay: 300,  color: 'rgba(27,122,66,0.14)' },
  { initialX: SCREEN_W * 0.38, initialY: SCREEN_H * 0.85, size: 4,  duration: 3600, delay: 700,  color: 'rgba(52,199,89,0.16)' },
];

function Particle({ config }: { config: ParticleConfig }) {
  const op = useSharedValue(0);
  const sc = useSharedValue(0.3);
  const driftX = useSharedValue(0);
  const driftY = useSharedValue(0);

  useEffect(() => {
    // Opacity pulse
    op.value = withDelay(
      config.delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: config.duration * 0.4, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: config.duration * 0.6, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );

    // Scale pulse
    sc.value = withDelay(
      config.delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: config.duration * 0.4, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.3, { duration: config.duration * 0.6, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );

    // Organic drift
    driftX.value = withRepeat(
      withSequence(
        withTiming(15, { duration: config.duration * 1.5, easing: Easing.inOut(Easing.ease) }),
        withTiming(-10, { duration: config.duration * 1.5, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: config.duration, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );

    driftY.value = withRepeat(
      withSequence(
        withTiming(-20, { duration: config.duration * 1.8, easing: Easing.inOut(Easing.ease) }),
        withTiming(5, { duration: config.duration * 1.8, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: config.duration, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [
      { translateX: driftX.value },
      { translateY: driftY.value },
      { scale: sc.value },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.particle,
        {
          left: config.initialX - config.size / 2,
          top: config.initialY - config.size / 2,
          width: config.size,
          height: config.size,
          borderRadius: config.size / 2,
          backgroundColor: config.color,
        },
        animatedStyle,
      ]}
    />
  );
}

export default function BackgroundParticles() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0a1a10' }]} pointerEvents="none">

      {PARTICLE_CONFIGS.map((cfg, i) => (
        <Particle key={i} config={cfg} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    shadowColor: '#34C759',
  },
});
