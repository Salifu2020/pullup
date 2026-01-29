-- Migration: Run Durations
-- Description: Add duration field to runs for expected game length

-- Add duration_minutes column to runs table
ALTER TABLE public.runs 
ADD COLUMN IF NOT EXISTS duration_minutes INTEGER DEFAULT 90;

-- Add comment for documentation
COMMENT ON COLUMN public.runs.duration_minutes IS 'Expected duration of the run in minutes. Default is 90 minutes.';

-- Create an index for potential queries filtering by duration
CREATE INDEX IF NOT EXISTS idx_runs_duration_minutes ON public.runs(duration_minutes);

-- Update existing runs to have a sensible default based on format if needed
-- This is optional - keeping default of 90 for all existing runs
