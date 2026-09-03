-- Admin can remove reported comments/chat/DMs and suspend accounts.
-- Matches community guidelines copy (suspension) and closes the reports queue loop.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS suspended_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspend_reason TEXT;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_account_status_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_account_status_check
  CHECK (account_status IN ('active', 'suspended'));

ALTER TABLE public.run_comments
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.run_messages
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_account_status ON public.users (account_status)
  WHERE account_status = 'suspended';

CREATE OR REPLACE FUNCTION public.is_account_currently_suspended(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = p_user_id
      AND u.account_status = 'suspended'
      AND (u.suspended_until IS NULL OR u.suspended_until > timezone('utc', now()))
  );
$$;

REVOKE ALL ON FUNCTION public.is_account_currently_suspended(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_account_currently_suspended(UUID) TO authenticated;

-- Callers cannot clear their own suspension via profile update.
CREATE OR REPLACE FUNCTION public.protect_user_moderation_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()) THEN
    RETURN NEW;
  END IF;

  NEW.account_status := OLD.account_status;
  NEW.suspended_until := OLD.suspended_until;
  NEW.suspend_reason := OLD.suspend_reason;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_moderation_columns ON public.users;
CREATE TRIGGER trg_protect_user_moderation_columns
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_moderation_columns();

CREATE OR REPLACE FUNCTION public.reject_if_caller_suspended()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.is_account_currently_suspended(auth.uid()) THEN
    RAISE EXCEPTION 'Account is suspended';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reject_suspended_run_comments ON public.run_comments;
CREATE TRIGGER trg_reject_suspended_run_comments
  BEFORE INSERT ON public.run_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_if_caller_suspended();

DROP TRIGGER IF EXISTS trg_reject_suspended_run_messages ON public.run_messages;
CREATE TRIGGER trg_reject_suspended_run_messages
  BEFORE INSERT ON public.run_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_if_caller_suspended();

DROP TRIGGER IF EXISTS trg_reject_suspended_participants ON public.run_participants;
CREATE TRIGGER trg_reject_suspended_participants
  BEFORE INSERT ON public.run_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_if_caller_suspended();

DROP TRIGGER IF EXISTS trg_reject_suspended_notifications ON public.notifications;
CREATE TRIGGER trg_reject_suspended_notifications
  BEFORE INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_if_caller_suspended();

-- Authors cannot restore a moderator-removed comment.
CREATE OR REPLACE FUNCTION public.protect_removed_run_comments()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.removed_at IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()) THEN
    NEW.content := OLD.content;
    NEW.removed_at := OLD.removed_at;
    NEW.removed_by := OLD.removed_by;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_removed_run_comments ON public.run_comments;
CREATE TRIGGER trg_protect_removed_run_comments
  BEFORE UPDATE ON public.run_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_removed_run_comments();

CREATE OR REPLACE FUNCTION public.protect_removed_run_messages()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.removed_at IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()) THEN
    NEW.content := OLD.content;
    NEW.removed_at := OLD.removed_at;
    NEW.removed_by := OLD.removed_by;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_removed_run_messages ON public.run_messages;
CREATE TRIGGER trg_protect_removed_run_messages
  BEFORE UPDATE ON public.run_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_removed_run_messages();

DROP POLICY IF EXISTS "Admins can delete run comments" ON public.run_comments;
CREATE POLICY "Admins can delete run comments"
  ON public.run_comments FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admins can update run comments" ON public.run_comments;
CREATE POLICY "Admins can update run comments"
  ON public.run_comments FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admins can delete run messages" ON public.run_messages;
CREATE POLICY "Admins can delete run messages"
  ON public.run_messages FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admins can update run messages" ON public.run_messages;
CREATE POLICY "Admins can update run messages"
  ON public.run_messages FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.admin_remove_reported_content(
  p_target_type TEXT,
  p_target_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_sender UUID;
  v_original UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  IF p_target_type = 'run_comment' THEN
    UPDATE public.run_comments
    SET content = '[Removed by PullUp]',
        removed_at = timezone('utc', now()),
        removed_by = auth.uid()
    WHERE id = p_target_id AND removed_at IS NULL;
    IF NOT FOUND THEN
      IF EXISTS (SELECT 1 FROM public.run_comments WHERE id = p_target_id) THEN
        RETURN jsonb_build_object('ok', true, 'action', 'already_removed');
      END IF;
      RETURN jsonb_build_object('ok', false, 'error', 'Comment not found.');
    END IF;
    RETURN jsonb_build_object('ok', true, 'action', 'comment_removed');
  END IF;

  IF p_target_type = 'run_message' THEN
    UPDATE public.run_messages
    SET content = '[Removed by PullUp]',
        removed_at = timezone('utc', now()),
        removed_by = auth.uid()
    WHERE id = p_target_id AND removed_at IS NULL;
    IF NOT FOUND THEN
      IF EXISTS (SELECT 1 FROM public.run_messages WHERE id = p_target_id) THEN
        RETURN jsonb_build_object('ok', true, 'action', 'already_removed');
      END IF;
      RETURN jsonb_build_object('ok', false, 'error', 'Message not found.');
    END IF;
    RETURN jsonb_build_object('ok', true, 'action', 'run_message_removed');
  END IF;

  IF p_target_type = 'direct_message' THEN
    SELECT id, user_id, type, data INTO v_row
    FROM public.notifications
    WHERE id = p_target_id AND type = 'direct_message';

    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Message not found (already removed).');
    END IF;

    v_sender := (v_row.data->>'sender_id')::UUID;
    IF v_row.user_id = v_sender THEN
      v_original := v_row.id;
    ELSE
      v_original := NULLIF(v_row.data->>'original_id', '')::UUID;
    END IF;

    IF v_original IS NULL THEN
      DELETE FROM public.notifications WHERE id = v_row.id;
      RETURN jsonb_build_object('ok', true, 'action', 'direct_message_removed');
    END IF;

    DELETE FROM public.notifications
    WHERE type = 'direct_message'
      AND data->>'original_id' = v_original::TEXT;
    DELETE FROM public.notifications WHERE id = v_original;
    RETURN jsonb_build_object('ok', true, 'action', 'direct_message_removed');
  END IF;

  RETURN jsonb_build_object(
    'ok', false,
    'error',
    'This report type has no removable message. Suspend the account instead, or open the target.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_reported_content(TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_remove_reported_content(TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_account_status(
  p_user_id UUID,
  p_status TEXT,
  p_until TIMESTAMPTZ DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_status NOT IN ('active', 'suspended') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_status');
  END IF;
  IF p_user_id = auth.uid() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'cannot_moderate_self');
  END IF;
  IF EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'cannot_suspend_admin');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'user_not_found');
  END IF;

  IF p_status = 'active' THEN
    UPDATE public.users
    SET account_status = 'active',
        suspended_until = NULL,
        suspend_reason = NULL
    WHERE id = p_user_id;
  ELSE
    UPDATE public.users
    SET account_status = 'suspended',
        suspended_until = p_until,
        suspend_reason = NULLIF(trim(p_reason), '')
    WHERE id = p_user_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_account_status(UUID, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_account_status(UUID, TEXT, TIMESTAMPTZ, TEXT) TO authenticated;

COMMENT ON FUNCTION public.admin_remove_reported_content IS
  'Admin-only: redact run comments/chat or delete a reported DM pair.';
COMMENT ON FUNCTION public.admin_set_account_status IS
  'Admin-only: suspend or restore a player account.';
