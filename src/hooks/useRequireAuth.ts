import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';

/**
 * Hook that redirects unauthenticated users to the login screen.
 * Should be used in protected screens.
 */
export function useRequireAuth() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!user && !inAuthGroup) {
      // Redirect to login
      router.replace('/(auth)/login');
    }
  }, [user, loading, segments]);

  return { user, loading, isAuthenticated: !!user };
}
