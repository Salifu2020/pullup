-- Run Reminders preferences (per-user)
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS reminder_minutes INTEGER[] DEFAULT '{15}'::INTEGER[];

-- Validate reminder_minutes with a trigger (CHECK constraints cannot use subqueries like unnest())
CREATE OR REPLACE FUNCTION public.validate_user_reminder_minutes()
RETURNS TRIGGER AS $$
DECLARE
  x INTEGER;
BEGIN
  -- Allow NULL (will be treated by app as default), but disallow empty arrays
  IF NEW.reminder_minutes IS NULL THEN
    RETURN NEW;
  END IF;

  IF array_length(NEW.reminder_minutes, 1) IS NULL OR array_length(NEW.reminder_minutes, 1) < 1 THEN
    RAISE EXCEPTION 'reminder_minutes must have at least one value';
  END IF;

  FOREACH x IN ARRAY NEW.reminder_minutes LOOP
    IF x IS NULL OR x < 1 OR x > 1440 THEN
      RAISE EXCEPTION 'reminder_minutes values must be between 1 and 1440 minutes';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_user_reminder_minutes ON public.users;
CREATE TRIGGER trg_validate_user_reminder_minutes
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.validate_user_reminder_minutes();
