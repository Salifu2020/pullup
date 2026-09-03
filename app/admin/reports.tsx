import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Platform,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import {
  fetchReportsForAdmin,
  updateReportStatusAdmin,
  resolveContentReportTargetForAdmin,
  adminRemoveReportedContent,
  adminSetAccountStatus,
  reportHasRemovableContent,
  AdminReportOpenInstruction,
  ContentReportRow,
  ContentReportStatus,
} from '../../src/services/contentReports';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

const STATUS_FILTERS: (ContentReportStatus | 'all')[] = [
  'all',
  'pending',
  'reviewing',
  'resolved',
  'dismissed',
];

function formatCategory(cat: string) {
  return cat.replace(/_/g, ' ');
}

function formatTargetTypeLabel(t: string) {
  const labels: Record<string, string> = {
    user: 'Profile',
    run: 'Run',
    run_comment: 'Run comment',
    run_message: 'Run chat',
    facility: 'Facility',
    direct_message: 'Direct message',
    in_app_notification: 'Notification',
    other: 'Other',
  };
  return labels[t] || t.replace(/_/g, ' ');
}

const PILL_BY_STATUS: Record<ContentReportStatus, object> = {
  pending: { backgroundColor: AdminColors.accentSoft, borderColor: AdminColors.border },
  reviewing: { backgroundColor: 'rgba(90,200,250,0.18)', borderColor: 'rgba(90,200,250,0.36)' },
  resolved: { backgroundColor: 'rgba(52,199,89,0.16)', borderColor: 'rgba(52,199,89,0.34)' },
  dismissed: { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: AdminColors.borderMuted },
};

export default function AdminReportsScreen() {
  const { user, isAdmin, adminLoading } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<ContentReportStatus | 'all'>('pending');
  const [reports, setReports] = useState<ContentReportRow[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ContentReportRow | null>(null);
  const [adminNotesDraft, setAdminNotesDraft] = useState('');
  const [openingTargetId, setOpeningTargetId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await fetchReportsForAdmin({
      status: filter,
      limit: 80,
    });
    setReports(data);
  }, [filter]);

  useEffect(() => {
    if (!adminLoading && !isAdmin) {
      Alert.alert('Access Denied', 'You must be an admin to access this page.');
      router.back();
      return;
    }
    if (user && isAdmin) {
      setLoading(true);
      load().finally(() => setLoading(false));
    }
  }, [user, isAdmin, adminLoading, filter, load, router]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const navigateResolvedTarget = (i: AdminReportOpenInstruction) => {
    switch (i.kind) {
      case 'run_details':
        router.push(`/run-details?runId=${i.runId}`);
        break;
      case 'run_chat':
        router.push({ pathname: '/run-chat', params: { runId: i.runId } });
        break;
      case 'player':
        router.push(`/player/${i.userId}`);
        break;
      case 'facility':
        router.push(`/facility/${i.facilityId}`);
        break;
      case 'messages':
        router.push({
          pathname: '/messages/[conversationId]',
          params: { conversationId: i.conversationId },
        });
        break;
      case 'notifications_inbox':
        router.push('/notifications');
        break;
      default:
        break;
    }
  };

  const openTarget = async (r: ContentReportRow) => {
    mediumHaptic();
    setOpeningTargetId(r.id);
    const res = await resolveContentReportTargetForAdmin(r.target_type, r.target_id);
    setOpeningTargetId(null);
    if (!res.ok) {
      Alert.alert('Open target', res.error);
      return;
    }
    navigateResolvedTarget(res.instruction);
  };

  const applyStatus = async (
    report: ContentReportRow,
    status: ContentReportStatus,
    adminNotes?: string
  ) => {
    setUpdatingId(report.id);
    const res = await updateReportStatusAdmin({
      reportId: report.id,
      status,
      adminNotes,
    });
    setUpdatingId(null);
    if (!res.ok) {
      Alert.alert('Error', res.error);
      return false;
    }
    successHaptic();
    await load();
    if (selected?.id === report.id) {
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              status,
              admin_notes:
                adminNotes !== undefined ? adminNotes.trim() || null : prev.admin_notes,
              resolved_at:
                status === 'resolved' || status === 'dismissed'
                  ? new Date().toISOString()
                  : null,
            }
          : prev
      );
    }
    return true;
  };

  const setStatus = (
    report: ContentReportRow,
    status: ContentReportStatus,
    adminNotes?: string
  ) => {
    const labels: Record<ContentReportStatus, string> = {
      pending: 're-open as pending',
      reviewing: 'mark as in review',
      resolved: 'mark as resolved',
      dismissed: 'dismiss this report',
    };
    Alert.alert(
      'Staff status change',
      `You are updating this report as staff. Confirm: ${labels[status]}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Update',
          onPress: () => {
            void applyStatus(report, status, adminNotes);
          },
        },
      ]
    );
  };

  const openDetail = (r: ContentReportRow) => {
    mediumHaptic();
    setSelected(r);
    setAdminNotesDraft(r.admin_notes || '');
  };

  const saveAdminNotes = async () => {
    if (!selected) return;
    setUpdatingId(selected.id);
    const res = await updateReportStatusAdmin({
      reportId: selected.id,
      status: selected.status,
      adminNotes: adminNotesDraft,
    });
    setUpdatingId(null);
    if (!res.ok) {
      Alert.alert('Error', res.error);
      return;
    }
    successHaptic();
    await load();
    setSelected((prev) => (prev ? { ...prev, admin_notes: adminNotesDraft.trim() || null } : prev));
  };

  const subjectUserId = (r: ContentReportRow) =>
    r.target_type === 'user' ? r.target_id : r.subject_user_id;

  const removeContent = (report: ContentReportRow) => {
    Alert.alert(
      'Remove content',
      'This hides the reported comment or chat message, or deletes the DM for both people. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setUpdatingId(report.id);
            const res = await adminRemoveReportedContent(report.target_type, report.target_id);
            setUpdatingId(null);
            if (!res.ok) {
              Alert.alert('Could not remove', res.error);
              return;
            }
            successHaptic();
            await applyStatus(report, 'resolved', adminNotesDraft || 'Content removed.');
          },
        },
      ]
    );
  };

  const suspendSubject = (report: ContentReportRow, days: number | null) => {
    const uid = subjectUserId(report);
    if (!uid) {
      Alert.alert('No account', 'This report has no subject user to suspend. Open the target first.');
      return;
    }
    const until =
      days == null ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    const label = days == null ? 'indefinitely' : `for ${days} days`;
    Alert.alert(
      'Suspend account',
      `Suspend this player ${label}? They will be signed out and cannot post or join runs.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Suspend',
          style: 'destructive',
          onPress: async () => {
            setUpdatingId(report.id);
            const res = await adminSetAccountStatus({
              userId: uid,
              status: 'suspended',
              until,
              reason: adminNotesDraft.trim() || `Suspended from moderation queue (${report.category}).`,
            });
            setUpdatingId(null);
            if (!res.ok) {
              Alert.alert('Could not suspend', res.error);
              return;
            }
            successHaptic();
            await applyStatus(
              report,
              'resolved',
              adminNotesDraft || `Account suspended ${label}.`
            );
          },
        },
      ]
    );
  };

  const restoreSubject = (report: ContentReportRow) => {
    const uid = subjectUserId(report);
    if (!uid) {
      Alert.alert('No account', 'This report has no subject user.');
      return;
    }
    Alert.alert('Restore account', 'Lift the suspension for this player?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restore',
        onPress: async () => {
          setUpdatingId(report.id);
          const res = await adminSetAccountStatus({
            userId: uid,
            status: 'active',
          });
          setUpdatingId(null);
          if (!res.ok) {
            Alert.alert('Could not restore', res.error);
            return;
          }
          successHaptic();
        },
      },
    ]);
  };

  if (adminLoading || !isAdmin || loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader
        title="Moderation queue"
        subtitle={`${reports.length} ${filter === 'all' ? 'total' : filter} ${reports.length === 1 ? 'report' : 'reports'}`}
      />

      <View style={styles.filterRow}>
        {STATUS_FILTERS.map((s) => {
          const active = filter === s;
          return (
            <TouchableOpacity
              key={s}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => {
                mediumHaptic();
                setFilter(s);
              }}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {s === 'all' ? 'All' : s}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.queueSummary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Filter</Text>
          <Text style={styles.summaryValue}>{filter === 'all' ? 'All reports' : filter}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Visible</Text>
          <Text style={styles.summaryValue}>{reports.length}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Owner</Text>
          <Text style={styles.summaryValue}>Admin</Text>
        </View>
      </View>

      <FlatList
        data={reports}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" colors={['#fff']} />
        }
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="shield-checkmark-outline" size={40} color="rgba(255,255,255,0.25)" />
            <Text style={styles.emptyText}>No reports in this filter.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const busy = updatingId === item.id;
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => openDetail(item)}
              activeOpacity={0.85}
              disabled={busy}
            >
              <View style={styles.cardTop}>
                <View style={[styles.statusPill, PILL_BY_STATUS[item.status]]}>
                  <Text style={styles.statusPillText}>{item.status}</Text>
                </View>
                <Text style={styles.dateText}>
                  {new Date(item.created_at).toLocaleString()}
                </Text>
              </View>
              <Text style={styles.cardTitle}>
                {formatTargetTypeLabel(item.target_type)} / {formatCategory(item.category)}
              </Text>
              {item.details ? (
                <Text style={styles.details} numberOfLines={3}>
                  {item.details}
                </Text>
              ) : null}
              <Text style={styles.meta} numberOfLines={1}>
                Target: {item.target_id}
                {item.subject_user_id ? ` | Subject user: ${item.subject_user_id}` : ''}
              </Text>
              {busy ? <ActivityIndicator style={{ marginTop: 8 }} color={AdminColors.accentStrong} /> : null}
            </TouchableOpacity>
          );
        }}
      />

      <Modal
        visible={Boolean(selected)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {selected ? (
              <ScrollView keyboardShouldPersistTaps="handled">
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Staff report detail</Text>
                  <TouchableOpacity onPress={() => setSelected(null)}>
                    <Ionicons name="close" size={20} color="rgba(255,255,255,0.6)" />
                  </TouchableOpacity>
                </View>
                <Text style={styles.modalMeta}>
                  {formatTargetTypeLabel(selected.target_type)} / {formatCategory(selected.category)}
                </Text>
                <Text style={styles.modalMeta}>Reporter: {selected.reporter_id}</Text>
                <Text style={styles.modalMeta}>Target: {selected.target_id}</Text>
                {selected.subject_user_id ? (
                  <Text style={styles.modalMeta}>Subject: {selected.subject_user_id}</Text>
                ) : null}
                {selected.details ? (
                  <Text style={styles.modalDetails}>{selected.details}</Text>
                ) : null}

                <Text style={styles.notesLabel}>Staff notes</Text>
                <TextInput
                  value={adminNotesDraft}
                  onChangeText={setAdminNotesDraft}
                  placeholder="Add internal moderation notes..."
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  multiline
                  style={styles.notesInput}
                />
                <View style={styles.modalActionsRow}>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnSecondary]}
                    onPress={() => openTarget(selected)}
                    disabled={openingTargetId === selected.id}
                  >
                    {openingTargetId === selected.id ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={styles.modalBtnText}>Open target</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnPrimary]}
                    onPress={saveAdminNotes}
                    disabled={updatingId === selected.id}
                  >
                    {updatingId === selected.id ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.modalBtnText}>Save notes</Text>
                    )}
                  </TouchableOpacity>
                </View>
                {reportHasRemovableContent(selected.target_type) ? (
                  <View style={styles.modalActionsRow}>
                    <TouchableOpacity
                      style={[styles.modalBtn, styles.modalBtnDanger]}
                      onPress={() => removeContent(selected)}
                      disabled={updatingId === selected.id}
                    >
                      <Text style={styles.modalBtnText}>Remove content</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                {subjectUserId(selected) ? (
                  <View style={styles.modalActionsRow}>
                    <TouchableOpacity
                      style={[styles.modalBtn, styles.modalBtnWarn]}
                      onPress={() => suspendSubject(selected, 7)}
                    >
                      <Text style={styles.modalBtnText}>Suspend 7d</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalBtn, styles.modalBtnDanger]}
                      onPress={() => suspendSubject(selected, null)}
                    >
                      <Text style={styles.modalBtnText}>Suspend</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalBtn, styles.modalBtnSuccess]}
                      onPress={() => restoreSubject(selected)}
                    >
                      <Text style={styles.modalBtnText}>Restore</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                <View style={styles.modalActionsRow}>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnInfo]}
                    onPress={() => setStatus(selected, 'reviewing', adminNotesDraft)}
                  >
                    <Text style={styles.modalBtnText}>Mark reviewing</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnSuccess]}
                    onPress={() => setStatus(selected, 'resolved', adminNotesDraft)}
                  >
                    <Text style={styles.modalBtnText}>Resolve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnMuted]}
                    onPress={() => setStatus(selected, 'dismissed', adminNotesDraft)}
                  >
                    <Text style={styles.modalBtnText}>Dismiss</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AdminColors.bg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: AdminColors.bg,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: AdminColors.borderMuted,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: AdminRadii.chip,
    backgroundColor: AdminColors.surfaceMuted,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  filterChipActive: {
    backgroundColor: AdminColors.accentSoft,
    borderColor: AdminColors.border,
  },
  filterChipText: {
    color: AdminColors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  filterChipTextActive: {
    color: AdminColors.accentStrong,
  },
  queueSummary: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  summaryItem: {
    flex: 1,
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  summaryLabel: {
    color: AdminColors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryValue: {
    color: AdminColors.text,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
    textTransform: 'capitalize',
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 48,
    gap: 12,
  },
  emptyText: {
    color: AdminColors.textMuted,
    fontSize: 15,
  },
  card: {
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.card,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: AdminColors.text,
    textTransform: 'uppercase',
  },
  dateText: {
    fontSize: 11,
    color: AdminColors.textFaint,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AdminColors.text,
    marginBottom: 6,
    textTransform: 'capitalize',
  },
  details: {
    fontSize: 14,
    color: AdminColors.textSecondary,
    marginBottom: 8,
    lineHeight: 20,
  },
  meta: {
    fontSize: 11,
    color: AdminColors.textFaint,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }),
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.70)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: AdminColors.surfaceRaised,
    borderRadius: AdminRadii.card,
    borderWidth: 1,
    borderColor: AdminColors.border,
    padding: 14,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: { color: AdminColors.text, fontSize: 17, fontWeight: '800' },
  modalMeta: { color: AdminColors.textMuted, fontSize: 12, marginBottom: 4 },
  modalDetails: { color: AdminColors.text, fontSize: 14, lineHeight: 20, marginVertical: 8 },
  notesLabel: {
    color: AdminColors.accentStrong,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontSize: 11,
    marginBottom: 6,
    marginTop: 8,
  },
  notesInput: {
    minHeight: 90,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    backgroundColor: AdminColors.bgDeep,
    color: AdminColors.text,
    padding: 10,
    textAlignVertical: 'top',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  modalBtn: {
    flex: 1,
    borderRadius: AdminRadii.control,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modalBtnPrimary: { backgroundColor: AdminColors.accent },
  modalBtnSecondary: { backgroundColor: 'rgba(255,255,255,0.1)' },
  modalBtnInfo: { backgroundColor: '#5ac8fa' },
  modalBtnSuccess: { backgroundColor: '#34C759' },
  modalBtnDanger: { backgroundColor: '#FF3B30' },
  modalBtnWarn: { backgroundColor: '#FF9500' },
  modalBtnMuted: { backgroundColor: 'rgba(255,255,255,0.16)' },
  modalBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
