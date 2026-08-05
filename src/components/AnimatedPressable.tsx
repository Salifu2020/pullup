import React, { useCallback } from 'react';
import {
  TouchableOpacity,
  TouchableOpacityProps,
  ViewStyle,
  StyleProp,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { mediumHaptic } from '../utils/haptics';

interface AnimatedPressableProps extends TouchableOpacityProps {
  /** Scale value when pressed (0-1). Default 0.96 to match Button */
  scaleValue?: number;
  /** Whether to trigger haptic on press. Default false */
  haptic?: boolean;
  /** Container style for the Animated.View wrapper */
  containerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const PRESS_SPRING = { damping: 15, stiffness: 300 };

/**
 * Reusable pressable with spring scale feedback (aligned with Button).
 */
export function AnimatedPressable({
  scaleValue = 0.96,
  haptic = false,
  containerStyle,
  children,
  onPressIn,
  onPressOut,
  activeOpacity = 1,
  style,
  disabled,
  ...rest
}: AnimatedPressableProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(
    (e: any) => {
      if (!disabled) {
        scale.value = withSpring(scaleValue, PRESS_SPRING);
        if (haptic) mediumHaptic();
      }
      onPressIn?.(e);
    },
    [disabled, scaleValue, haptic, onPressIn, scale]
  );

  const handlePressOut = useCallback(
    (e: any) => {
      if (!disabled) {
        scale.value = withSpring(1, PRESS_SPRING);
      }
      onPressOut?.(e);
    },
    [disabled, onPressOut, scale]
  );

  return (
    <Animated.View style={[animatedStyle, containerStyle]}>
      <TouchableOpacity
        activeOpacity={activeOpacity}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}
        disabled={disabled}
        {...rest}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}
