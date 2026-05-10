import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
} from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useAuth } from './AuthContext';
import {
  requestNotificationPermissions,
  getDeviceToken,
  registerDeviceToken,
  unregisterDeviceToken,
  cancelAllRunNotifications,
} from '../services/notifications';
import { rescheduleUpcomingRunReminders } from '../services/runReminders';
import { scheduleSnoozeNotification } from '../services/notifications';

interface NotificationContextType {
  permissionGranted: boolean;
  token: string | null;
  requestPermission: () => Promise<boolean>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const router = useRouter();
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);
  const previousUserIdRef = useRef<string | undefined>(undefined);

  // Request permissions and register token
  useEffect(() => {
    if (!user) {
      setToken(null);
      setPermissionGranted(false);
      return;
    }

    const setupNotifications = async () => {
      // Request permissions
      const granted = await requestNotificationPermissions();
      setPermissionGranted(granted);

      if (!granted) {
        console.log('Notification permissions not granted');
        return;
      }

      // Get device token
      const deviceToken = await getDeviceToken();
      if (deviceToken) {
        setToken(deviceToken);
        // Register token in database
        await registerDeviceToken(deviceToken, user.id);
      }

      // Ensure local reminders exist for upcoming joined runs (uses user preference)
      try {
        await rescheduleUpcomingRunReminders(user.id);
      } catch (e) {
        console.error('Error rescheduling run reminders:', e);
      }
    };

    setupNotifications();
  }, [user]);

  // Unregister push token in Supabase when the user logs out (fixes stale RLS ownership).
  useEffect(() => {
    const prevId = previousUserIdRef.current;
    previousUserIdRef.current = user?.id;

    if (prevId && !user && token) {
      unregisterDeviceToken(token).catch(() => {});
      setToken(null);
    }
  }, [user, token]);

  // Handle notification received while app is in foreground
  useEffect(() => {
    notificationListener.current = Notifications.addNotificationReceivedListener((notification) => {
      console.log('Notification received:', notification);
      // You can show a custom in-app notification here
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
    };
  }, []);

  // Handle notification tap
  useEffect(() => {
    responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      const action = response.actionIdentifier;

      if (action === 'SNOOZE_10') {
        const runId =
          typeof data?.runId === 'string'
            ? data.runId
            : typeof data?.run_id === 'string'
              ? data.run_id
              : undefined;
        const runTitle = data?.runTitle;
        if (typeof runId === 'string' && typeof runTitle === 'string') {
          scheduleSnoozeNotification({ runId, runTitle, snoozeMinutes: 10 });
        }
        return;
      }

      // Deep-link based on notification data (support camelCase + snake_case from server)
      const runId =
        typeof data?.runId === 'string'
          ? data.runId
          : typeof data?.run_id === 'string'
            ? data.run_id
            : undefined;

      if (runId) {
        router.push({ pathname: '/run-details', params: { runId } });
      } else if (data?.facilityId && typeof data.facilityId === 'string') {
        router.push({ pathname: '/facility/[facilityId]', params: { facilityId: data.facilityId } });
      } else if (
        (typeof data?.conversationId === 'string' && data.conversationId) ||
        (typeof data?.conversation_id === 'string' && data.conversation_id)
      ) {
        const conversationId =
          typeof data.conversationId === 'string'
            ? data.conversationId
            : (data.conversation_id as string);
        router.push({
          pathname: '/messages/[conversationId]',
          params: { conversationId },
        });
      } else if (data?.screen && typeof data.screen === 'string') {
        router.push(data.screen as any);
      }
    });

    return () => {
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [router]);

  const requestPermission = async (): Promise<boolean> => {
    const granted = await requestNotificationPermissions();
    setPermissionGranted(granted);

    if (granted && user) {
      const deviceToken = await getDeviceToken();
      if (deviceToken) {
        setToken(deviceToken);
        await registerDeviceToken(deviceToken, user.id);
      }
    }

    return granted;
  };

  return (
    <NotificationContext.Provider
      value={{
        permissionGranted,
        token,
        requestPermission,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}

// Export utility functions for scheduling notifications
export { cancelAllRunNotifications };
