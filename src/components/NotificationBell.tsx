import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNotificationCenter } from '../contexts/NotificationCenterContext';
import { T, Colors } from '../styles/typography';

interface NotificationBellProps {
  /** Override the unread count (defaults to value from NotificationCenterContext) */
  count?: number;
  /** Override the press handler (defaults to openSheet from NotificationCenterContext) */
  onPress?: () => void;
  size?: number;
}

export function NotificationBell({ count, onPress, size = 20 }: NotificationBellProps) {
  const { unreadCount, openSheet } = useNotificationCenter();
  const displayCount = count ?? unreadCount;
  const handlePress = onPress ?? openSheet;

  return (
    <TouchableOpacity
      onPress={handlePress}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={
        displayCount > 0 ? `Notifications, ${displayCount} unread` : 'Notifications'
      }
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Ionicons name="notifications-outline" size={size} color="#fff" />
      {displayCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{displayCount > 9 ? '9+' : displayCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: Colors.error,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: Colors.bg,
  },
  badgeText: {
    ...T.micro,
    lineHeight: 12,
  },
});
