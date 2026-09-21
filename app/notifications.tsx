import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useNotificationCenter } from '../src/contexts/NotificationCenterContext';
import { Notification } from '../src/types';
import { ReportContentModal } from '../src/components/ReportContentModal';
import { buildNotificationReportDraft } from '../src/services/notificationReport';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';

export default function NotificationsScreen() {
  const router = useRouter();
  const [reportNotif, setReportNotif] = useState<Notification | null>(null);
  const {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  } = useNotificationCenter();

  const handleNotificationPress = async (notification: Notification) => {
    // Mark as read
    if (!notification.read) {
      await markNotificationAsRead(notification.id);
    }

    // Deep-link to the correct screen based on notification type & data
    const d = notification.data || {};

    switch (notification.type) {
      case 'direct_message':
        if (d.conversation_key) {
          router.push({ pathname: '/messages/[conversationId]', params: { conversationId: d.conversation_key } });
        }
        break;

      case 'run_starting':
      case 'friend_hosted_run':
      case 'participant_joined':
      case 'run_cancelled':
      case 'check_in_success':
      case 'run_full':
      case 'almost_full':
        if (d.run_id) {
          router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        }
        break;

      case 'comment_reply':
        if (d.run_id) {
          router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        }
        break;

      case 'weather_alert':
        if (d.run_id) {
          router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        } else if (d.facility_id) {
          router.push({ pathname: '/facility/[facilityId]', params: { facilityId: d.facility_id } });
        }
        break;

      case 'payment_failed':
      case 'payment_refunded':
      case 'payment_disputed':
        if (d.run_id) {
          router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        }
        break;

      default:
        // Fallback: try run_id, then facility_id, then do nothing
        if (d.run_id) {
          router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        } else if (d.facility_id) {
          router.push({ pathname: '/facility/[facilityId]', params: { facilityId: d.facility_id } });
        }
        break;
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'run_starting':
        return 'time-outline';
      case 'friend_hosted_run':
        return 'people-outline';
      case 'participant_joined':
        return 'person-add-outline';
      case 'run_cancelled':
        return 'close-circle-outline';
      case 'check_in_success':
        return 'checkmark-circle-outline';
      case 'run_full':
        return 'lock-closed-outline';
      case 'almost_full':
        return 'warning-outline';
      case 'comment_reply':
        return 'chatbubble-ellipses-outline';
      case 'direct_message':
        return 'chatbubble-outline';
      case 'payment_failed':
        return 'card-outline';
      case 'payment_refunded':
        return 'wallet-outline';
      case 'payment_disputed':
        return 'alert-circle-outline';
      default:
        return 'notifications-outline';
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'run_starting':
        return '#5ac8fa';
      case 'friend_hosted_run':
        return '#34C759';
      case 'participant_joined':
        return '#34C759';
      case 'run_cancelled':
        return '#FF3B30';
      case 'check_in_success':
        return '#34C759';
      case 'run_full':
        return '#FF9500';
      case 'almost_full':
        return '#FF9500';
      case 'comment_reply':
        return '#5ac8fa';
      case 'direct_message':
        return '#34C759';
      case 'payment_failed':
        return '#FF3B30';
      case 'payment_refunded':
        return '#34C759';
      case 'payment_disputed':
        return '#FF9500';
      default:
        return '#34C759';
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  const renderItem = ({ item }: { item: Notification }) => {
    const icon = getNotificationIcon(item.type);
    const color = getNotificationColor(item.type);

    return (
      <TouchableOpacity
        style={[styles.notificationItem, !item.read && styles.unreadItem]}
        onPress={() => handleNotificationPress(item)}
        onLongPress={() => {
          mediumHaptic();
          setReportNotif(item);
        }}
        delayLongPress={450}
      >
        <View style={[styles.iconContainer, { backgroundColor: color + '20' }]}>
          <Ionicons name={icon as any} size={24} color={color} />
        </View>
        <View style={styles.content}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.message}>
            {item.type === 'direct_message' && item.data?.preview
              ? item.data.preview
              : item.message}
          </Text>
          <Text style={styles.time}>{formatTime(item.created_at)}</Text>
        </View>
        {!item.read && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  const reportDraft = reportNotif ? buildNotificationReportDraft(reportNotif) : null;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Notifications"
        rightElement={
          <View style={styles.headerActions}>
            {unreadCount > 0 && (
              <TouchableOpacity onPress={markAllNotificationsAsRead} style={styles.markAllButton}>
                <Text style={styles.markAllText}>Mark all read</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => router.push('/notification-preferences')} style={styles.settingsButton}>
              <Ionicons name="settings-outline" size={20} color="rgba(255,255,255,0.7)" />
            </TouchableOpacity>
          </View>
        }
      />

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#5ac8fa" />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={
            notifications.length === 0 ? styles.emptyContainer : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={refreshNotifications}
              tintColor="#ffffff"
              colors={['#ffffff']}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="notifications-off-outline" size={64} color="rgba(255,255,255,0.3)" />
              <Text style={styles.emptyText}>No notifications yet</Text>
            </View>
          }
        />
      )}

      {reportDraft ? (
        <ReportContentModal
          visible={Boolean(reportNotif)}
          onClose={() => setReportNotif(null)}
          title={reportDraft.title}
          subtitle={reportDraft.subtitle}
          targetType={reportDraft.targetType}
          targetId={reportDraft.targetId}
          subjectUserId={reportDraft.subjectUserId}
          onSubmitted={() => {
            successHaptic();
            setReportNotif(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  markAllButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  markAllText: {
    color: '#5ac8fa',
    fontSize: 14,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsButton: {
    padding: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationItem: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  unreadItem: {
    backgroundColor: 'rgba(90,200,250,0.08)',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
  },
  title: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  message: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 14,
    marginBottom: 4,
  },
  time: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    marginTop: 4,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#5ac8fa',
    alignSelf: 'center',
    marginLeft: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 16,
    marginTop: 16,
  },
});
