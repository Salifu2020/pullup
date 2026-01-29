-- Create notifications table for in-app notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'run_starting',
    'participant_joined',
    'run_cancelled',
    'check_in_success',
    'run_full',
    'almost_full'
  )),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB, -- Store additional data like run_id, user_id, etc.
  read BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON public.notifications(read) WHERE read = FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, read) WHERE read = FALSE;

-- Enable Row Level Security
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for notifications
CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id);

-- Note: SECURITY DEFINER functions bypass RLS, so triggers can insert notifications
-- This policy only applies to client-side inserts (if any in the future)
-- Users can only create notifications for themselves
CREATE POLICY "Users can insert own notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Function to create notification when someone joins a run
CREATE OR REPLACE FUNCTION notify_run_participants_on_join()
RETURNS TRIGGER AS $$
DECLARE
  run_record RECORD;
  participant_record RECORD;
BEGIN
  -- Get run details
  SELECT r.*, f.name as facility_name
  INTO run_record
  FROM public.runs r
  LEFT JOIN public.facilities f ON r.facility_id = f.id
  WHERE r.id = NEW.run_id;

  -- Get participant name (optional - can be null if user doesn't have a name)
  SELECT name INTO participant_record
  FROM public.users
  WHERE id = NEW.user_id;

  -- Notify all other participants
  INSERT INTO public.notifications (user_id, type, title, message, data)
  SELECT 
    rp.user_id,
    'participant_joined',
    'Someone Joined Your Run',
    COALESCE(participant_record.name, 'A player') || ' joined ' || run_record.facility_name || ' - ' || run_record.format,
    jsonb_build_object(
      'run_id', NEW.run_id,
      'participant_id', NEW.user_id,
      'facility_name', run_record.facility_name
    )
  FROM public.run_participants rp
  WHERE rp.run_id = NEW.run_id
    AND rp.user_id != NEW.user_id; -- Don't notify the person who just joined

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create notifications when someone joins
DROP TRIGGER IF EXISTS on_participant_joined_notify ON public.run_participants;
CREATE TRIGGER on_participant_joined_notify
  AFTER INSERT ON public.run_participants
  FOR EACH ROW
  EXECUTE FUNCTION notify_run_participants_on_join();

-- Function to create notification when run is cancelled
CREATE OR REPLACE FUNCTION notify_run_participants_on_cancel()
RETURNS TRIGGER AS $$
DECLARE
  run_record RECORD;
BEGIN
  -- Only notify if status changed to cancelled
  IF NEW.status = 'cancelled' AND OLD.status != 'cancelled' THEN
    -- Get run details
    SELECT r.*, f.name as facility_name
    INTO run_record
    FROM public.runs r
    LEFT JOIN public.facilities f ON r.facility_id = f.id
    WHERE r.id = NEW.id;

    -- Notify all participants
    INSERT INTO public.notifications (user_id, type, title, message, data)
    SELECT 
      rp.user_id,
      'run_cancelled',
      'Run Cancelled',
      run_record.facility_name || ' - ' || run_record.format || ' has been cancelled',
      jsonb_build_object(
        'run_id', NEW.id,
        'facility_name', run_record.facility_name
      )
    FROM public.run_participants rp
    WHERE rp.run_id = NEW.id;

  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create notifications when run is cancelled
DROP TRIGGER IF EXISTS on_run_cancelled_notify ON public.runs;
CREATE TRIGGER on_run_cancelled_notify
  AFTER UPDATE ON public.runs
  FOR EACH ROW
  EXECUTE FUNCTION notify_run_participants_on_cancel();

-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
