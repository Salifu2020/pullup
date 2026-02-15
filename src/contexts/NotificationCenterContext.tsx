import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { supabase } from '../services/supabase';
import {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
} from '../services/inAppNotifications';
import { Notification } from '../types';

interface NotificationCenterContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  refreshNotifications: () => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  /** Whether the in-app notification sheet is visible */
  isSheetOpen: boolean;
  /** Open the notification sheet from anywhere */
  openSheet: () => void;
  /** Close the notification sheet */
  closeSheet: () => void;
}

const NotificationCenterContext = createContext<NotificationCenterContextType | undefined>(
  undefined
);

export function NotificationCenterProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const openSheet = () => {
    setIsSheetOpen(true);
    refreshNotifications();
  };
  const closeSheet = () => setIsSheetOpen(false);

  const refreshNotifications = async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    try {
      const [notifs, count] = await Promise.all([
        getUserNotifications(),
        getUnreadCount(),
      ]);
      setNotifications(notifs);
      setUnreadCount(count);
    } catch (error) {
      console.error('Error refreshing notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const markNotificationAsRead = async (id: string) => {
    await markAsRead(id);
    await refreshNotifications();
  };

  const markAllNotificationsAsRead = async () => {
    await markAllAsRead();
    await refreshNotifications();
  };

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    refreshNotifications();

    // Subscribe to real-time notification changes
    const subscription = supabase
      .channel('notifications_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          refreshNotifications();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <NotificationCenterContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refreshNotifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        isSheetOpen,
        openSheet,
        closeSheet,
      }}
    >
      {children}
    </NotificationCenterContext.Provider>
  );
}

export function useNotificationCenter() {
  const context = useContext(NotificationCenterContext);
  if (context === undefined) {
    throw new Error('useNotificationCenter must be used within a NotificationCenterProvider');
  }
  return context;
}
