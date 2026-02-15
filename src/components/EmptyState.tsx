import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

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
        <TouchableOpacity style={styles.primaryButton} onPress={action.onPress} activeOpacity={0.85}>
          {action.icon && <Ionicons name={action.icon as any} size={18} color="#fff" />}
          <Text style={styles.primaryButtonText}>{action.label}</Text>
        </TouchableOpacity>
      )}
      {secondaryAction && (
        <TouchableOpacity style={styles.secondaryButton} onPress={secondaryAction.onPress} activeOpacity={0.85}>
          {secondaryAction.icon && (
            <Ionicons name={secondaryAction.icon as any} size={16} color="#34C759" />
          )}
          <Text style={styles.secondaryButtonText}>{secondaryAction.label}</Text>
        </TouchableOpacity>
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
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  titleDark: {
    color: 'rgba(255,255,255,0.8)',
  },
  titleLight: {
    color: '#1a1a1a',
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 4,
  },
  subtitleDark: {
    color: 'rgba(255,255,255,0.4)',
  },
  subtitleLight: {
    color: '#888',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
    backgroundColor: '#34C759',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: '#34C759',
    fontSize: 14,
    fontWeight: '600',
  },
});
