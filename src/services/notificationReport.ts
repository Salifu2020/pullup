import { Notification } from '../types';
import { ContentReportTargetType } from './contentReports';

export interface NotificationReportDraft {
  targetType: ContentReportTargetType;
  targetId: string;
  subjectUserId?: string | null;
  title: string;
  subtitle?: string;
}

/**
 * Map an in-app notification row to report fields for ReportContentModal.
 */
export function buildNotificationReportDraft(
  n: Notification
): NotificationReportDraft {
  const d = n.data || {};

  if (n.type === 'direct_message') {
    return {
      targetType: 'direct_message',
      targetId: n.id,
      subjectUserId: d.sender_id ?? null,
      title: 'Report message',
      subtitle: 'Report this direct message for harassment, spam, or other violations.',
    };
  }

  if (n.type === 'comment_reply' && d.comment_id) {
    return {
      targetType: 'run_comment',
      targetId: String(d.comment_id),
      subjectUserId: null,
      title: 'Report comment',
      subtitle: 'Report the comment this notification refers to.',
    };
  }

  if (n.type === 'participant_joined' && d.participant_id) {
    const pid = String(d.participant_id);
    return {
      targetType: 'user',
      targetId: pid,
      subjectUserId: pid,
      title: 'Report player',
      subtitle: 'Report this player for harassment, spam, or other violations.',
    };
  }

  if (d.run_id) {
    return {
      targetType: 'run',
      targetId: String(d.run_id),
      subjectUserId: null,
      title: 'Report run',
      subtitle: 'Report this run for misleading or unsafe content.',
    };
  }

  if (d.facility_id) {
    return {
      targetType: 'facility',
      targetId: String(d.facility_id),
      subjectUserId: null,
      title: 'Report facility',
      subtitle: 'Report this facility listing.',
    };
  }

  return {
    targetType: 'in_app_notification',
    targetId: n.id,
    subjectUserId: null,
    title: 'Report notification',
    subtitle: 'Report this in-app notification for spam or abuse.',
  };
}
