/**
 * Lightweight analytics abstraction layer.
 *
 * Events are logged locally in __DEV__ mode and queued for a remote provider
 * (PostHog, Mixpanel, Amplitude, etc.) in production.
 *
 * To connect a real provider, replace the `flush` function body with
 * the provider's batch-upload API call.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Types ──────────────────────────────────────────────────────
export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, any>;
  timestamp: string;
  userId?: string;
}

// ─── Configuration ──────────────────────────────────────────────
const EVENTS_KEY = 'analytics_event_queue';
const MAX_QUEUE_SIZE = 200;
const FLUSH_INTERVAL_MS = 60_000; // Flush every 60 seconds

let currentUserId: string | undefined;
let flushTimer: ReturnType<typeof setInterval> | null = null;

// ─── Public API ──────────────────────────────────────────────────

/**
 * Identify the current user. Call on login / app start.
 */
export function identifyUser(userId: string, traits?: Record<string, any>) {
  currentUserId = userId;
  trackEvent('user_identified', { userId, ...traits });
}

/**
 * Clear user identity. Call on logout.
 */
export function resetUser() {
  currentUserId = undefined;
}

/**
 * Track a named event with optional properties.
 */
export async function trackEvent(
  name: string,
  properties?: Record<string, any>
): Promise<void> {
  const event: AnalyticsEvent = {
    name,
    properties,
    timestamp: new Date().toISOString(),
    userId: currentUserId,
  };

  if (__DEV__) {
    console.log(`[Analytics] ${name}`, properties || '');
  }

  try {
    const raw = await AsyncStorage.getItem(EVENTS_KEY);
    const queue: AnalyticsEvent[] = raw ? JSON.parse(raw) : [];
    queue.push(event);

    // Trim old events if the queue grows too large
    const trimmed = queue.length > MAX_QUEUE_SIZE ? queue.slice(-MAX_QUEUE_SIZE) : queue;
    await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(trimmed));
  } catch {
    // Silently drop — analytics should never crash the app
  }
}

/**
 * Convenience helpers for common events.
 */
export const Analytics = {
  screenView: (screenName: string) =>
    trackEvent('screen_view', { screen: screenName }),

  runJoined: (runId: string) =>
    trackEvent('run_joined', { runId }),

  runCreated: (runId: string, sportType?: string) =>
    trackEvent('run_created', { runId, sportType }),

  checkIn: (runId: string, facilityId?: string) =>
    trackEvent('check_in', { runId, facilityId }),

  friendAdded: (friendId: string) =>
    trackEvent('friend_added', { friendId }),

  messageSent: (conversationId: string) =>
    trackEvent('message_sent', { conversationId }),

  facilityViewed: (facilityId: string) =>
    trackEvent('facility_viewed', { facilityId }),

  searchPerformed: (query: string, resultCount: number) =>
    trackEvent('search_performed', { query, resultCount }),

  onboardingCompleted: (preferences?: Record<string, any>) =>
    trackEvent('onboarding_completed', preferences),

  achievementEarned: (achievementKey: string) =>
    trackEvent('achievement_earned', { achievementKey }),

  shareAction: (contentType: string, contentId: string) =>
    trackEvent('share_action', { contentType, contentId }),

  appOpened: () =>
    trackEvent('app_opened'),
};

// ─── Flush (send to remote provider) ────────────────────────────

/**
 * Flush queued events to the remote analytics provider.
 *
 * TODO: Replace the body of this function with your provider's batch API.
 * Example for PostHog:
 *   await fetch('https://app.posthog.com/batch', {
 *     method: 'POST',
 *     headers: { 'Content-Type': 'application/json' },
 *     body: JSON.stringify({ api_key: POSTHOG_KEY, batch: events }),
 *   });
 */
async function flush(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(EVENTS_KEY);
    if (!raw) return;

    const events: AnalyticsEvent[] = JSON.parse(raw);
    if (events.length === 0) return;

    if (__DEV__) {
      console.log(`[Analytics] Flushing ${events.length} events (no-op in dev)`);
    }

    // In production, send events to your provider here.
    // On success, clear the queue:
    await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify([]));
  } catch {
    // Will retry on next flush cycle
  }
}

/**
 * Start the periodic flush timer. Call once at app start.
 */
export function startAnalytics() {
  if (flushTimer) return; // Already started
  flushTimer = setInterval(flush, FLUSH_INTERVAL_MS);

  // Also flush once immediately
  flush();
}

/**
 * Stop the flush timer. Call on app teardown if needed.
 */
export function stopAnalytics() {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  // One final flush
  flush();
}
