import * as StoreReview from 'expo-store-review';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const CHECKIN_COUNT_KEY = 'store_review_checkin_count';
const REVIEW_PROMPTED_KEY = 'store_review_prompted';
const REVIEW_THRESHOLD = 3; // Prompt after 3rd successful check-in

/**
 * Record a successful check-in and prompt for app review
 * if the user has reached the threshold and hasn't been prompted yet.
 */
export async function recordCheckInAndMaybePromptReview(): Promise<void> {
  try {
    // Check if we already prompted
    const alreadyPrompted = await AsyncStorage.getItem(REVIEW_PROMPTED_KEY);
    if (alreadyPrompted === 'true') return;

    // Increment check-in count
    const current = await AsyncStorage.getItem(CHECKIN_COUNT_KEY);
    const count = (parseInt(current || '0', 10) || 0) + 1;
    await AsyncStorage.setItem(CHECKIN_COUNT_KEY, String(count));

    // Check threshold
    if (count >= REVIEW_THRESHOLD) {
      await promptStoreReview();
    }
  } catch (err) {
    // Non-critical, don't crash
    if (__DEV__) console.warn('Store review tracking error:', err);
  }
}

/**
 * Show the native store review dialog.
 */
async function promptStoreReview(): Promise<void> {
  try {
    const isAvailable = await StoreReview.isAvailableAsync();
    if (!isAvailable) {
      if (__DEV__) console.log('Store review not available on this platform');
      return;
    }

    // Small delay for better UX — don't show immediately after check-in
    setTimeout(async () => {
      try {
        await StoreReview.requestReview();
        // Mark as prompted so we don't ask again
        await AsyncStorage.setItem(REVIEW_PROMPTED_KEY, 'true');
      } catch {
        // Review prompt failed, that's ok
      }
    }, 2000);
  } catch {
    // Not available
  }
}

/**
 * Check if the user has already been prompted for a review.
 */
export async function hasBeenPromptedForReview(): Promise<boolean> {
  try {
    const prompted = await AsyncStorage.getItem(REVIEW_PROMPTED_KEY);
    return prompted === 'true';
  } catch {
    return false;
  }
}

/**
 * Get the current check-in count for review tracking.
 */
export async function getReviewCheckInCount(): Promise<number> {
  try {
    const current = await AsyncStorage.getItem(CHECKIN_COUNT_KEY);
    return parseInt(current || '0', 10) || 0;
  } catch {
    return 0;
  }
}
