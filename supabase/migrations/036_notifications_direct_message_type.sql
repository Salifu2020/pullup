-- Add direct_message type to notifications for option 6: piggyback on visible table
-- Model: Each message creates 2 notifications - sender inserts their copy, trigger creates recipient's copy
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check CHECK (type IN (
    'run_starting',
    'participant_joined',
    'run_cancelled',
    'check_in_success',
    'run_full',
    'almost_full',
    'comment_reply',
    'direct_message'
  ));

CREATE INDEX IF NOT EXISTS idx_notifications_direct_message
  ON public.notifications(user_id, created_at DESC)
  WHERE type = 'direct_message';

-- Trigger: when sender inserts their direct_message copy, auto-insert recipient's copy
CREATE OR REPLACE FUNCTION notify_direct_message_recipient()
RETURNS TRIGGER AS $$
DECLARE
  sender_name TEXT;
BEGIN
  -- Only create recipient copy when this row is the sender's copy (avoid recursion)
  IF NEW.type = 'direct_message' AND NEW.data IS NOT NULL AND NEW.data->>'recipient_id' IS NOT NULL
     AND NEW.user_id = (NEW.data->>'sender_id')::UUID THEN
    SELECT name INTO sender_name FROM public.users WHERE id = (NEW.data->>'sender_id')::UUID;
    INSERT INTO public.notifications (user_id, type, title, message, data, read)
    VALUES (
      (NEW.data->>'recipient_id')::UUID,
      'direct_message',
      COALESCE(sender_name, 'Someone'),
      NEW.message,
      NEW.data,
      FALSE
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_direct_message_insert ON public.notifications;
CREATE TRIGGER on_direct_message_insert
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION notify_direct_message_recipient();
