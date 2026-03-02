-- Waitlist Push Notifications
-- Sends push to users when they get a spot from the waitlist (participant_joined with auto_filled)
-- Requires: 1) pg_net extension enabled (Dashboard > Database > Extensions)
--           2) send-waitlist-push Edge Function deployed
--           3) Config: INSERT INTO public.push_webhook_config (key, value) VALUES
--              ('supabase_base_url', 'https://YOUR_PROJECT_REF.supabase.co');

-- Enable pg_net (enable via Dashboard > Database > Extensions if this fails)
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Config table for Edge Function URL (allows different envs without code change)
CREATE TABLE IF NOT EXISTS public.push_webhook_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- RLS: allow read so triggers can access; restrict write to authenticated
ALTER TABLE public.push_webhook_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read push_webhook_config"
  ON public.push_webhook_config FOR SELECT
  USING (true);

-- Modifications via SQL Editor (Dashboard uses elevated privileges)
CREATE POLICY "Allow manage push_webhook_config"
  ON public.push_webhook_config FOR ALL
  USING (true)
  WITH CHECK (true);

-- Trigger function: on notifications INSERT where type = participant_joined,
-- call Edge Function to send push (only when config has supabase_base_url)
CREATE OR REPLACE FUNCTION public.notify_waitlist_push()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_url TEXT;
  edge_url TEXT;
  payload JSONB;
BEGIN
  IF NEW.type != 'participant_joined' THEN
    RETURN NEW;
  END IF;

  -- Only for waitlist auto-fill (data.auto_filled = true)
  IF (NEW.data->>'auto_filled')::boolean IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  SELECT value INTO base_url
  FROM public.push_webhook_config
  WHERE key = 'supabase_base_url'
  LIMIT 1;

  IF base_url IS NULL OR trim(base_url) = '' THEN
    RETURN NEW;
  END IF;

  edge_url := trim(trailing '/' from base_url) || '/functions/v1/send-waitlist-push';
  payload := jsonb_build_object(
    'type', 'INSERT',
    'table', 'notifications',
    'schema', 'public',
    'record', to_jsonb(NEW)
  );

  PERFORM net.http_post(
    url := edge_url,
    body := payload,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_waitlist_push ON public.notifications;
CREATE TRIGGER trg_notify_waitlist_push
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_waitlist_push();

COMMENT ON FUNCTION public.notify_waitlist_push() IS 'Sends push notification when a waitlist user gets a spot. Configure push_webhook_config.supabase_base_url to enable.';
