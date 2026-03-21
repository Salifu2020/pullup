import React from 'react';
import {
  Pressable,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  ActivityIndicator,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, FontWeight, T } from '../styles/typography';
import { mediumHaptic } from '../utils/haptics';

// ── Spacing (used by Button) ─────────────────────────────────────────────

export const ButtonSpacing = {
  /** Padding for small buttons (chips, inline actions) */
  small: { paddingHorizontal: 14, paddingVertical: 8 },
  /** Padding for medium buttons (default) */
  medium: { paddingHorizontal: 20, paddingVertical: 12 },
  /** Padding for large buttons (primary CTAs) */
  large: { paddingHorizontal: 24, paddingVertical: 14 },
} as const;

// ── Variants ──────────────────────────────────────────────────────────────

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';

export type ButtonSize = 'small' | 'medium' | 'large';

export interface ButtonProps {
  /** Button label */
  label: string;
  /** Press handler */
  onPress: () => void;
  /** Visual variant */
  variant?: ButtonVariant;
  /** Size preset */
  size?: ButtonSize;
  /** Ionicons name for left icon */
  iconLeft?: keyof typeof Ionicons.glyphMap;
  /** Ionicons name for right icon */
  iconRight?: keyof typeof Ionicons.glyphMap;
  /** Show loading spinner, disable press */
  loading?: boolean;
  /** Disable button */
  disabled?: boolean;
  /** Stretch to full width of parent */
  fullWidth?: boolean;
  /** Skip haptic feedback on press */
  noHaptic?: boolean;
  /** Accessibility label (defaults to label) */
  accessibilityLabel?: string;
  /** Additional container style */
  style?: ViewStyle;
  /** Additional text style */
  textStyle?: TextStyle;
}

// ── Base sizes ─────────────────────────────────────────────────────────────

const sizeConfig = {
  small: {
    padding: ButtonSpacing.small,
    fontSize: FontSize.bodySmall,
    iconSize: 16,
  },
  medium: {
    padding: ButtonSpacing.medium,
    fontSize: FontSize.body,
    iconSize: 18,
  },
  large: {
    padding: ButtonSpacing.large,
    fontSize: FontSize.cardTitle,
    iconSize: 20,
  },
} as const;

// ── Component ─────────────────────────────────────────────────────────────

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'medium',
  iconLeft,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  noHaptic = false,
  accessibilityLabel,
  style,
  textStyle,
}: ButtonProps) {
  const config = sizeConfig[size];
  const isDisabled = disabled || loading;

  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (isDisabled) return;
    scale.value = withSpring(0.96, { damping: 15, stiffness: 300 });
  };

  const handlePressOut = () => {
    if (isDisabled) return;
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  const handlePress = () => {
    if (isDisabled) return;
    if (!noHaptic) mediumHaptic();
    onPress();
  };

  const variantStyles = getVariantStyles(variant, isDisabled);
  const containerStyle: (ViewStyle | false | undefined)[] = [
    styles.base,
    config.padding,
    fullWidth && styles.fullWidth,
    variantStyles.container,
    isDisabled && styles.disabled,
  ];

  const textColor = variantStyles.textColor;

  return (
    <Animated.View style={[{ width: fullWidth ? '100%' : undefined }, style, animatedStyle]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        style={({ pressed }) => [
          ...containerStyle,
          pressed && !isDisabled && styles.pressed,
        ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled }}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={textColor}
          style={iconLeft || iconRight ? { marginRight: 8 } : undefined}
        />
      ) : iconLeft ? (
        <Ionicons
          name={iconLeft}
          size={config.iconSize}
          color={textColor}
          style={styles.iconLeft}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          { fontSize: config.fontSize, color: textColor },
          textStyle,
        ]}
      >
        {label}
      </Text>
      {!loading && iconRight ? (
        <Ionicons
          name={iconRight}
          size={config.iconSize}
          color={textColor}
          style={styles.iconRight}
        />
      ) : null}
      </Pressable>
    </Animated.View>
  );
}

// ── Variant style getters ─────────────────────────────────────────────────

function getVariantStyles(
  variant: ButtonVariant,
  disabled: boolean
): { container: ViewStyle; textColor: string } {
  const disabledColor = Colors.textDisabled;

  switch (variant) {
    case 'primary':
      return {
        container: styles.primaryContainer,
        textColor: disabled ? Colors.textMuted : Colors.textPrimary,
      };
    case 'secondary':
      return {
        container: styles.secondaryContainer,
        textColor: disabled ? Colors.textMuted : Colors.accent,
      };
    case 'ghost':
      return {
        container: styles.ghostContainer,
        textColor: disabled ? Colors.textMuted : Colors.accent,
      };
    case 'danger':
      return {
        container: styles.dangerContainer,
        textColor: disabled ? Colors.textMuted : Colors.textPrimary,
      };
    case 'outline':
      return {
        container: styles.outlineContainer,
        textColor: disabled ? Colors.textMuted : Colors.textSecondary,
      };
  }
}

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    minHeight: 44,
  },
  fullWidth: {
    width: '100%',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
  label: {
    fontWeight: FontWeight.bold,
  },

  // Primary: filled accent
  primaryContainer: {
    backgroundColor: Colors.accent,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 8,
  },

  // Secondary: accent border, light fill
  secondaryContainer: {
    backgroundColor: Colors.accentSubtle,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },

  // Ghost: text only, no background
  ghostContainer: {
    backgroundColor: 'transparent',
  },

  // Danger: destructive actions
  dangerContainer: {
    backgroundColor: Colors.error,
  },

  // Outline: neutral border
  outlineContainer: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.border,
  },

  iconLeft: {
    marginRight: 4,
  },
  iconRight: {
    marginLeft: 4,
  },
});

// ── Style presets (for custom layouts) ──────────────────────────────────────

/**
 * Use these when you need button-like styles for a custom TouchableOpacity/Pressable.
 * Example: style={[ButtonStyles.primary, { marginTop: 16 }]}
 */
export const ButtonStyles = {
  primary: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.medium,
    styles.primaryContainer,
  ]),
  primarySmall: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.small,
    styles.primaryContainer,
  ]),
  primaryLarge: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.large,
    styles.primaryContainer,
  ]),
  secondary: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.medium,
    styles.secondaryContainer,
  ]),
  ghost: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.medium,
    styles.ghostContainer,
  ]),
  danger: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.medium,
    styles.dangerContainer,
  ]),
  outline: StyleSheet.flatten([
    styles.base,
    ButtonSpacing.medium,
    styles.outlineContainer,
  ]),
} as const;
