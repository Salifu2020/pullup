import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useModeSwitchOptional, exitToPlayerModeFallback } from './ModeSwitchFeedback';
import { AdminColors } from '../styles/adminTheme';

/**
 * Persistent strip for all `/admin/*` routes so staff mode is obvious vs main tabs.
 */
export function AdminModeBanner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const modeSwitch = useModeSwitchOptional();

  const exitToPlayerApp = () => {
    if (modeSwitch) modeSwitch.exitToPlayerMode();
    else exitToPlayerModeFallback(router);
  };

  return (
    <View
      style={[styles.wrap, { paddingTop: Math.max(insets.top, 8) }]}
      accessibilityRole="none"
    >
      <View style={styles.row}>
        <View style={styles.left}>
          <Ionicons name="shield-checkmark" size={17} color={AdminColors.accentStrong} />
          <Text style={styles.title}>Staff tools</Text>
        </View>
        <TouchableOpacity
          style={styles.exitBtn}
          onPress={exitToPlayerApp}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Exit staff tools and return to player mode"
          accessibilityRole="button"
        >
          <Text style={styles.exitLabel}>Player mode</Text>
          <Ionicons name="exit-outline" size={18} color={AdminColors.textSecondary} />
        </TouchableOpacity>
      </View>
      <Text style={styles.sub}>
        You’re scheduling matches and courts here. Tap Player mode for Discover and joins.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: AdminColors.bgDeep,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AdminColors.borderStrong,
    paddingBottom: 8,
    paddingHorizontal: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  title: {
    color: AdminColors.accentStrong,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  exitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: AdminColors.surfaceRaised,
    borderWidth: 1,
    borderColor: AdminColors.border,
  },
  exitLabel: {
    color: AdminColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  sub: {
    marginTop: 4,
    color: AdminColors.textFaint,
    fontSize: 11,
    lineHeight: 15,
    paddingRight: 4,
  },
});
