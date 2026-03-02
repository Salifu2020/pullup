-- Run Fill Prediction ("Likely to fill")
-- Returns probability (0-100) that a run will fill, based on historical fill rates
-- for similar runs (same facility, format, day-of-week, time-of-day)

CREATE OR REPLACE FUNCTION public.get_run_fill_probability(p_run_id UUID)
RETURNS TABLE (fill_probability INTEGER, sample_size INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run RECORD;
  v_filled_count INTEGER := 0;
  v_total_count INTEGER := 0;
  v_hour INT;
  v_dow INT;
  v_prob INTEGER;
BEGIN
  -- Get run details
  SELECT r.id, r.facility_id, r.format, r.max_players, r.start_time, f.sport_type
  INTO v_run
  FROM public.runs r
  LEFT JOIN public.facilities f ON f.id = r.facility_id
  WHERE r.id = p_run_id;

  IF v_run.id IS NULL THEN
    RETURN QUERY SELECT 0, 0;
    RETURN;
  END IF;

  v_hour := EXTRACT(HOUR FROM v_run.start_time AT TIME ZONE 'UTC');
  v_dow := EXTRACT(DOW FROM v_run.start_time AT TIME ZONE 'UTC'); -- 0=Sun, 6=Sat

  -- Count historical similar runs: same facility, format, similar time (±2h), same day of week
  -- Only past runs (start_time < now)
  WITH similar_runs AS (
    SELECT r.id, r.max_players,
      (SELECT COUNT(*) FROM public.run_participants rp WHERE rp.run_id = r.id) AS participant_count
    FROM public.runs r
    WHERE r.facility_id = v_run.facility_id
      AND r.format = v_run.format
      AND r.start_time < NOW()
      AND r.id != p_run_id
      AND EXTRACT(DOW FROM r.start_time AT TIME ZONE 'UTC') = v_dow
      AND ABS(EXTRACT(HOUR FROM r.start_time AT TIME ZONE 'UTC') - v_hour) <= 2
  ),
  filled AS (
    SELECT COUNT(*) AS cnt FROM similar_runs WHERE participant_count >= max_players
  ),
  total AS (
    SELECT COUNT(*) AS cnt FROM similar_runs
  )
  SELECT f.cnt, t.cnt INTO v_filled_count, v_total_count
  FROM filled f, total t;

  IF v_total_count < 3 THEN
    -- Not enough data: try facility + format only (broader match)
    WITH similar_runs AS (
      SELECT r.id, r.max_players,
        (SELECT COUNT(*) FROM public.run_participants rp WHERE rp.run_id = r.id) AS participant_count
      FROM public.runs r
      WHERE r.facility_id = v_run.facility_id
        AND r.format = v_run.format
        AND r.start_time < NOW()
        AND r.id != p_run_id
    ),
    filled AS (
      SELECT COUNT(*) AS cnt FROM similar_runs WHERE participant_count >= max_players
    ),
    total AS (
      SELECT COUNT(*) AS cnt FROM similar_runs
    )
    SELECT f.cnt, t.cnt INTO v_filled_count, v_total_count
    FROM filled f, total t;
  END IF;

  IF v_total_count = 0 THEN
    RETURN QUERY SELECT 0, 0;
    RETURN;
  END IF;

  v_prob := LEAST(99, GREATEST(1, ROUND(100.0 * v_filled_count / v_total_count)::INTEGER));
  RETURN QUERY SELECT v_prob, v_total_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_run_fill_probability(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_run_fill_probability(UUID) TO anon;

COMMENT ON FUNCTION public.get_run_fill_probability(UUID) IS 'Returns fill probability (1-99) and sample size for a run, based on historical similar runs';
