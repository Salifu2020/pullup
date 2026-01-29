import { Slot } from 'expo-router';
import { AuthProvider } from '../src/contexts/AuthContext';
import { NotificationProvider } from '../src/contexts/NotificationContext';
import { NotificationCenterProvider } from '../src/contexts/NotificationCenterContext';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <NotificationCenterProvider>
          <StatusBar style="auto" />
          <Slot />
        </NotificationCenterProvider>
      </NotificationProvider>
    </AuthProvider>
  );
}
