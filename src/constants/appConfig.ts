/**
 * App scheme and web URL for OAuth, deep links, referrals.
 * Reads from env with fallback to app.json / defaults.
 */

import Constants from 'expo-constants';

const schemeFromConfig = Constants.expoConfig?.expo?.scheme ?? 'pullup';

/** Deep link scheme (e.g. pullup) - for OAuth redirects, referral links */
export const APP_SCHEME =
  (process.env.EXPO_PUBLIC_APP_SCHEME as string | undefined) || schemeFromConfig;

/** Web domain for universal links, referral URLs (e.g. https://pullup.app) */
export const APP_WEB_URL =
  (process.env.EXPO_PUBLIC_APP_WEB_URL as string | undefined) || 'https://pullup.app';

/** Full scheme URL (e.g. pullup://) */
export const APP_SCHEME_URL = `${APP_SCHEME}://`;
