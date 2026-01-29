-- Create run_waitlist table
CREATE TABLE IF NOT EXISTS public.run_waitlist (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  position INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE(run_id, user_id)
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_run_waitlist_run_id ON public.run_waitlist(run_id);
CREATE INDEX IF NOT EXISTS idx_run_waitlist_user_id ON public.run_waitlist(user_id);
CREATE INDEX IF NOT EXISTS idx_run_waitlist_position ON public.run_waitlist(run_id, position);

-- Enable RLS
ALTER TABLE public.run_waitlist ENABLE ROW LEVEL SECURITY;

-- RLS Policies for run_waitlist
-- Users can view waitlist for any run
CREATE POLICY "Users can view waitlist"
  ON public.run_waitlist FOR SELECT
  USING (true);

-- Users can join waitlist
CREATE POLICY "Users can join waitlist"
  ON public.run_waitlist FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can leave waitlist (delete their own entry)
CREATE POLICY "Users can leave waitlist"
  ON public.run_waitlist FOR DELETE
  USING (auth.uid() = user_id);

-- Function to automatically assign positions when someone joins waitlist
CREATE OR REPLACE FUNCTION public.assign_waitlist_position()
RETURNS TRIGGER AS $$
BEGIN
  -- Get the current max position for this run
  SELECT COALESCE(MAX(position), 0) + 1
  INTO NEW.position
  FROM public.run_waitlist
  WHERE run_id = NEW.run_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-assign position
CREATE TRIGGER trg_assign_waitlist_position
BEFORE INSERT ON public.run_waitlist
FOR EACH ROW EXECUTE FUNCTION public.assign_waitlist_position();

-- Function to update positions when someone leaves waitlist
CREATE OR REPLACE FUNCTION public.update_waitlist_positions()
RETURNS TRIGGER AS $$
BEGIN
  -- Decrement positions for all users after the deleted one
  UPDATE public.run_waitlist
  SET position = position - 1
  WHERE run_id = OLD.run_id
  AND position > OLD.position;
  
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to update positions on delete
CREATE TRIGGER trg_update_waitlist_positions
AFTER DELETE ON public.run_waitlist
FOR EACH ROW EXECUTE FUNCTION public.update_waitlist_positions();

-- Function to auto-join first waitlist user when someone leaves a run
CREATE OR REPLACE FUNCTION public.auto_join_from_waitlist()
RETURNS TRIGGER AS $$
DECLARE
  next_waitlist_user RECORD;
  run_record RECORD;
  current_count INTEGER;
BEGIN
  -- Only process if this is a DELETE (someone left the run)
  IF TG_OP = 'DELETE' THEN
    -- Get the run details
    SELECT * INTO run_record
    FROM public.runs
    WHERE id = OLD.run_id;
    
    -- Check if run exists and is not cancelled
    IF run_record.id IS NOT NULL AND run_record.status != 'cancelled' THEN
      -- Get current participant count
      SELECT COUNT(*) INTO current_count
      FROM public.run_participants
      WHERE run_id = OLD.run_id;
      
      -- If there's space and someone on waitlist, auto-join them
      IF current_count < run_record.max_players THEN
        -- Get the first person on waitlist
        SELECT * INTO next_waitlist_user
        FROM public.run_waitlist
        WHERE run_id = OLD.run_id
        ORDER BY position ASC
        LIMIT 1;
        
        -- If someone is on waitlist, add them to the run
        IF next_waitlist_user.id IS NOT NULL THEN
          -- Add to participants
          INSERT INTO public.run_participants (run_id, user_id, checked_in)
          VALUES (OLD.run_id, next_waitlist_user.user_id, false)
          ON CONFLICT (run_id, user_id) DO NOTHING;
          
          -- Remove from waitlist
          DELETE FROM public.run_waitlist
          WHERE id = next_waitlist_user.id;
          
          -- Create notification for the user who was moved from waitlist
          INSERT INTO public.notifications (user_id, type, title, message, data)
          VALUES (
            next_waitlist_user.user_id,
            'participant_joined',
            'Spot Available!',
            'A spot opened up in a run you were waiting for. You''ve been automatically added!',
            jsonb_build_object('run_id', OLD.run_id)
          );
        END IF;
      END IF;
    END IF;
  END IF;
  
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-join from waitlist when someone leaves
CREATE TRIGGER trg_auto_join_from_waitlist
AFTER DELETE ON public.run_participants
FOR EACH ROW EXECUTE FUNCTION public.auto_join_from_waitlist();
