/**
 * Analytics abstraction layer backed by the official PostHog React Native SDK.
 *
 * Configure:
 * - EXPO_PUBLIC_POSTHOG_API_KEY — PostHog project API key (Settings → Project → API Keys)
 * - EXPO_PUBLIC_POSTHOG_HOST — PostHog ingest host (e.g. https://us.i.posthog.com)
 */

import PostHog from 'posthog-react-native';
import Constants from 'expo-constants';

// ─── Types ──────────────────────────────────────────────────────
export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, any>;
  timestamp: string;
  userId?: string;
}

// ─── Configuration ──────────────────────────────────────────────
const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? '';
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST?.replace(/\/+$/, '') ?? '';

const APP_VERSION = Constants.expoConfig?.version ?? 'unknown';

// ─── PostHog client ──────────────────────────────────────────────
export const posthog: PostHog | null = POSTHOG_API_KEY
  ? new PostHog(POSTHOG_API_KEY, { ...(POSTHOG_HOST ? { host: POSTHOG_HOST } : {}) })
  : null;

if (posthog) {
  posthog.register({ app_version: APP_VERSION });
}

// ─── Public API ──────────────────────────────────────────────────

/**
 * Whether remote analytics is configured (PostHog API key present).
 */
export function isAnalyticsEnabled(): boolean {
  return Boolean(POSTHOG_API_KEY);
}

/**
 * Identify the current user. Call on login / app start.
 */
export function identifyUser(userId: string, traits?: Record<string, any>) {
  if (__DEV__) {
    console.log('[Analytics] identify', userId, traits || '');
  }
  posthog?.identify(userId, traits);
}

/**
 * Clear user identity. Call on logout.
 */
export function resetUser() {
  posthog?.reset();
}

/**
 * Track a named event with optional properties.
 */
export async function trackEvent(
  name: string,
  properties?: Record<string, any>
): Promise<void> {
  if (__DEV__) {
    console.log(`[Analytics] ${name}`, properties || '');
  }
  posthog?.capture(name, properties);
}

/**
 * Convenience helpers for common events.
 */
export const Analytics = {
  screenView: (screenName: string) =>
    trackEvent('screen_view', { screen: screenName }),

  runJoined: (runId: string) => trackEvent('run_joined', { runId }),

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

  appOpened: () => trackEvent('app_opened'),
};

// ─── Lifecycle ────────────────────────────────────────────────────

/**
 * Flush queued events to PostHog immediately.
 */
export async function flushAnalytics(): Promise<void> {
  await posthog?.flush();
}

/**
 * Start analytics. No-op with the SDK (it handles lifecycle automatically).
 * Kept for API compatibility.
 */
export function startAnalytics() {
  if (__DEV__ && !POSTHOG_API_KEY) {
    console.log('[Analytics] Set EXPO_PUBLIC_POSTHOG_API_KEY to enable remote analytics');
  }
}

/**
 * Stop analytics and flush any pending events.
 * Kept for API compatibility.
 */
export function stopAnalytics() {
  flushAnalytics().catch(() => {});
}
