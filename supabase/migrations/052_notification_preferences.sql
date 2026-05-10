-- Per-user notification delivery preferences used by backend push and app UI.

CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  run_starting BOOLEAN NOT NULL DEFAULT TRUE,
  participant_joined BOOLEAN NOT NULL DEFAULT TRUE,
  run_cancelled BOOLEAN NOT NULL DEFAULT TRUE,
  check_in_success BOOLEAN NOT NULL DEFAULT TRUE,
  run_full BOOLEAN NOT NULL DEFAULT TRUE,
  almost_full BOOLEAN NOT NULL DEFAULT TRUE,
  comment_reply BOOLEAN NOT NULL DEFAULT TRUE,
  weather_alert BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own notification prefs" ON public.user_notification_preferences;
CREATE POLICY "Users read own notification prefs"
  ON public.user_notification_preferences FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own notification prefs" ON public.user_notification_preferences;
CREATE POLICY "Users insert own notification prefs"
  ON public.user_notification_preferences FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own notification prefs" ON public.user_notification_preferences;
CREATE POLICY "Users update own notification prefs"
  ON public.user_notification_preferences FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all notification prefs" ON public.user_notification_preferences;
CREATE POLICY "Admins read all notification prefs"
  ON public.user_notification_preferences FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.update_user_notification_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_notification_preferences_updated_at
  ON public.user_notification_preferences;
CREATE TRIGGER trg_user_notification_preferences_updated_at
  BEFORE UPDATE ON public.user_notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.update_user_notification_preferences_updated_at();
