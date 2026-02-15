import React, { useRef, useCallback } from 'react';
import {
  Animated,
  TouchableOpacity,
  TouchableOpacityProps,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { mediumHaptic } from '../utils/haptics';

interface AnimatedPressableProps extends TouchableOpacityProps {
  /** Scale value when pressed (0-1). Default 0.97 */
  scaleValue?: number;
  /** Whether to trigger haptic on press. Default false */
  haptic?: boolean;
  /** Container style for the Animated.View wrapper */
  containerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Reusable pressable card with spring scale animation.
 * Wraps any card/touchable to add a subtle press-in / press-out scale effect.
 */
export function AnimatedPressable({
  scaleValue = 0.97,
  haptic = false,
  containerStyle,
  children,
  onPressIn,
  onPressOut,
  activeOpacity = 0.9,
  style,
  ...rest
}: AnimatedPressableProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(
    (e: any) => {
      Animated.spring(scaleAnim, {
        toValue: scaleValue,
        useNativeDriver: true,
        tension: 300,
        friction: 10,
      }).start();
      if (haptic) mediumHaptic();
      onPressIn?.(e);
    },
    [scaleValue, haptic, onPressIn]
  );

  const handlePressOut = useCallback(
    (e: any) => {
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 300,
        friction: 10,
      }).start();
      onPressOut?.(e);
    },
    [onPressOut]
  );

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, containerStyle]}>
      <TouchableOpacity
        activeOpacity={activeOpacity}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}
        {...rest}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}
