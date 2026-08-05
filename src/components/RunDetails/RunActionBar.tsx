import React, { useEffect, useRef } from 'react';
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
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  withDelay,
  Easing,
} from 'react-native-reanimated';
import { mediumHaptic } from '../../utils/haptics';
import { Colors } from '../../styles/typography';

export type PrimaryActionKey =
  | 'join'
  | 'join_waitlist'
  | 'leave_waitlist'
  | 'check_in'
  | 'leave'
  | 'in_game'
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
  canLeave: boolean;
  joining: boolean;
  checkingConflicts: boolean;
  waitlistLoading: boolean;
  checkingIn: boolean;
  leaving: boolean;
  runId: string;
  onPress: () => void;
  onLeave: () => void;
}

const PRESS_SPRING = { damping: 15, stiffness: 300 };
const SUCCESS_KEYS: PrimaryActionKey[] = ['check_in', 'checked_in', 'in_game', 'leave_waitlist'];

export function RunActionBar({
  primaryAction,
  isJoined,
  canLeave,
  joining,
  checkingConflicts,
  waitlistLoading,
  checkingIn,
  leaving,
  runId,
  onPress,
  onLeave,
}: RunActionBarProps) {
  const router = useRouter();
  const scale = useSharedValue(1);
  const successFlash = useSharedValue(0);
  const wasBusy = useRef(false);

  const busy =
    joining || checkingConflicts || waitlistLoading || checkingIn || leaving;

  useEffect(() => {
    if (wasBusy.current && !busy && SUCCESS_KEYS.includes(primaryAction.key)) {
      successFlash.value = 0;
      successFlash.value = withSequence(
        withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) }),
        withDelay(700, withTiming(0, { duration: 220, easing: Easing.inOut(Easing.cubic) }))
      );
    }
    wasBusy.current = busy;
  }, [busy, primaryAction.key, successFlash]);

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const successOverlayStyle = useAnimatedStyle(() => ({
    opacity: successFlash.value,
  }));

  const isStatusPrimary =
    primaryAction.key === 'in_game' || primaryAction.key === 'checked_in';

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

    const iconMap: Partial<Record<PrimaryActionKey, keyof typeof Ionicons.glyphMap>> = {
      join_waitlist: 'time-outline',
      leave_waitlist: 'time-outline',
      check_in: 'location',
      in_game: 'checkmark-circle',
      checked_in: 'checkmark-circle',
    };

    const icon = iconMap[key];
    return (
      <>
        {icon && <Ionicons name={icon} size={18} color="#fff" />}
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

      {canLeave && (
        <TouchableOpacity
          style={styles.leaveBtn}
          onPress={() => {
            mediumHaptic();
            onLeave();
          }}
          disabled={leaving}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Leave game"
        >
          {leaving ? (
            <ActivityIndicator color="#FF8A80" size="small" />
          ) : (
            <>
              <Ionicons name="exit-outline" size={18} color="#FF8A80" />
              <Text style={styles.leaveBtnText}>Leave</Text>
            </>
          )}
        </TouchableOpacity>
      )}

      <Animated.View style={[styles.primaryWrap, pressStyle]}>
        <TouchableOpacity
          style={[
            styles.primaryBtn,
            isStatusPrimary && styles.primaryBtnStatus,
            primaryAction.disabled && !isStatusPrimary && styles.primaryBtnDisabled,
          ]}
          onPressIn={() => {
            if (!primaryAction.disabled) {
              scale.value = withSpring(0.96, PRESS_SPRING);
            }
          }}
          onPressOut={() => {
            scale.value = withSpring(1, PRESS_SPRING);
          }}
          onPress={() => {
            if (primaryAction.disabled) return;
            mediumHaptic();
            onPress();
          }}
          activeOpacity={1}
          disabled={primaryAction.disabled}
          accessibilityRole="button"
          accessibilityLabel={primaryAction.label}
        >
          {renderActionContent()}
          <Animated.View
            pointerEvents="none"
            style={[styles.successOverlay, successOverlayStyle]}
          >
            <Ionicons name="checkmark-circle" size={22} color="#fff" />
            <Text style={styles.primaryText}>Done</Text>
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 28,
    backgroundColor: 'rgba(20,31,22,0.82)',
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceCardBorder,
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
  leaveBtn: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,59,48,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,59,48,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  leaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FF8A80',
  },
  primaryWrap: {
    flex: 1,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#34C759',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  primaryBtnStatus: {
    backgroundColor: 'rgba(52,199,89,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.35)',
  },
  primaryBtnDisabled: {
    backgroundColor: 'rgba(52,199,89,0.3)',
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  successOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1B7A42',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
