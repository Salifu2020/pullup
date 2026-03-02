-- Carpool / Ride Share for runs
-- Participants can indicate if they're driving (with seats) or need a ride

ALTER TABLE public.run_participants
  ADD COLUMN IF NOT EXISTS carpool_role TEXT CHECK (carpool_role IN ('driver', 'passenger')),
  ADD COLUMN IF NOT EXISTS carpool_seats INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS carpool_notes TEXT DEFAULT NULL;

-- carpool_seats: only for drivers, how many passengers they can take
-- carpool_notes: optional, e.g. "Picking up near downtown" or "Need pickup from Main St"
COMMENT ON COLUMN public.run_participants.carpool_role IS 'driver = offering rides, passenger = needs a ride';
COMMENT ON COLUMN public.run_participants.carpool_seats IS 'For drivers: number of passenger seats available (1-8)';
COMMENT ON COLUMN public.run_participants.carpool_notes IS 'Optional notes for pickup location or route';

CREATE INDEX IF NOT EXISTS idx_run_participants_carpool ON public.run_participants(run_id, carpool_role)
  WHERE carpool_role IS NOT NULL;
