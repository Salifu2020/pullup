-- Direct message notifications: friendly title and message type preview

CREATE OR REPLACE FUNCTION notify_direct_message_recipient()
RETURNS TRIGGER AS $$
DECLARE
  sender_name TEXT;
  first_name TEXT;
  preview_msg TEXT;
BEGIN
  IF NEW.type = 'direct_message' AND NEW.data IS NOT NULL AND NEW.data->>'recipient_id' IS NOT NULL
     AND NEW.user_id = (NEW.data->>'sender_id')::UUID THEN
    SELECT name INTO sender_name FROM public.users WHERE id = (NEW.data->>'sender_id')::UUID;
    first_name := COALESCE(SPLIT_PART(TRIM(COALESCE(sender_name, 'Someone')), ' ', 1), 'Someone');

    -- Preview for notification center (stored in data; message keeps real content for chat)
    IF NEW.message LIKE '__VOICE__|%' THEN
      preview_msg := '🎤 Voice message';
    ELSIF NEW.message LIKE '__IMG__|%' THEN
      preview_msg := '📷 Photo';
    ELSE
      preview_msg := '💬 Message';
    END IF;

    INSERT INTO public.notifications (user_id, type, title, message, data, read)
    VALUES (
      (NEW.data->>'recipient_id')::UUID,
      'direct_message',
      first_name || ' sent you a message',
      NEW.message,
      NEW.data || jsonb_build_object('original_id', NEW.id, 'preview', preview_msg),
      FALSE
    );
    -- Mark as delivered on sender's copy (recipient now has the message)
    UPDATE public.notifications
    SET data = COALESCE(data, '{}'::jsonb) || jsonb_build_object(
      'delivered_at',
      to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix existing recipient rows that have preview in message instead of real content
UPDATE public.notifications r
SET
  message = s.message,
  data = COALESCE(r.data, '{}'::jsonb) || jsonb_build_object(
    'preview',
    CASE
      WHEN s.message LIKE '__VOICE__|%' THEN '🎤 Voice message'
      WHEN s.message LIKE '__IMG__|%' THEN '📷 Photo'
      ELSE '💬 Message'
    END
  )
FROM public.notifications s
WHERE r.type = 'direct_message'
  AND r.data->>'original_id' IS NOT NULL
  AND s.id = (r.data->>'original_id')::UUID
  AND r.message IN ('🎤 Voice message', '📷 Photo', '💬 Message');
