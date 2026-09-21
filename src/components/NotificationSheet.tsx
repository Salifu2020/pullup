import React, { useRef, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Animated,
  Dimensions,
  TouchableWithoutFeedback,
  Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useNotificationCenter } from '../contexts/NotificationCenterContext';
import { Notification } from '../types';
import { EmptyState } from './EmptyState';
import { ReportContentModal } from './ReportContentModal';
import { buildNotificationReportDraft } from '../services/notificationReport';
import { mediumHaptic, successHaptic } from '../utils/haptics';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.7;

function getNotificationIcon(type: string): string {
  switch (type) {
    case 'run_starting': return 'time-outline';
    case 'friend_hosted_run': return 'people-outline';
    case 'participant_joined': return 'person-add-outline';
    case 'run_cancelled': return 'close-circle-outline';
    case 'check_in_success': return 'checkmark-circle-outline';
    case 'run_full': return 'lock-closed-outline';
    case 'almost_full': return 'warning-outline';
    case 'comment_reply': return 'chatbubble-ellipses-outline';
    case 'weather_alert': return 'cloud-outline';
    case 'direct_message': return 'chatbubble-outline';
    case 'payment_failed': return 'card-outline';
    case 'payment_refunded': return 'wallet-outline';
    case 'payment_disputed': return 'alert-circle-outline';
    default: return 'notifications-outline';
  }
}

function getNotificationColor(type: string): string {
  switch (type) {
    case 'run_starting': return '#5ac8fa';
    case 'friend_hosted_run': return '#34C759';
    case 'participant_joined': return '#34C759';
    case 'run_cancelled': return '#FF3B30';
    case 'check_in_success': return '#34C759';
    case 'run_full': return '#FF9500';
    case 'almost_full': return '#FF9500';
    case 'comment_reply': return '#5ac8fa';
    case 'weather_alert': return '#AF52DE';
    case 'direct_message': return '#34C759';
    case 'payment_failed': return '#FF3B30';
    case 'payment_refunded': return '#34C759';
    case 'payment_disputed': return '#FF9500';
    default: return '#34C759';
  }
}

function getNotificationCategory(type: string): string {
  switch (type) {
    case 'direct_message':
      return 'Message';
    case 'weather_alert':
      return 'Weather';
    case 'payment_failed':
    case 'payment_refunded':
    case 'payment_disputed':
      return 'Payment';
    default:
      return 'Run';
  }
}

function formatTime(dateString: string): string {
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
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getDayBucket(dateString: string): 'Today' | 'Yesterday' | 'Earlier' {
  const date = new Date(dateString);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  if (date >= startOfToday) return 'Today';
  if (date >= startOfYesterday) return 'Yesterday';
  return 'Earlier';
}

type NotificationListRow =
  | { kind: 'section'; id: string; title: string }
  | { kind: 'notification'; id: string; notification: Notification };

export function NotificationSheet() {
  const router = useRouter();
  const [reportNotif, setReportNotif] = useState<Notification | null>(null);
  const {
    notifications,
    unreadCount,
    loading,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    isSheetOpen,
    closeSheet,
  } = useNotificationCenter();

  const slideAnim = useRef(new Animated.Value(SHEET_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isSheetOpen) {
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12 }),
        Animated.timing(backdropOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: SHEET_HEIGHT, useNativeDriver: true, tension: 80, friction: 12 }),
        Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    }
  }, [isSheetOpen]);

  const handleNotificationPress = async (notification: Notification) => {
    if (!notification.read) {
      await markNotificationAsRead(notification.id);
    }
    closeSheet();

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
      case 'comment_reply':
        if (d.run_id) router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        break;
      case 'weather_alert':
        if (d.run_id) router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        else if (d.facility_id) router.push({ pathname: '/facility/[facilityId]', params: { facilityId: d.facility_id } });
        break;
      case 'payment_failed':
      case 'payment_refunded':
      case 'payment_disputed':
        if (d.run_id) router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        break;
      default:
        if (d.run_id) router.push({ pathname: '/run-details', params: { runId: d.run_id } });
        else if (d.facility_id) router.push({ pathname: '/facility/[facilityId]', params: { facilityId: d.facility_id } });
        break;
    }
  };

  const handleSeeAll = () => {
    closeSheet();
    router.push('/notifications');
  };

  const handlePreferences = () => {
    closeSheet();
    router.push('/notification-preferences');
  };

  const listRows = useMemo<NotificationListRow[]>(() => {
    const sections: Record<'Today' | 'Yesterday' | 'Earlier', Notification[]> = {
      Today: [],
      Yesterday: [],
      Earlier: [],
    };
    notifications.slice(0, 30).forEach((n) => {
      sections[getDayBucket(n.created_at)].push(n);
    });
    const rows: NotificationListRow[] = [];
    (['Today', 'Yesterday', 'Earlier'] as const).forEach((title) => {
      const items = sections[title];
      if (items.length === 0) return;
      rows.push({ kind: 'section', id: `section-${title}`, title });
      items.forEach((notification) => {
        rows.push({ kind: 'notification', id: notification.id, notification });
      });
    });
    return rows;
  }, [notifications]);

  const renderItem = ({ item }: { item: NotificationListRow }) => {
    if (item.kind === 'section') {
      return (
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeaderText}>{item.title}</Text>
        </View>
      );
    }
    const notification = item.notification;
    const icon = getNotificationIcon(notification.type);
    const color = getNotificationColor(notification.type);
    const category = getNotificationCategory(notification.type);
    const isUnread = !notification.read;
    return (
      <TouchableOpacity
        style={[styles.notifItem, isUnread && styles.notifItemUnread]}
        onPress={() => handleNotificationPress(notification)}
        onLongPress={() => {
          mediumHaptic();
          setReportNotif(notification);
        }}
        delayLongPress={450}
        activeOpacity={0.8}
      >
        <View style={[styles.notifIcon, { backgroundColor: color + '18' }]}>
          <Ionicons name={icon as any} size={20} color={color} />
        </View>
        <View style={styles.notifContent}>
          <View style={styles.notifTitleRow}>
            <Text style={styles.notifTitle} numberOfLines={1}>{notification.title}</Text>
            <View style={[styles.categoryChip, { borderColor: color + '55', backgroundColor: color + '18' }]}>
              <Text style={[styles.categoryChipText, { color }]}>{category}</Text>
            </View>
          </View>
          <Text style={styles.notifMessage} numberOfLines={2}>
            {notification.type === 'direct_message' && notification.data?.preview
              ? notification.data.preview
              : notification.message}
          </Text>
          <Text style={styles.notifTime}>{formatTime(notification.created_at)}</Text>
        </View>
        <View style={styles.notifRight}>
          {isUnread && (
            <TouchableOpacity
              onPress={() => markNotificationAsRead(notification.id)}
              style={styles.markReadPill}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="checkmark-done-outline" size={14} color="#34C759" />
            </TouchableOpacity>
          )}
          {isUnread && <View style={styles.unreadDot} />}
        </View>
      </TouchableOpacity>
    );
  };

  if (!isSheetOpen) return null;

  const reportDraft = reportNotif ? buildNotificationReportDraft(reportNotif) : null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={closeSheet}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
      </TouchableWithoutFeedback>

      {/* Sheet */}
      <Animated.View style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}>
        <BlurView intensity={90} tint="dark" style={StyleSheet.absoluteFill} />
        {/* Handle */}
        <View style={styles.handleContainer}>
          <View style={styles.handle} />
        </View>

        {/* Header */}
        <View style={styles.sheetHeader}>
          <View style={styles.sheetTitleRow}>
            <Ionicons name="notifications" size={20} color="#34C759" />
            <Text style={styles.sheetTitle}>Notifications</Text>
            {unreadCount > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </View>
          <View style={styles.sheetActions}>
            {unreadCount > 0 && (
              <TouchableOpacity onPress={markAllNotificationsAsRead} style={styles.markAllBtn}>
                <Ionicons name="checkmark-done-outline" size={18} color="#34C759" />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={handlePreferences} style={styles.prefBtn}>
              <Ionicons name="options-outline" size={18} color="rgba(255,255,255,0.5)" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Content */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#34C759" />
          </View>
        ) : (
          <FlatList
            data={listRows}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={notifications.length === 0 ? styles.emptyList : styles.list}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <EmptyState
                icon="notifications-off-outline"
                title="All caught up!"
                subtitle="You have no notifications right now. We'll let you know when something happens."
              />
            }
            ListFooterComponent={
              notifications.length > 0 ? (
                <TouchableOpacity style={styles.seeAllBtn} onPress={handleSeeAll}>
                  <Text style={styles.seeAllText}>See All Notifications</Text>
                  <Ionicons name="arrow-forward" size={16} color="#34C759" />
                </TouchableOpacity>
              ) : null
            }
          />
        )}
      </Animated.View>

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
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: SHEET_HEIGHT,
    backgroundColor: 'transparent',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 20,
  },
  handleContainer: { alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },

  // Header
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  unreadBadge: { backgroundColor: '#FF3B30', borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  unreadBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  markAllBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(52,199,89,0.12)', alignItems: 'center', justifyContent: 'center' },
  prefBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },

  // Loading
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // List
  list: { paddingBottom: 16 },
  emptyList: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.04)',
  },
  sectionHeaderText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },

  // Notification Item
  notifItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, gap: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)' },
  notifItemUnread: { backgroundColor: 'rgba(52,199,89,0.06)' },
  notifIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  notifContent: { flex: 1 },
  notifTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  notifTitle: { color: '#fff', fontSize: 14, fontWeight: '700', marginBottom: 2 },
  categoryChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  categoryChipText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  notifMessage: { color: 'rgba(255,255,255,0.6)', fontSize: 13, lineHeight: 18, marginBottom: 2 },
  notifTime: { color: 'rgba(255,255,255,0.3)', fontSize: 11, fontWeight: '500' },
  notifRight: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  markReadPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(52,199,89,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#34C759', flexShrink: 0 },

  // See All
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 16 },
  seeAllText: { fontSize: 14, fontWeight: '700', color: '#34C759' },
});
