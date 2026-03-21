import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Spacing } from '../styles/typography';

export interface DarkCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  /** Elevated: slightly darker, more prominent */
  elevated?: boolean;
  /** Padding inside the card */
  padding?: number;
  /** No border radius override */
  noBorderRadius?: boolean;
}

/**
 * Dark card variant — uses darker background for visual hierarchy.
 * Use for emphasis, grouped content, or contrast with default glass cards.
 */
export function DarkCard({
  children,
  style,
  elevated = false,
  padding = Spacing.card,
  noBorderRadius = false,
}: DarkCardProps) {
  return (
    <View
      style={[
        styles.base,
        elevated && styles.elevated,
        !noBorderRadius && styles.rounded,
        { padding },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: Colors.bgCardDark,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  elevated: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.18)',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  rounded: {
    borderRadius: Spacing.cardRadius,
  },
});
