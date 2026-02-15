-- RPC functions to bypass PostgREST schema cache issue with conversations/direct_messages tables

-- Get or create a conversation between two users
CREATE OR REPLACE FUNCTION get_or_create_conversation(p_user_a UUID, p_user_b UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_a UUID;
  v_b UUID;
  v_conv JSON;
BEGIN
  -- Canonical ordering
  IF p_user_a < p_user_b THEN
    v_a := p_user_a; v_b := p_user_b;
  ELSE
    v_a := p_user_b; v_b := p_user_a;
  END IF;

  -- Try to find existing
  SELECT row_to_json(c) INTO v_conv
  FROM public.conversations c
  WHERE c.user_a = v_a AND c.user_b = v_b;

  IF v_conv IS NOT NULL THEN
    RETURN v_conv;
  END IF;

  -- Create new
  INSERT INTO public.conversations (user_a, user_b)
  VALUES (v_a, v_b)
  RETURNING row_to_json(conversations.*) INTO v_conv;

  RETURN v_conv;
END;
$$;

-- Get all conversations for a user with other_user, last_message, unread_count
CREATE OR REPLACE FUNCTION get_conversations(p_user_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result JSON;
BEGIN
  SELECT json_agg(conv_data ORDER BY conv_data.last_message_at DESC)
  INTO v_result
  FROM (
    SELECT
      c.id,
      c.user_a,
      c.user_b,
      c.last_message_at,
      c.created_at,
      -- Other user info
      (
        SELECT row_to_json(u)
        FROM (
          SELECT id, name, email, avatar_url, skill_level
          FROM public.users
          WHERE id = CASE WHEN c.user_a = p_user_id THEN c.user_b ELSE c.user_a END
        ) u
      ) AS other_user,
      -- Last message
      (
        SELECT row_to_json(m)
        FROM (
          SELECT id, conversation_id, sender_id, content, read_at, created_at
          FROM public.direct_messages
          WHERE conversation_id = c.id
          ORDER BY created_at DESC
          LIMIT 1
        ) m
      ) AS last_message,
      -- Unread count
      (
        SELECT COUNT(*)
        FROM public.direct_messages
        WHERE conversation_id = c.id
          AND sender_id != p_user_id
          AND read_at IS NULL
      )::int AS unread_count
    FROM public.conversations c
    WHERE c.user_a = p_user_id OR c.user_b = p_user_id
  ) conv_data;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- Get messages for a conversation
CREATE OR REPLACE FUNCTION get_messages(p_conversation_id UUID, p_limit INT DEFAULT 50, p_before TIMESTAMPTZ DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result JSON;
BEGIN
  SELECT json_agg(msg ORDER BY msg.created_at ASC)
  INTO v_result
  FROM (
    SELECT
      dm.id,
      dm.conversation_id,
      dm.sender_id,
      dm.content,
      dm.read_at,
      dm.created_at,
      (
        SELECT row_to_json(s)
        FROM (
          SELECT id, name, avatar_url
          FROM public.users
          WHERE id = dm.sender_id
        ) s
      ) AS sender
    FROM public.direct_messages dm
    WHERE dm.conversation_id = p_conversation_id
      AND (p_before IS NULL OR dm.created_at < p_before)
    ORDER BY dm.created_at DESC
    LIMIT p_limit
  ) msg;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- Send a message
CREATE OR REPLACE FUNCTION send_message(p_conversation_id UUID, p_sender_id UUID, p_content TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result JSON;
BEGIN
  INSERT INTO public.direct_messages (conversation_id, sender_id, content)
  VALUES (p_conversation_id, p_sender_id, trim(p_content))
  RETURNING row_to_json(direct_messages.*) INTO v_result;

  -- Update conversation last_message_at
  UPDATE public.conversations
  SET last_message_at = NOW()
  WHERE id = p_conversation_id;

  -- Re-fetch with sender info
  SELECT row_to_json(msg) INTO v_result
  FROM (
    SELECT
      dm.id, dm.conversation_id, dm.sender_id, dm.content, dm.read_at, dm.created_at,
      (SELECT row_to_json(s) FROM (SELECT id, name, avatar_url FROM public.users WHERE id = dm.sender_id) s) AS sender
    FROM public.direct_messages dm
    WHERE dm.id = (v_result->>'id')::UUID
  ) msg;

  RETURN v_result;
END;
$$;

-- Mark messages as read
CREATE OR REPLACE FUNCTION mark_messages_read(p_conversation_id UUID, p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.direct_messages
  SET read_at = NOW()
  WHERE conversation_id = p_conversation_id
    AND sender_id != p_user_id
    AND read_at IS NULL;
END;
$$;

-- Delete a message
CREATE OR REPLACE FUNCTION delete_message(p_message_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.direct_messages WHERE id = p_message_id;
END;
$$;

-- Delete a conversation (cascade deletes messages)
CREATE OR REPLACE FUNCTION delete_conversation(p_conversation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.conversations WHERE id = p_conversation_id;
END;
$$;

-- Get total unread count
CREATE OR REPLACE FUNCTION get_total_unread_count(p_user_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count INT;
BEGIN
  SELECT COUNT(*)::int INTO v_count
  FROM public.direct_messages dm
  INNER JOIN public.conversations c ON c.id = dm.conversation_id
  WHERE (c.user_a = p_user_id OR c.user_b = p_user_id)
    AND dm.sender_id != p_user_id
    AND dm.read_at IS NULL;

  RETURN COALESCE(v_count, 0);
END;
$$;
