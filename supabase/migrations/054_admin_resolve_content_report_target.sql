-- Let admins open moderation targets from the app without widening whole-table SELECT policies.
-- SECURITY DEFINER: verifies caller is in public.admins before reading related rows.

CREATE OR REPLACE FUNCTION public.admin_resolve_content_report_target(
  p_target_type text,
  p_target_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run_id uuid;
  v_conv text;
  ntype text;
  ndata jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  IF p_target_type = 'run' THEN
    RETURN jsonb_build_object('ok', true, 'screen', 'run_details', 'run_id', p_target_id::text);
  END IF;

  IF p_target_type = 'user' THEN
    RETURN jsonb_build_object('ok', true, 'screen', 'player', 'user_id', p_target_id::text);
  END IF;

  IF p_target_type = 'facility' THEN
    RETURN jsonb_build_object('ok', true, 'screen', 'facility', 'facility_id', p_target_id::text);
  END IF;

  IF p_target_type = 'run_message' THEN
    SELECT rm.run_id INTO v_run_id FROM public.run_messages rm WHERE rm.id = p_target_id;
    IF v_run_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Message not found (deleted or invalid id).');
    END IF;
    RETURN jsonb_build_object('ok', true, 'screen', 'run_chat', 'run_id', v_run_id::text);
  END IF;

  IF p_target_type = 'run_comment' THEN
    SELECT rc.run_id INTO v_run_id FROM public.run_comments rc WHERE rc.id = p_target_id;
    IF v_run_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Comment not found (deleted or invalid id).');
    END IF;
    RETURN jsonb_build_object('ok', true, 'screen', 'run_details', 'run_id', v_run_id::text);
  END IF;

  IF p_target_type = 'direct_message' THEN
    SELECT n.data->>'conversation_key' INTO v_conv
    FROM public.notifications n
    WHERE n.id = p_target_id AND n.type = 'direct_message'
    LIMIT 1;
    IF v_conv IS NOT NULL AND length(trim(v_conv)) > 0 THEN
      RETURN jsonb_build_object('ok', true, 'screen', 'messages', 'conversation_id', v_conv);
    END IF;
    RETURN jsonb_build_object(
      'ok', false,
      'error',
      'Could not find this DM (notification missing or not a direct_message row).'
    );
  END IF;

  IF p_target_type = 'in_app_notification' THEN
    SELECT n.type, n.data INTO ntype, ndata FROM public.notifications n WHERE n.id = p_target_id;
    IF ntype IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Notification not found.');
    END IF;

    IF (ndata->>'run_id') IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'screen', 'run_details', 'run_id', ndata->>'run_id');
    END IF;

    IF (ndata->>'facility_id') IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'screen', 'facility', 'facility_id', ndata->>'facility_id');
    END IF;

    IF (ndata->>'comment_id') IS NOT NULL THEN
      SELECT rc.run_id INTO v_run_id
      FROM public.run_comments rc
      WHERE rc.id = (ndata->>'comment_id')::uuid;
      IF v_run_id IS NOT NULL THEN
        RETURN jsonb_build_object('ok', true, 'screen', 'run_details', 'run_id', v_run_id::text);
      END IF;
    END IF;

    IF (ndata->>'participant_id') IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'screen', 'player', 'user_id', ndata->>'participant_id');
    END IF;

    IF ntype = 'direct_message' AND (ndata->>'conversation_key') IS NOT NULL THEN
      RETURN jsonb_build_object(
        'ok', true,
        'screen', 'messages',
        'conversation_id', ndata->>'conversation_key'
      );
    END IF;

    RETURN jsonb_build_object('ok', true, 'screen', 'notifications_inbox');
  END IF;

  RETURN jsonb_build_object(
    'ok', false,
    'error',
    'No in-app route for this report type. Use Supabase or support tools for raw ids.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_resolve_content_report_target(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_resolve_content_report_target(text, uuid) TO authenticated;

COMMENT ON FUNCTION public.admin_resolve_content_report_target IS
  'Returns a screen + ids so admin app can deep-link into reported content; caller must be in public.admins.';
