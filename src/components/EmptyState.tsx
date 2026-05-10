import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Button } from './Button';
import { Colors, FontSize, FontWeight } from '../styles/typography';

interface EmptyStateAction {
  label: string;
  icon?: string;
  onPress: () => void;
}

interface EmptyStateProps {
  icon: string;
  iconColor?: string;
  title: string;
  subtitle: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  /** Use 'dark' for dark-themed screens (default), 'light' for white-background screens */
  theme?: 'dark' | 'light';
  /**
   * `impact` — slightly stronger hero ring (gamified empty states only; not global chrome).
   */
  variant?: 'default' | 'impact';
}

export function EmptyState({
  icon,
  iconColor,
  title,
  subtitle,
  action,
  secondaryAction,
  theme = 'dark',
  variant = 'default',
}: EmptyStateProps) {
  const isDark = theme === 'dark';
  const isImpact = variant === 'impact';
  const resolvedIconColor =
    iconColor ||
    (isDark ? (isImpact ? Colors.accentLink : 'rgba(52,199,89,0.9)') : 'rgba(52,199,89,1)');

  const floatY = useSharedValue(0);
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(1);

  useEffect(() => {
    floatY.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 2500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    pulseOpacity.value = withRepeat(
      withSequence(
        withTiming(0.6, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.illustrationContainer, animatedContainerStyle]}>
        {/* Outer glowing ring */}
        <Animated.View
          style={[
            styles.ringOuter,
            isDark ? (isImpact ? styles.ringOuterImpact : styles.ringOuterDark) : styles.ringOuterLight,
            ringStyle,
          ]}
        />
        {/* Middle ring */}
        <Animated.View
          style={[
            styles.ringMiddle,
            isDark ? (isImpact ? styles.ringMiddleImpact : styles.ringMiddleDark) : styles.ringMiddleLight,
            ringStyle,
          ]}
        />
        {/* Inner solid circle */}
        <View style={[styles.iconCircle, isDark ? styles.iconCircleDark : styles.iconCircleLight]}>
          <Ionicons name={icon as any} size={52} color={resolvedIconColor} />
        </View>
      </Animated.View>

      <Text
        style={[
          styles.title,
          isDark ? styles.titleDark : styles.titleLight,
          isImpact && isDark && styles.titleImpact,
        ]}
      >
        {title}
      </Text>
      <Text style={[styles.subtitle, isDark ? styles.subtitleDark : styles.subtitleLight]}>{subtitle}</Text>
      {action && (
        <Button
          label={action.label}
          onPress={action.onPress}
          variant="primary"
          size="medium"
          iconLeft={action.icon as any}
          style={styles.primaryButton}
        />
      )}
      {secondaryAction && (
        <Button
          label={secondaryAction.label}
          onPress={secondaryAction.onPress}
          variant="ghost"
          size="medium"
          iconLeft={secondaryAction.icon as any}
          style={styles.secondaryButton}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingVertical: 48,
  },
  illustrationContainer: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  ringOuter: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOuterDark: {
    backgroundColor: 'rgba(52,199,89,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.15)',
  },
  ringOuterImpact: {
    backgroundColor: Colors.accentLinkSubtle,
    borderWidth: 1,
    borderColor: Colors.accentLinkBorder,
  },
  ringOuterLight: {
    backgroundColor: 'rgba(52,199,89,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.12)',
  },
  ringMiddle: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
  },
  ringMiddleDark: {
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.25)',
  },
  ringMiddleImpact: {
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.22)',
  },
  ringMiddleLight: {
    backgroundColor: 'rgba(52,199,89,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 12,
  },
  iconCircleDark: {
    backgroundColor: 'rgba(52,199,89,0.2)',
    shadowColor: '#34C759',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.4)',
  },
  titleImpact: {
    color: Colors.textPrimary,
    fontWeight: FontWeight.black,
    fontSize: FontSize.sectionHeader,
  },
  iconCircleLight: {
    backgroundColor: 'rgba(52,199,89,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    shadowColor: '#34C759',
  },
  title: {
    fontSize: FontSize.modalTitle,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
    marginBottom: 8,
  },
  titleDark: {
    color: Colors.textSecondary,
  },
  titleLight: {
    color: '#1a1a1a',
  },
  subtitle: {
    fontSize: FontSize.cardTitle,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 4,
  },
  subtitleDark: {
    color: Colors.textMuted,
  },
  subtitleLight: {
    color: Colors.textMutedLight,
  },
  primaryButton: {
    marginTop: 24,
  },
  secondaryButton: {
    marginTop: 12,
  },
});
