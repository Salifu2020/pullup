-- Message reactions for direct messages (stored in data.reactions on both sender/recipient copies)
-- data.reactions shape: { "👍": ["userId1","userId2"], "❤️": ["userId3"] }

CREATE OR REPLACE FUNCTION toggle_message_reaction(p_notification_id UUID, p_emoji TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_sender_id UUID;
  v_recipient_id UUID;
  v_sender_row_id UUID;
  v_recipient_row_id UUID;
  v_reactions JSONB;
  v_user_ids JSONB;
  v_new_ids JSONB;
  v_has_me BOOLEAN;
  v_allowed TEXT[] := ARRAY['👍','❤️','🏀','😂','🔥','💪'];
BEGIN
  IF p_emoji IS NULL OR p_emoji = '' OR NOT (p_emoji = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Invalid reaction emoji';
  END IF;

  SELECT id, user_id, type, data INTO v_row
  FROM public.notifications
  WHERE id = p_notification_id AND type = 'direct_message';

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;

  v_sender_id := (v_row.data->>'sender_id')::UUID;
  v_recipient_id := (v_row.data->>'recipient_id')::UUID;

  -- Caller must be in the conversation
  IF auth.uid() != v_sender_id AND auth.uid() != v_recipient_id THEN
    RAISE EXCEPTION 'Not authorized to react to this message';
  END IF;

  -- Resolve sender/recipient rows for this message pair.
  -- Sender copy has id = sender_row_id (no data.original_id), recipient copy has data.original_id = sender_row_id.
  IF v_row.user_id = v_sender_id THEN
    v_sender_row_id := v_row.id;
  ELSE
    v_sender_row_id := (v_row.data->>'original_id')::UUID;
  END IF;

  SELECT id INTO v_recipient_row_id
  FROM public.notifications
  WHERE type = 'direct_message'
    AND data->>'original_id' = v_sender_row_id::TEXT
  LIMIT 1;

  -- Read canonical reactions from sender copy (fallback to current row if missing)
  SELECT COALESCE(data->'reactions', '{}'::jsonb) INTO v_reactions
  FROM public.notifications
  WHERE id = v_sender_row_id;
  IF v_reactions IS NULL THEN
    v_reactions := COALESCE(v_row.data->'reactions', '{}'::jsonb);
  END IF;

  v_user_ids := COALESCE(v_reactions->p_emoji, '[]'::jsonb);

  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_user_ids) e
    WHERE e = auth.uid()::TEXT
  ) INTO v_has_me;

  IF v_has_me THEN
    -- remove me
    v_new_ids := COALESCE((
      SELECT jsonb_agg(e)
      FROM jsonb_array_elements_text(v_user_ids) e
      WHERE e != auth.uid()::TEXT
    ), '[]'::jsonb);
  ELSE
    -- add me
    v_new_ids := v_user_ids || jsonb_build_array(auth.uid()::TEXT);
  END IF;

  IF jsonb_array_length(v_new_ids) = 0 THEN
    v_reactions := v_reactions - p_emoji;
  ELSE
    v_reactions := v_reactions || jsonb_build_object(p_emoji, v_new_ids);
  END IF;

  UPDATE public.notifications
  SET data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('reactions', v_reactions)
  WHERE id IN (v_sender_row_id, v_recipient_row_id);
END;
$$;
