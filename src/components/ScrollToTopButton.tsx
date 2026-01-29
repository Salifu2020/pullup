import React from 'react';
import { StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type Theme = 'dark' | 'light';
type Direction = 'top' | 'bottom';

export function ScrollToTopButton({
  visible,
  onPress,
  theme = 'dark',
  direction = 'top',
  style,
}: {
  visible: boolean;
  onPress: () => void;
  theme?: Theme;
  direction?: Direction;
  style?: ViewStyle;
}) {
  if (!visible) return null;

  const bg =
    theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(11,18,32,0.65)';
  const iconColor = '#fff';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      style={[styles.container, { backgroundColor: bg }, style]}
    >
      <Ionicons
        name={direction === 'top' ? 'arrow-up' : 'arrow-down'}
        size={18}
        color={iconColor}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

