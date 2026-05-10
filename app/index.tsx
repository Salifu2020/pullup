import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { View, ActivityIndicator } from 'react-native';
import { hasCompletedOnboarding } from '../src/services/onboarding';

export default function Index() {
  const { user, loading } = useAuth();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      hasCompletedOnboarding(user.id).then((completed) => {
        setNeedsOnboarding(!completed);
        setOnboardingChecked(true);
      }).catch(() => {
        setNeedsOnboarding(false);
        setOnboardingChecked(true);
      });
    } else if (!loading && !user) {
      setOnboardingChecked(true);
    }
  }, [user, loading]);

  if (loading || !onboardingChecked) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' }}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (needsOnboarding) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  return <Redirect href="/(tabs)" />;
}
