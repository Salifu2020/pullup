import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { mediumHaptic } from '../../utils/haptics';

export type PrimaryActionKey =
  | 'join'
  | 'join_waitlist'
  | 'leave_waitlist'
  | 'check_in'
  | 'leave'
  | 'checked_in'
  | 'cancelled';

export interface PrimaryAction {
  key: PrimaryActionKey;
  label: string;
  disabled: boolean;
}

interface RunActionBarProps {
  primaryAction: PrimaryAction;
  isJoined: boolean;
  joining: boolean;
  checkingConflicts: boolean;
  waitlistLoading: boolean;
  checkingIn: boolean;
  leaving: boolean;
  runId: string;
  onPress: () => void;
}

export function RunActionBar({
  primaryAction,
  isJoined,
  joining,
  checkingConflicts,
  waitlistLoading,
  checkingIn,
  leaving,
  runId,
  onPress,
}: RunActionBarProps) {
  const router = useRouter();

  const renderActionContent = () => {
    const { key } = primaryAction;

    if (key === 'join' && (joining || checkingConflicts)) {
      return <ActivityIndicator color="#fff" />;
    }
    if ((key === 'join_waitlist' || key === 'leave_waitlist') && waitlistLoading) {
      return <ActivityIndicator color="#fff" />;
    }
    if (key === 'check_in' && checkingIn) {
      return <ActivityIndicator color="#fff" />;
    }
    if (key === 'leave' && leaving) {
      return <ActivityIndicator color="#fff" />;
    }

    const iconMap: Partial<Record<PrimaryActionKey, string>> = {
      join_waitlist: 'time-outline',
      leave_waitlist: 'time-outline',
      check_in: 'location',
      leave: 'exit-outline',
    };

    const icon = iconMap[key];
    return (
      <>
        {icon && <Ionicons name={icon as any} size={18} color="#fff" />}
        <Text style={styles.primaryText}>{primaryAction.label}</Text>
      </>
    );
  };

  return (
    <BlurView intensity={80} tint="dark" style={styles.bar}>
      {isJoined && (
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.push({ pathname: '/run-chat', params: { runId } })}
          activeOpacity={0.9}
          accessibilityLabel="Open run chat"
          accessibilityRole="button"
        >
          <Ionicons name="chatbubbles" size={18} color="#34C759" />
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={[
          styles.primaryBtn,
          primaryAction.disabled && styles.primaryBtnDisabled,
        ]}
        onPress={() => {
          mediumHaptic();
          onPress();
        }}
        activeOpacity={0.9}
        disabled={primaryAction.disabled}
        accessibilityRole="button"
        accessibilityLabel={primaryAction.label}
      >
        {renderActionContent()}
      </TouchableOpacity>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 28,
    backgroundColor: 'rgba(10,26,16,0.7)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(52,199,89,0.12)',
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#34C759',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnDisabled: {
    backgroundColor: 'rgba(52,199,89,0.3)',
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
});
