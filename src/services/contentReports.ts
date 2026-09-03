import { supabase } from './supabase';
import { trackEvent } from './analytics';

export type ContentReportTargetType =
  | 'user'
  | 'run'
  | 'run_comment'
  | 'facility'
  | 'direct_message'
  | 'other'
  | 'run_message'
  | 'in_app_notification';

export type ContentReportCategory =
  | 'harassment'
  | 'spam'
  | 'violence'
  | 'inappropriate_content'
  | 'fraud'
  | 'misleading_run'
  | 'other';

export type ContentReportStatus =
  | 'pending'
  | 'reviewing'
  | 'resolved'
  | 'dismissed';

export interface ContentReportRow {
  id: string;
  reporter_id: string;
  target_type: ContentReportTargetType;
  target_id: string;
  subject_user_id: string | null;
  category: ContentReportCategory;
  details: string | null;
  status: ContentReportStatus;
  admin_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export const REPORT_CATEGORY_OPTIONS: {
  value: ContentReportCategory;
  label: string;
}[] = [
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'spam', label: 'Spam or scams' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'fraud', label: 'Fraud or deception' },
  { value: 'misleading_run', label: 'Misleading or unsafe run' },
  { value: 'other', label: 'Other' },
];

export interface SubmitContentReportParams {
  targetType: ContentReportTargetType;
  targetId: string;
  category: ContentReportCategory;
  details?: string;
  /** Primary account tied to the issue (e.g. reported user, run host). */
  subjectUserId?: string | null;
}

/**
 * Submit a moderation report. Requires authenticated user (reporter).
 */
export async function submitContentReport(
  params: SubmitContentReportParams
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { ok: false, error: 'You must be signed in to submit a report.' };
  }

  if (params.targetType === 'user' && params.targetId === user.id) {
    return { ok: false, error: 'You cannot report your own profile.' };
  }

  const trimmed = params.details?.trim() || null;

  const { data, error } = await supabase
    .from('content_reports')
    .insert({
      reporter_id: user.id,
      target_type: params.targetType,
      target_id: params.targetId,
      subject_user_id: params.subjectUserId ?? null,
      category: params.category,
      details: trimmed,
    })
    .select('id')
    .single();

  if (error) {
    console.error('submitContentReport', error);
    return {
      ok: false,
      error: error.message || 'Could not submit report. Please try again.',
    };
  }

  trackEvent('content_report_submitted', {
    target_type: params.targetType,
    category: params.category,
  });

  return { ok: true, id: data.id };
}

export async function fetchPendingReportCount(): Promise<number> {
  const { count, error } = await supabase
    .from('content_reports')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');

  if (error) return 0;
  return count ?? 0;
}

export async function fetchReportsForAdmin(options?: {
  status?: ContentReportStatus | 'all';
  limit?: number;
}): Promise<ContentReportRow[]> {
  const limit = Math.min(100, Math.max(1, options?.limit ?? 50));
  let q = supabase
    .from('content_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (options?.status && options.status !== 'all') {
    q = q.eq('status', options.status);
  }

  const { data, error } = await q;
  if (error) {
    console.error('fetchReportsForAdmin', error);
    return [];
  }
  return (data || []) as ContentReportRow[];
}

export async function updateReportStatusAdmin(params: {
  reportId: string;
  status: ContentReportStatus;
  adminNotes?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { ok: false, error: 'Not signed in.' };
  }

  const patch: Record<string, unknown> = { status: params.status };

  if (params.adminNotes !== undefined) {
    patch.admin_notes = params.adminNotes.trim() || null;
  }

  if (params.status === 'resolved' || params.status === 'dismissed') {
    patch.resolved_by = user.id;
    patch.resolved_at = new Date().toISOString();
  } else {
    patch.resolved_by = null;
    patch.resolved_at = null;
  }

  const { error } = await supabase
    .from('content_reports')
    .update(patch)
    .eq('id', params.reportId);

  if (error) {
    console.error('updateReportStatusAdmin', error);
    return { ok: false, error: error.message || 'Update failed.' };
  }

  return { ok: true };
}

/** Deep-link instruction for admin moderation (from `admin_resolve_content_report_target` RPC). */
export type AdminReportOpenInstruction =
  | { kind: 'run_details'; runId: string }
  | { kind: 'run_chat'; runId: string }
  | { kind: 'player'; userId: string }
  | { kind: 'facility'; facilityId: string }
  | { kind: 'messages'; conversationId: string }
  | { kind: 'notifications_inbox' };

type RpcResolvePayload = {
  ok?: boolean;
  error?: string;
  screen?: string;
  run_id?: string;
  user_id?: string;
  facility_id?: string;
  conversation_id?: string;
};

function parseAdminResolvePayload(raw: unknown): AdminReportOpenInstruction | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as RpcResolvePayload;
  if (!o.ok || !o.screen) return null;
  switch (o.screen) {
    case 'run_details':
      return o.run_id ? { kind: 'run_details', runId: o.run_id } : null;
    case 'run_chat':
      return o.run_id ? { kind: 'run_chat', runId: o.run_id } : null;
    case 'player':
      return o.user_id ? { kind: 'player', userId: o.user_id } : null;
    case 'facility':
      return o.facility_id ? { kind: 'facility', facilityId: o.facility_id } : null;
    case 'messages':
      return o.conversation_id ? { kind: 'messages', conversationId: o.conversation_id } : null;
    case 'notifications_inbox':
      return { kind: 'notifications_inbox' };
    default:
      return null;
  }
}

/**
 * Resolve where to navigate for a report row (admin-only RPC; returns error if not admin or unknown).
 */
export async function resolveContentReportTargetForAdmin(
  targetType: ContentReportTargetType,
  targetId: string
): Promise<{ ok: true; instruction: AdminReportOpenInstruction } | { ok: false; error: string }> {
  const { data, error } = await supabase.rpc('admin_resolve_content_report_target', {
    p_target_type: targetType,
    p_target_id: targetId,
  });

  if (error) {
    console.error('resolveContentReportTargetForAdmin', error);
    return {
      ok: false,
      error: error.message || 'Could not resolve target. Apply migration 054 if this is a new install.',
    };
  }

  const raw = data as RpcResolvePayload | null;
  if (raw && raw.ok === false && raw.error) {
    const human: Record<string, string> = {
      not_authenticated: 'You must be signed in.',
      forbidden: 'Admin access required.',
    };
    return { ok: false, error: human[raw.error] || String(raw.error) };
  }

  const instruction = parseAdminResolvePayload(raw);
  if (!instruction) {
    return { ok: false, error: 'Could not parse server response for this target.' };
  }

  return { ok: true, instruction };
}

export function reportHasRemovableContent(targetType: ContentReportTargetType): boolean {
  return (
    targetType === 'run_comment' ||
    targetType === 'run_message' ||
    targetType === 'direct_message'
  );
}

export async function adminRemoveReportedContent(
  targetType: ContentReportTargetType,
  targetId: string
): Promise<{ ok: true; action?: string } | { ok: false; error: string }> {
  const { data, error } = await supabase.rpc('admin_remove_reported_content', {
    p_target_type: targetType,
    p_target_id: targetId,
  });

  if (error) {
    console.error('adminRemoveReportedContent', error);
    return { ok: false, error: error.message || 'Could not remove content.' };
  }

  const raw = data as { ok?: boolean; error?: string; action?: string } | null;
  if (!raw?.ok) {
    return { ok: false, error: raw?.error || 'Could not remove content.' };
  }
  return { ok: true, action: raw.action };
}

export async function adminSetAccountStatus(params: {
  userId: string;
  status: 'active' | 'suspended';
  until?: string | null;
  reason?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase.rpc('admin_set_account_status', {
    p_user_id: params.userId,
    p_status: params.status,
    p_until: params.until ?? null,
    p_reason: params.reason ?? null,
  });

  if (error) {
    console.error('adminSetAccountStatus', error);
    return { ok: false, error: error.message || 'Could not update account.' };
  }

  const raw = data as { ok?: boolean; error?: string } | null;
  if (!raw?.ok) {
    const human: Record<string, string> = {
      not_authenticated: 'You must be signed in.',
      forbidden: 'Admin access required.',
      cannot_moderate_self: 'You cannot suspend your own account.',
      cannot_suspend_admin: 'Admin accounts cannot be suspended here.',
      user_not_found: 'User not found.',
      invalid_status: 'Invalid account status.',
    };
    return { ok: false, error: human[raw?.error || ''] || raw?.error || 'Update failed.' };
  }
  return { ok: true };
}
