import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mediumHaptic, successHaptic } from '../utils/haptics';

type StaffTarget =
  | string
  | {
      pathname: string;
      params?: Record<string, string>;
    };

type ModeSwitchContextValue = {
  enterStaffTools: (target?: StaffTarget) => void;
  exitToPlayerMode: () => void;
};

const ModeSwitchContext = createContext<ModeSwitchContextValue | null>(null);

export function useModeSwitch(): ModeSwitchContextValue {
  const ctx = useContext(ModeSwitchContext);
  if (!ctx) {
    throw new Error('useModeSwitch must be used within ModeSwitchProvider');
  }
  return ctx;
}

/** Safe for screens that may render outside the provider during early boot. */
export function useModeSwitchOptional(): ModeSwitchContextValue | null {
  return useContext(ModeSwitchContext);
}

export function ModeSwitchProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [flash, setFlash] = useState<ModeFlash | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFlash = useCallback(
    (kind: ModeFlash) => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setFlash(kind);
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      hideTimer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(
          ({ finished }) => {
            if (finished) setFlash(null);
          }
        );
      }, 2200);
    },
    [opacity]
  );

  const enterStaffTools = useCallback(
    (target: StaffTarget = '/admin/dashboard') => {
      mediumHaptic();
      showFlash('staff');
      if (typeof target === 'string') {
        router.push(target as any);
      } else {
        router.push({ pathname: target.pathname as any, params: target.params });
      }
    },
    [router, showFlash]
  );

  const exitToPlayerMode = useCallback(() => {
    successHaptic();
    showFlash('player');
    router.replace('/(tabs)');
  }, [router, showFlash]);

  const value = useMemo(
    () => ({ enterStaffTools, exitToPlayerMode }),
    [enterStaffTools, exitToPlayerMode]
  );

  const message =
    flash === 'staff'
      ? 'Staff tools — schedule matches & courts'
      : flash === 'player'
        ? 'Player mode — Discover & join'
        : null;

  return (
    <ModeSwitchContext.Provider value={value}>
      {children}
      {message ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              opacity,
              bottom: Math.max(insets.bottom, 12) + 56,
            },
          ]}
        >
          <View style={[styles.toastInner, flash === 'staff' ? styles.toastStaff : styles.toastPlayer]}>
            <Text style={styles.toastText}>{message}</Text>
          </View>
        </Animated.View>
      ) : null}
    </ModeSwitchContext.Provider>
  );
}

/** Fallback helpers when provider isn’t available (e.g. tests). */
export function enterStaffToolsFallback(
  router: Router,
  target: StaffTarget = '/admin/dashboard'
) {
  mediumHaptic();
  if (typeof target === 'string') {
    router.push(target as any);
  } else {
    router.push({ pathname: target.pathname as any, params: target.params });
  }
}

export function exitToPlayerModeFallback(router: Router) {
  successHaptic();
  router.replace('/(tabs)');
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: 'center',
  },
  toastInner: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    maxWidth: 420,
    width: '100%',
  },
  toastStaff: {
    backgroundColor: 'rgba(28, 22, 12, 0.96)',
    borderColor: 'rgba(245,165,36,0.45)',
  },
  toastPlayer: {
    backgroundColor: 'rgba(10, 26, 16, 0.96)',
    borderColor: 'rgba(52,199,89,0.4)',
  },
  toastText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
});
