import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
}

export function EmptyState({
  icon,
  iconColor,
  title,
  subtitle,
  action,
  secondaryAction,
  theme = 'dark',
}: EmptyStateProps) {
  const isDark = theme === 'dark';
  const resolvedIconColor = iconColor || (isDark ? 'rgba(52,199,89,0.6)' : 'rgba(52,199,89,0.7)');

  return (
    <View style={styles.container}>
      <View style={[styles.iconCircle, isDark ? styles.iconCircleDark : styles.iconCircleLight]}>
        <Ionicons name={icon as any} size={48} color={resolvedIconColor} />
      </View>
      <Text style={[styles.title, isDark ? styles.titleDark : styles.titleLight]}>{title}</Text>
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
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  iconCircleDark: {
    backgroundColor: 'rgba(52,199,89,0.08)',
  },
  iconCircleLight: {
    backgroundColor: 'rgba(52,199,89,0.08)',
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
    marginTop: 20,
  },
  secondaryButton: {
    marginTop: 12,
  },
});
