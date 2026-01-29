-- Per-run reminder overrides (stored on participation)
ALTER TABLE public.run_participants
ADD COLUMN IF NOT EXISTS reminder_minutes_override INTEGER[];

-- Validate reminder_minutes_override with a trigger (CHECK constraints cannot use subqueries like unnest())
CREATE OR REPLACE FUNCTION public.validate_run_reminder_override()
RETURNS TRIGGER AS $$
DECLARE
  x INTEGER;
BEGIN
  -- NULL means: use user's default reminders
  IF NEW.reminder_minutes_override IS NULL THEN
    RETURN NEW;
  END IF;

  IF array_length(NEW.reminder_minutes_override, 1) IS NULL OR array_length(NEW.reminder_minutes_override, 1) < 1 THEN
    RAISE EXCEPTION 'reminder_minutes_override must have at least one value or be NULL';
  END IF;

  FOREACH x IN ARRAY NEW.reminder_minutes_override LOOP
    IF x IS NULL OR x < 1 OR x > 1440 THEN
      RAISE EXCEPTION 'reminder_minutes_override values must be between 1 and 1440 minutes';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_run_reminder_override ON public.run_participants;
CREATE TRIGGER trg_validate_run_reminder_override
BEFORE INSERT OR UPDATE ON public.run_participants
FOR EACH ROW
EXECUTE FUNCTION public.validate_run_reminder_override();
