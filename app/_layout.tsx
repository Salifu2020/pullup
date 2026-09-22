import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StripeProvider } from '@stripe/stripe-react-native';
import Constants from 'expo-constants';
import { AuthProvider, useAuth } from '../src/contexts/AuthContext';
import { NotificationProvider } from '../src/contexts/NotificationContext';
import { NotificationCenterProvider } from '../src/contexts/NotificationCenterContext';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { ChatPitchBackground, CHAT_PITCH_BASE } from '../src/components/ChatPitchBackground';
import { NotificationSheet } from '../src/components/NotificationSheet';
import { initErrorTracking } from '../src/services/errorTracking';
import { startProximityMonitoring } from '../src/services/geofenceCheckIn';
import {
  startAnalytics,
  identifyUser,
  Analytics,
  flushAnalytics,
  posthog,
} from '../src/services/analytics';
import { PostHogProvider } from 'posthog-react-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { ModeSwitchProvider } from '../src/components/ModeSwitchFeedback';

SplashScreen.preventAutoHideAsync();

/**
 * Global auth guard that redirects unauthenticated users away from protected routes.
 */
function AuthGuard() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const isRootIndex = segments.length === 0;

    // If not authenticated and not on auth pages or root index, redirect to login
    if (!user && !inAuthGroup && !isRootIndex) {
      router.replace('/(auth)/login');
    }
  }, [user, loading, segments]);

  return null;
}

function GeofenceMonitor() {
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      // Start proximity monitoring when user is authenticated
      startProximityMonitoring(user.id).catch((err) => {
        // Non-critical, don't crash app
        if (__DEV__) console.warn('Geofence monitoring failed to start:', err);
      });
    }
  }, [user]);

  return null;
}

function AnalyticsTracker() {
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      identifyUser(user.id, { email: user.email, name: user.name });
    }
  }, [user]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular: require('../assets/fonts/PlusJakartaSans_400Regular.ttf'),
    PlusJakartaSans_600SemiBold: require('../assets/fonts/PlusJakartaSans_600SemiBold.ttf'),
    PlusJakartaSans_700Bold: require('../assets/fonts/PlusJakartaSans_700Bold.ttf'),
    PlusJakartaSans_800ExtraBold: require('../assets/fonts/PlusJakartaSans_800ExtraBold.ttf'),
  });

  useEffect(() => {
    initErrorTracking();
    startAnalytics();
    Analytics.appOpened();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        flushAnalytics().catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  const publishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? 'pk_test_placeholder';
  const stripeInExpoGo = Constants.appOwnership === 'expo';

  const tree = (
            <AuthProvider>
              <NotificationProvider>
                <NotificationCenterProvider>
                  <ModeSwitchProvider>
                  <StatusBar style="light" />
                  <AuthGuard />
                  <GeofenceMonitor />
                  <AnalyticsTracker />
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      animation: 'slide_from_right',
                      contentStyle: { backgroundColor: 'transparent' },
                    }}
                  />
                  <NotificationSheet />
                  </ModeSwitchProvider>
                </NotificationCenterProvider>
              </NotificationProvider>
            </AuthProvider>
  );

  const inner = (
    <View style={{ flex: 1, backgroundColor: CHAT_PITCH_BASE }}>
      <ChatPitchBackground />
      <View style={{ flex: 1 }}>
        <ErrorBoundary>
          {stripeInExpoGo ? (
            tree
          ) : (
            <StripeProvider publishableKey={publishableKey}>{tree}</StripeProvider>
          )}
        </ErrorBoundary>
      </View>
    </View>
  );

  return posthog ? (
    <PostHogProvider client={posthog}>{inner}</PostHogProvider>
  ) : inner;
}
