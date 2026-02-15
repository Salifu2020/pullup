-- Delivery states: add delivered_at when recipient copy is created (message reached recipient's inbox)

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
