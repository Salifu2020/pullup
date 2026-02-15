import React, { useRef, useEffect, useCallback } from 'react';
import { Animated, ViewStyle, StyleProp } from 'react-native';

interface AnimatedListItemProps {
  /** The index of the item in the list (used for stagger delay) */
  index: number;
  /** Max number of items to animate (items beyond this render instantly). Default 15 */
  maxAnimatedItems?: number;
  /** Stagger delay between each item in ms. Default 50 */
  staggerDelay?: number;
  /** Whether the list has finished loading (triggers entrance). Default true */
  isReady?: boolean;
  /** Slide direction. Default 'up' */
  direction?: 'up' | 'left' | 'right';
  /** Container style */
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Wraps a single list item to animate it in with a fade + slide entrance.
 * Use this inside FlatList's renderItem to get a staggered appearance effect.
 *
 * Usage:
 * ```tsx
 * const renderItem = ({ item, index }) => (
 *   <AnimatedListItem index={index}>
 *     <MyCard item={item} />
 *   </AnimatedListItem>
 * );
 * ```
 */
export function AnimatedListItem({
  index,
  maxAnimatedItems = 15,
  staggerDelay = 50,
  isReady = true,
  direction = 'up',
  style,
  children,
}: AnimatedListItemProps) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateAnim = useRef(new Animated.Value(direction === 'up' ? 20 : direction === 'left' ? 30 : -30)).current;
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (!isReady || hasAnimated.current) return;
    if (index >= maxAnimatedItems) {
      // Skip animation for items beyond the max
      fadeAnim.setValue(1);
      translateAnim.setValue(0);
      hasAnimated.current = true;
      return;
    }

    const delay = index * staggerDelay;
    const animations = Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        delay,
        useNativeDriver: true,
      }),
      Animated.spring(translateAnim, {
        toValue: 0,
        tension: 80,
        friction: 12,
        delay,
        useNativeDriver: true,
      }),
    ]);

    animations.start();
    hasAnimated.current = true;
  }, [isReady]);

  const translateProp =
    direction === 'up'
      ? { translateY: translateAnim }
      : { translateX: translateAnim };

  return (
    <Animated.View
      style={[
        {
          opacity: fadeAnim,
          transform: [translateProp],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

interface FadeInViewProps {
  /** Delay before animation starts in ms. Default 0 */
  delay?: number;
  /** Duration of fade in ms. Default 400 */
  duration?: number;
  /** Container style */
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Simple fade-in wrapper. Good for sections that load asynchronously.
 */
export function FadeInView({ delay = 0, duration = 400, style, children }: FadeInViewProps) {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration,
      delay,
      useNativeDriver: true,
    }).start();
  }, []);

  return (
    <Animated.View style={[{ opacity: fadeAnim }, style]}>
      {children}
    </Animated.View>
  );
}
