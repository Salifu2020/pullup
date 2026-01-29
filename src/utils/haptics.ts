import * as Haptics from 'expo-haptics';

/**
 * Light haptic feedback for subtle interactions
 */
export function lightHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {
    // Ignore errors if haptics not available
  });
}

/**
 * Medium haptic feedback for standard interactions
 */
export function mediumHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {
    // Ignore errors if haptics not available
  });
}

/**
 * Heavy haptic feedback for important actions
 */
export function heavyHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {
    // Ignore errors if haptics not available
  });
}

/**
 * Success haptic feedback
 */
export function successHaptic() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {
    // Ignore errors if haptics not available
  });
}

/**
 * Error haptic feedback
 */
export function errorHaptic() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {
    // Ignore errors if haptics not available
  });
}

/**
 * Warning haptic feedback
 */
export function warningHaptic() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {
    // Ignore errors if haptics not available
  });
}
