-- Push coverage beyond waitlist auto-fill:
-- 1) friend_hosted_run in-app + push when a friend hosts near you
-- 2) enqueue_run_starting_notifications() (+ optional pg_cron) for remote run-starting push
-- 3) Broaden notify_waitlist_push → multi-type notification push trigger

-- ---------------------------------------------------------------------------
-- 1) Notification type + preference
-- ---------------------------------------------------------------------------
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
    'direct_message',
    'weather_alert',
    'payment_failed',
    'payment_refunded',
    'payment_disputed',
    'friend_hosted_run'
  ));

ALTER TABLE public.user_notification_preferences
  ADD COLUMN IF NOT EXISTS friend_hosted_run BOOLEAN NOT NULL DEFAULT TRUE;

-- ---------------------------------------------------------------------------
-- 2) Friend hosted nearby → insert notifications for eligible friends
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.miles_between_coords(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN NULL
    ELSE (
      3958.8 * acos(
        LEAST(1.0, GREATEST(-1.0,
          cos(radians(lat1)) * cos(radians(lat2)) *
          cos(radians(lon2) - radians(lon1)) +
          sin(radians(lat1)) * sin(radians(lat2))
        ))
      )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.notify_friends_on_run_hosted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  host_name TEXT;
  facility_name TEXT;
  facility_lat DOUBLE PRECISION;
  facility_lon DOUBLE PRECISION;
  nearby_miles CONSTANT DOUBLE PRECISION := 15;
BEGIN
  IF NEW.status IS DISTINCT FROM 'active' THEN
    RETURN NEW;
  END IF;
  IF NEW.created_by IS NULL OR NEW.facility_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT u.name INTO host_name FROM public.users u WHERE u.id = NEW.created_by;
  SELECT f.name, f.latitude, f.longitude
  INTO facility_name, facility_lat, facility_lon
  FROM public.facilities f
  WHERE f.id = NEW.facility_id;

  INSERT INTO public.notifications (user_id, type, title, message, data)
  SELECT
    friend.id,
    'friend_hosted_run',
    'Friend hosted nearby',
    COALESCE(host_name, 'A friend') || ' hosted ' || COALESCE(NEW.format, 'a run') ||
      ' at ' || COALESCE(facility_name, 'a court nearby'),
    jsonb_build_object(
      'run_id', NEW.id,
      'facility_id', NEW.facility_id,
      'facility_name', facility_name,
      'host_id', NEW.created_by,
      'host_name', host_name
    )
  FROM (
    -- Accepted friends of the host (either direction)
    SELECT CASE
      WHEN uc.user_id = NEW.created_by THEN uc.friend_id
      ELSE uc.user_id
    END AS id
    FROM public.user_connections uc
    WHERE uc.status = 'accepted'
      AND (uc.user_id = NEW.created_by OR uc.friend_id = NEW.created_by)
  ) friend
  WHERE friend.id IS DISTINCT FROM NEW.created_by
    AND (
      -- Favorited this facility
      EXISTS (
        SELECT 1 FROM public.facility_favorites ff
        WHERE ff.user_id = friend.id AND ff.facility_id = NEW.facility_id
      )
      -- Or has a favorited facility within nearby_miles
      OR EXISTS (
        SELECT 1
        FROM public.facility_favorites ff
        JOIN public.facilities fav ON fav.id = ff.facility_id
        WHERE ff.user_id = friend.id
          AND public.miles_between_coords(
            facility_lat, facility_lon, fav.latitude, fav.longitude
          ) <= nearby_miles
      )
      -- Or played at this facility before
      OR EXISTS (
        SELECT 1
        FROM public.run_participants rp
        JOIN public.runs r ON r.id = rp.run_id
        WHERE rp.user_id = friend.id
          AND r.facility_id = NEW.facility_id
      )
      -- Or no location signal yet (no favorites) — still alert friends
      OR NOT EXISTS (
        SELECT 1 FROM public.facility_favorites ff WHERE ff.user_id = friend.id
      )
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_friends_on_run_hosted ON public.runs;
CREATE TRIGGER trg_notify_friends_on_run_hosted
  AFTER INSERT ON public.runs
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_friends_on_run_hosted();

COMMENT ON FUNCTION public.notify_friends_on_run_hosted() IS
  'Notifies accepted friends when a host creates a run near them (favorites / past play / no favorites yet).';

-- ---------------------------------------------------------------------------
-- 3) Server-side run starting enqueue (for remote push)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enqueue_run_starting_notifications(
  p_within_minutes INTEGER DEFAULT 30
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count INTEGER := 0;
  window_minutes INTEGER;
BEGIN
  window_minutes := GREATEST(5, LEAST(COALESCE(p_within_minutes, 30), 120));

  WITH eligible AS (
    SELECT
      rp.user_id,
      r.id AS run_id,
      r.format,
      r.start_time,
      f.name AS facility_name
    FROM public.runs r
    JOIN public.run_participants rp ON rp.run_id = r.id
    LEFT JOIN public.facilities f ON f.id = r.facility_id
    WHERE r.status IN ('active', 'in_progress')
      AND r.start_time > timezone('utc', now())
      AND r.start_time <= timezone('utc', now()) + make_interval(mins => window_minutes)
      AND NOT EXISTS (
        SELECT 1
        FROM public.notifications n
        WHERE n.user_id = rp.user_id
          AND n.type = 'run_starting'
          AND n.data->>'run_id' = r.id::text
          AND n.created_at > timezone('utc', now()) - interval '12 hours'
      )
  ),
  inserted AS (
    INSERT INTO public.notifications (user_id, type, title, message, data)
    SELECT
      e.user_id,
      'run_starting',
      'Run starting soon',
      COALESCE(e.facility_name, 'Your run') || ' — ' || COALESCE(e.format, 'game') || ' starts soon',
      jsonb_build_object(
        'run_id', e.run_id,
        'facility_name', e.facility_name,
        'start_time', e.start_time,
        'source', 'server_enqueue'
      )
    FROM eligible e
    RETURNING 1
  )
  SELECT COUNT(*)::INTEGER INTO inserted_count FROM inserted;

  RETURN COALESCE(inserted_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_run_starting_notifications(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_run_starting_notifications(INTEGER) TO service_role;

COMMENT ON FUNCTION public.enqueue_run_starting_notifications(INTEGER) IS
  'Inserts run_starting notifications for participants of runs starting within N minutes (deduped). Intended for pg_cron or Edge cron.';

-- Optional cron (ignore if extension unavailable)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron not available: %', SQLERRM;
END;
$$;

DO $$
BEGIN
  PERFORM cron.unschedule('pullup_enqueue_run_starting');
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END;
$$;

DO $$
BEGIN
  PERFORM cron.schedule(
    'pullup_enqueue_run_starting',
    '*/5 * * * *',
    $cron$SELECT public.enqueue_run_starting_notifications(30);$cron$
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Could not schedule pullup_enqueue_run_starting: %', SQLERRM;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4) Broaden push trigger beyond waitlist auto-fill
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_waitlist_push()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_url TEXT;
  edge_url TEXT;
  secret_val TEXT;
  payload JSONB;
  hdrs JSONB;
  should_push BOOLEAN := FALSE;
BEGIN
  IF NEW.type = 'participant_joined' AND (NEW.data->>'auto_filled')::boolean IS TRUE THEN
    should_push := TRUE;
  ELSIF NEW.type IN ('run_starting', 'friend_hosted_run') THEN
    should_push := TRUE;
  END IF;

  IF NOT should_push THEN
    RETURN NEW;
  END IF;

  SELECT value INTO base_url
  FROM public.push_webhook_config
  WHERE key = 'supabase_base_url'
  LIMIT 1;

  SELECT value INTO secret_val
  FROM public.push_webhook_config
  WHERE key = 'waitlist_push_secret'
  LIMIT 1;

  IF base_url IS NULL OR trim(base_url) = '' THEN
    RETURN NEW;
  END IF;
  IF secret_val IS NULL OR trim(secret_val) = '' THEN
    RETURN NEW;
  END IF;

  edge_url := trim(trailing '/' from base_url) || '/functions/v1/send-waitlist-push';
  payload := jsonb_build_object(
    'type', 'INSERT',
    'table', 'notifications',
    'schema', 'public',
    'record', to_jsonb(NEW)
  );
  hdrs := jsonb_build_object(
    'Content-Type', 'application/json',
    'x-waitlist-push-secret', trim(secret_val)
  );

  PERFORM net.http_post(
    url := edge_url,
    body := payload,
    headers := hdrs,
    timeout_milliseconds := 5000
  );

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.notify_waitlist_push() IS
  'Push via Edge Function for waitlist auto-fill, run_starting, and friend_hosted_run. Requires push_webhook_config + WAITLIST_PUSH_SECRET.';
