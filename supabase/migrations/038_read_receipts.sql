-- Read receipts: propagate "read" to sender's copy so they see "Seen"

-- 1) Update trigger: add original_id to recipient's data (links recipient row to sender row)
CREATE OR REPLACE FUNCTION notify_direct_message_recipient()
RETURNS TRIGGER AS $$
DECLARE
  sender_name TEXT;
BEGIN
  IF NEW.type = 'direct_message' AND NEW.data IS NOT NULL AND NEW.data->>'recipient_id' IS NOT NULL
     AND NEW.user_id = (NEW.data->>'sender_id')::UUID THEN
    SELECT name INTO sender_name FROM public.users WHERE id = (NEW.data->>'sender_id')::UUID;
    INSERT INTO public.notifications (user_id, type, title, message, data, read)
    VALUES (
      (NEW.data->>'recipient_id')::UUID,
      'direct_message',
      COALESCE(sender_name, 'Someone'),
      NEW.message,
      NEW.data || jsonb_build_object('original_id', NEW.id),
      FALSE
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2) Trigger: when recipient marks as read, update sender's copy with read_by_recipient_at
CREATE OR REPLACE FUNCTION propagate_read_receipt()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.type = 'direct_message'
     AND NEW.read = TRUE
     AND (OLD.read IS NULL OR OLD.read = FALSE)
     AND NEW.data ? 'original_id'
     AND NEW.data->>'original_id' IS NOT NULL THEN
    UPDATE public.notifications
    SET data = COALESCE(data, '{}'::jsonb) || jsonb_build_object(
      'read_by_recipient_at',
      to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
    WHERE id = (NEW.data->>'original_id')::UUID;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_notification_read_propagate_receipt ON public.notifications;
CREATE TRIGGER on_notification_read_propagate_receipt
  AFTER UPDATE ON public.notifications
  FOR EACH ROW
  WHEN (
    OLD.read IS DISTINCT FROM NEW.read
    AND NEW.type = 'direct_message'
    AND NEW.data ? 'original_id'
  )
  EXECUTE FUNCTION propagate_read_receipt();
