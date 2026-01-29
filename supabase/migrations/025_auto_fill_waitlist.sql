-- Auto Fill from Waitlist based on Positions
-- This migration enhances the waitlist system to automatically fill spots
-- when max_players is increased or when spots become available

-- Function to auto-fill multiple spots from waitlist
CREATE OR REPLACE FUNCTION public.auto_fill_from_waitlist(p_run_id UUID)
RETURNS INTEGER AS $$
DECLARE
  run_record RECORD;
  current_count INTEGER;
  spots_available INTEGER;
  next_waitlist_user RECORD;
  filled_count INTEGER := 0;
BEGIN
  -- Get the run details
  SELECT * INTO run_record
  FROM public.runs
  WHERE id = p_run_id;
  
  -- Check if run exists and is not cancelled or completed
  IF run_record.id IS NULL OR run_record.status IN ('cancelled', 'completed') THEN
    RETURN 0;
  END IF;
  
  -- Get current participant count
  SELECT COUNT(*) INTO current_count
  FROM public.run_participants
  WHERE run_id = p_run_id;
  
  -- Calculate spots available
  spots_available := run_record.max_players - current_count;
  
  -- If no spots available, return
  IF spots_available <= 0 THEN
    RETURN 0;
  END IF;
  
  -- Fill spots from waitlist in order of position
  FOR next_waitlist_user IN (
    SELECT *
    FROM public.run_waitlist
    WHERE run_id = p_run_id
    ORDER BY position ASC
    LIMIT spots_available
  )
  LOOP
    -- Add to participants
    INSERT INTO public.run_participants (run_id, user_id, checked_in)
    VALUES (p_run_id, next_waitlist_user.user_id, false)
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
      jsonb_build_object(
        'run_id', p_run_id,
        'waitlist_position', next_waitlist_user.position,
        'auto_filled', true
      )
    );
    
    filled_count := filled_count + 1;
  END LOOP;
  
  RETURN filled_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to handle auto-fill when max_players is updated
CREATE OR REPLACE FUNCTION public.auto_fill_on_max_players_update()
RETURNS TRIGGER AS $$
DECLARE
  filled INTEGER;
BEGIN
  -- Only process if max_players increased and run is active
  IF NEW.max_players > OLD.max_players AND NEW.status = 'active' THEN
    -- Call the auto-fill function
    filled := public.auto_fill_from_waitlist(NEW.id);
    
    IF filled > 0 THEN
      RAISE NOTICE 'Auto-filled % spot(s) from waitlist for run %', filled, NEW.id;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to auto-fill when max_players is updated
DROP TRIGGER IF EXISTS trg_auto_fill_on_max_players_update ON public.runs;
CREATE TRIGGER trg_auto_fill_on_max_players_update
AFTER UPDATE OF max_players ON public.runs
FOR EACH ROW EXECUTE FUNCTION public.auto_fill_on_max_players_update();

-- Function to get waitlist count for a run
CREATE OR REPLACE FUNCTION public.get_waitlist_count(p_run_id UUID)
RETURNS INTEGER AS $$
BEGIN
  RETURN (
    SELECT COUNT(*)::INTEGER
    FROM public.run_waitlist
    WHERE run_id = p_run_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get full waitlist with user details for a run
CREATE OR REPLACE FUNCTION public.get_run_waitlist_details(p_run_id UUID)
RETURNS TABLE (
  id UUID,
  run_id UUID,
  user_id UUID,
  position INTEGER,
  created_at TIMESTAMPTZ,
  user_name TEXT,
  user_email TEXT,
  user_avatar_url TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    w.id,
    w.run_id,
    w.user_id,
    w.position,
    w.created_at,
    u.name::TEXT as user_name,
    u.email::TEXT as user_email,
    u.avatar_url::TEXT as user_avatar_url
  FROM public.run_waitlist w
  LEFT JOIN public.users u ON u.id = w.user_id
  WHERE w.run_id = p_run_id
  ORDER BY w.position ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add RLS policy for calling the auto_fill_from_waitlist function
-- Allow run creators and admins to manually trigger auto-fill
GRANT EXECUTE ON FUNCTION public.auto_fill_from_waitlist(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_waitlist_count(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_run_waitlist_details(UUID) TO authenticated;

-- Comment on functions
COMMENT ON FUNCTION public.auto_fill_from_waitlist(UUID) IS 'Automatically fills available spots in a run from the waitlist, respecting position order';
COMMENT ON FUNCTION public.auto_fill_on_max_players_update() IS 'Trigger function that auto-fills spots when max_players is increased';
COMMENT ON FUNCTION public.get_waitlist_count(UUID) IS 'Returns the number of users on the waitlist for a run';
COMMENT ON FUNCTION public.get_run_waitlist_details(UUID) IS 'Returns full waitlist details including user information for a run';
