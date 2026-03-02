import { supabase } from './supabase';

export interface RunFillPrediction {
  fillProbability: number;
  sampleSize: number;
}

/**
 * Get the predicted fill probability for a run (0-100).
 * Based on historical fill rates for similar runs at the same facility.
 */
export async function getRunFillProbability(runId: string): Promise<RunFillPrediction | null> {
  try {
    const { data, error } = await supabase
      .rpc('get_run_fill_probability', { p_run_id: runId });

    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;

    return {
      fillProbability: row.fill_probability ?? 0,
      sampleSize: row.sample_size ?? 0,
    };
  } catch (err) {
    console.error('Error fetching run fill probability:', err);
    return null;
  }
}
