import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { supabase } from './supabase';
import { makeRedirectUri } from 'expo-auth-session';
import { APP_SCHEME } from '../constants/appConfig';

// Ensure the web browser auth session completes properly
WebBrowser.maybeCompleteAuthSession();

/**
 * Get the redirect URI for OAuth flows.
 * Uses the app's scheme for native deep linking.
 */
function getRedirectUri(): string {
  return makeRedirectUri({
    scheme: APP_SCHEME,
    path: 'auth/callback',
  });
}

/**
 * Sign in with Google using Supabase OAuth + web browser flow.
 * Opens the browser for Google sign-in, then redirects back to the app.
 */
export async function signInWithGoogle(): Promise<void> {
  const redirectTo = getRedirectUri();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error) throw error;
  if (!data.url) throw new Error('No OAuth URL returned');

  const result = await WebBrowser.openAuthSessionAsync(
    data.url,
    redirectTo,
  );

  if (result.type === 'success' && result.url) {
    // Extract the tokens from the redirect URL
    const url = new URL(result.url);

    // Supabase puts tokens in the hash fragment
    const hashParams = new URLSearchParams(url.hash.substring(1));
    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token');

    if (accessToken && refreshToken) {
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (sessionError) throw sessionError;
    } else {
      // Try query params as fallback (some flows use code exchange)
      const code = url.searchParams.get('code');
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
      } else {
        throw new Error('Authentication was not completed.');
      }
    }
  } else if (result.type === 'cancel' || result.type === 'dismiss') {
    throw new Error('Sign-in was cancelled.');
  }
}

/**
 * Sign in with Apple using native Apple Authentication (iOS only).
 * Uses the native Apple Sign-In dialog and passes the identity token to Supabase.
 */
export async function signInWithApple(): Promise<void> {
  if (Platform.OS !== 'ios') {
    throw new Error('Apple Sign-In is only available on iOS.');
  }

  const isAvailable = await AppleAuthentication.isAvailableAsync();
  if (!isAvailable) {
    throw new Error('Apple Sign-In is not available on this device.');
  }

  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });

  if (!credential.identityToken) {
    throw new Error('No identity token returned from Apple.');
  }

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
  });

  if (error) throw error;
}

/**
 * Check if Apple Sign-In is available (iOS 13+ only)
 */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}
