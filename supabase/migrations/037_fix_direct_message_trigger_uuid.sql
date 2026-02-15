-- Fix: operator does not exist: uuid = text, and stack depth limit exceeded (trigger recursion)
-- 1) Cast sender_id to UUID when comparing
-- 2) Only create recipient copy when this row is the sender's copy (user_id = sender_id)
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
      NEW.data,
      FALSE
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
