import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Dimensions, View } from 'react-native';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface Particle {
  x: number;
  y: number;
  size: number;
  opacity: Animated.Value;
  scale: Animated.Value;
  duration: number;
  delay: number;
  color: string;
}

const PARTICLE_CONFIGS: Omit<Particle, 'opacity' | 'scale'>[] = [
  { x: SCREEN_W * 0.12, y: SCREEN_H * 0.10, size: 6,  duration: 4000, delay: 0,    color: 'rgba(27,122,66,0.18)' },
  { x: SCREEN_W * 0.85, y: SCREEN_H * 0.15, size: 4,  duration: 3500, delay: 600,  color: 'rgba(52,199,89,0.15)' },
  { x: SCREEN_W * 0.25, y: SCREEN_H * 0.32, size: 8,  duration: 5000, delay: 200,  color: 'rgba(27,122,66,0.12)' },
  { x: SCREEN_W * 0.72, y: SCREEN_H * 0.38, size: 5,  duration: 3800, delay: 800,  color: 'rgba(52,199,89,0.14)' },
  { x: SCREEN_W * 0.50, y: SCREEN_H * 0.55, size: 10, duration: 4500, delay: 400,  color: 'rgba(27,122,66,0.10)' },
  { x: SCREEN_W * 0.08, y: SCREEN_H * 0.65, size: 5,  duration: 3200, delay: 1000, color: 'rgba(52,199,89,0.12)' },
  { x: SCREEN_W * 0.90, y: SCREEN_H * 0.72, size: 7,  duration: 4200, delay: 300,  color: 'rgba(27,122,66,0.14)' },
  { x: SCREEN_W * 0.38, y: SCREEN_H * 0.85, size: 4,  duration: 3600, delay: 700,  color: 'rgba(52,199,89,0.16)' },
];

export default function BackgroundParticles() {
  const particles = useRef<Particle[]>(
    PARTICLE_CONFIGS.map((cfg) => ({
      ...cfg,
      opacity: new Animated.Value(0),
      scale: new Animated.Value(0.3),
    }))
  ).current;

  useEffect(() => {
    particles.forEach((p) => {
      const animate = () => {
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.timing(p.opacity, {
                toValue: 1,
                duration: p.duration * 0.4,
                useNativeDriver: true,
              }),
              Animated.timing(p.scale, {
                toValue: 1,
                duration: p.duration * 0.4,
                useNativeDriver: true,
              }),
            ]),
            Animated.parallel([
              Animated.timing(p.opacity, {
                toValue: 0,
                duration: p.duration * 0.6,
                useNativeDriver: true,
              }),
              Animated.timing(p.scale, {
                toValue: 0.3,
                duration: p.duration * 0.6,
                useNativeDriver: true,
              }),
            ]),
          ]),
        ).start();
      };

      // Stagger start with delay
      const timer = setTimeout(animate, p.delay);
      return () => clearTimeout(timer);
    });
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {particles.map((p, i) => (
        <Animated.View
          key={i}
          style={[
            styles.particle,
            {
              left: p.x - p.size / 2,
              top: p.y - p.size / 2,
              width: p.size,
              height: p.size,
              borderRadius: p.size / 2,
              backgroundColor: p.color,
              opacity: p.opacity,
              transform: [{ scale: p.scale }],
            },
          ]}
        />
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
