-- Lock down world-writable config/audit surfaces and require a shared secret
-- for waitlist push (pg_net → Edge Function).

-- 1) push_webhook_config: default-deny for anon/authenticated.
--    SECURITY DEFINER triggers still read as the function owner.
DROP POLICY IF EXISTS "Allow read push_webhook_config" ON public.push_webhook_config;
DROP POLICY IF EXISTS "Allow manage push_webhook_config" ON public.push_webhook_config;

REVOKE ALL ON TABLE public.push_webhook_config FROM PUBLIC;
REVOKE ALL ON TABLE public.push_webhook_config FROM anon;
REVOKE ALL ON TABLE public.push_webhook_config FROM authenticated;

-- 2) security_audit_log: stop WITH CHECK (true) inserts. Clients log via RPC,
--    which forces user_id = auth.uid().
DROP POLICY IF EXISTS "System can insert audit logs" ON public.security_audit_log;

CREATE OR REPLACE FUNCTION public.insert_own_security_audit_log(
  p_event_type TEXT,
  p_action TEXT,
  p_status TEXT DEFAULT 'success',
  p_resource_type TEXT DEFAULT NULL,
  p_resource_id UUID DEFAULT NULL,
  p_details JSONB DEFAULT NULL,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  IF p_event_type IS NULL OR length(trim(p_event_type)) = 0 THEN
    RETURN;
  END IF;
  IF p_action IS NULL OR length(trim(p_action)) = 0 THEN
    RETURN;
  END IF;

  INSERT INTO public.security_audit_log (
    event_type,
    user_id,
    ip_address,
    user_agent,
    resource_type,
    resource_id,
    action,
    status,
    details
  ) VALUES (
    left(trim(p_event_type), 100),
    auth.uid(),
    left(NULLIF(trim(p_ip_address), ''), 45),
    NULLIF(p_user_agent, ''),
    left(NULLIF(trim(p_resource_type), ''), 100),
    p_resource_id,
    left(trim(p_action), 50),
    COALESCE(NULLIF(left(trim(p_status), 20), ''), 'success'),
    p_details
  );
END;
$$;

REVOKE ALL ON FUNCTION public.insert_own_security_audit_log(TEXT, TEXT, TEXT, TEXT, UUID, JSONB, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.insert_own_security_audit_log(TEXT, TEXT, TEXT, TEXT, UUID, JSONB, TEXT, TEXT) TO authenticated;

-- 3) Waitlist push: send x-waitlist-push-secret from config; skip if unset.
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
BEGIN
  IF NEW.type != 'participant_joined' THEN
    RETURN NEW;
  END IF;

  IF (NEW.data->>'auto_filled')::boolean IS NOT TRUE THEN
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
  'Waitlist auto-fill push. Requires push_webhook_config.supabase_base_url and waitlist_push_secret, plus Edge Function secret WAITLIST_PUSH_SECRET.';
