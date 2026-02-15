-- Unsend and Edit for direct messages (notifications-based)

-- 1) Allow users to delete their own notification rows
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'notifications' AND policyname = 'Users can delete own notifications'
  ) THEN
    CREATE POLICY "Users can delete own notifications"
      ON public.notifications FOR DELETE
      USING (auth.uid() = user_id);
  END IF;
END $$;

-- 2) Unsend: delete both sender and recipient copies (only sender can call)
CREATE OR REPLACE FUNCTION unsend_direct_message(p_notification_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_sender_id UUID;
BEGIN
  -- Fetch the notification (must be sender's copy)
  SELECT id, user_id, type, data INTO v_row
  FROM public.notifications
  WHERE id = p_notification_id AND type = 'direct_message';

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;

  v_sender_id := (v_row.data->>'sender_id')::UUID;

  -- Caller must be the sender
  IF auth.uid() != v_sender_id THEN
    RAISE EXCEPTION 'Only the sender can unsend this message';
  END IF;

  -- Must be sender's copy (user_id = sender_id)
  IF v_row.user_id != v_sender_id THEN
    RAISE EXCEPTION 'Invalid message';
  END IF;

  -- Delete recipient's copy (where original_id points to sender's row)
  DELETE FROM public.notifications
  WHERE type = 'direct_message'
    AND data->>'original_id' = p_notification_id::TEXT;

  -- Delete sender's copy
  DELETE FROM public.notifications WHERE id = p_notification_id;
END;
$$;

-- 3) Edit: update both copies (only sender can call, text messages only)
CREATE OR REPLACE FUNCTION edit_direct_message(p_notification_id UUID, p_new_content TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_sender_id UUID;
  v_edited_at TEXT;
BEGIN
  v_edited_at := to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  SELECT id, user_id, type, data INTO v_row
  FROM public.notifications
  WHERE id = p_notification_id AND type = 'direct_message';

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;

  v_sender_id := (v_row.data->>'sender_id')::UUID;

  IF auth.uid() != v_sender_id THEN
    RAISE EXCEPTION 'Only the sender can edit this message';
  END IF;

  IF v_row.user_id != v_sender_id THEN
    RAISE EXCEPTION 'Invalid message';
  END IF;

  -- Skip edit for media (images, voice)
  IF v_row.message LIKE '__IMG__|%' OR v_row.message LIKE '__VOICE__|%' THEN
    RAISE EXCEPTION 'Cannot edit media messages';
  END IF;

  -- Update sender's copy
  UPDATE public.notifications
  SET message = trim(p_new_content),
      data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('edited_at', v_edited_at)
  WHERE id = p_notification_id;

  -- Update recipient's copy
  UPDATE public.notifications
  SET message = trim(p_new_content),
      data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('edited_at', v_edited_at)
  WHERE type = 'direct_message'
    AND data->>'original_id' = p_notification_id::TEXT;
END;
$$;
