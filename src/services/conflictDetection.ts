import { supabase } from './supabase';
import { Run, Facility } from '../types';

// Default estimated run duration in minutes (if not specified)
const DEFAULT_RUN_DURATION_MINUTES = 90;

// Minimum buffer time between runs in minutes
const BUFFER_MINUTES = 15;

export interface RunConflict {
  run: Run & { facility?: Facility };
  overlapType: 'exact' | 'overlapping' | 'too_close';
  overlapMinutes: number;
  message: string;
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  conflicts: RunConflict[];
}

/**
 * Estimates the end time of a run based on format and player count
 */
export function estimateRunEndTime(run: Run): Date {
  const startTime = new Date(run.start_time);
  
  // Estimate duration based on format (could be made configurable later)
  let durationMinutes = DEFAULT_RUN_DURATION_MINUTES;
  
  const format = run.format.toLowerCase();
  if (format.includes('5v5') || format.includes('full court')) {
    durationMinutes = 120; // 2 hours for full games
  } else if (format.includes('3v3') || format.includes('half court')) {
    durationMinutes = 90; // 1.5 hours
  } else if (format.includes('1v1') || format.includes('2v2')) {
    durationMinutes = 60; // 1 hour
  } else if (format.includes('practice') || format.includes('training')) {
    durationMinutes = 60;
  } else if (format.includes('tournament')) {
    durationMinutes = 180; // 3 hours
  }
  
  return new Date(startTime.getTime() + durationMinutes * 60 * 1000);
}

/**
 * Checks if two time ranges overlap
 */
function doTimesOverlap(
  start1: Date,
  end1: Date,
  start2: Date,
  end2: Date,
  bufferMinutes: number = 0
): { overlaps: boolean; overlapMinutes: number } {
  // Add buffer to the first event's end time
  const bufferedEnd1 = new Date(end1.getTime() + bufferMinutes * 60 * 1000);
  // Subtract buffer from first event's start
  const bufferedStart1 = new Date(start1.getTime() - bufferMinutes * 60 * 1000);
  
  const overlaps = bufferedStart1 < end2 && bufferedEnd1 > start2;
  
  if (!overlaps) {
    return { overlaps: false, overlapMinutes: 0 };
  }
  
  // Calculate overlap duration
  const overlapStart = new Date(Math.max(start1.getTime(), start2.getTime()));
  const overlapEnd = new Date(Math.min(end1.getTime(), end2.getTime()));
  const overlapMinutes = Math.max(0, (overlapEnd.getTime() - overlapStart.getTime()) / (60 * 1000));
  
  return { overlaps: true, overlapMinutes };
}

/**
 * Determines the type of overlap
 */
function getOverlapType(
  targetStart: Date,
  targetEnd: Date,
  existingStart: Date,
  existingEnd: Date
): 'exact' | 'overlapping' | 'too_close' {
  // Exact same time
  if (targetStart.getTime() === existingStart.getTime()) {
    return 'exact';
  }
  
  // Check if they actually overlap vs just too close
  const { overlaps } = doTimesOverlap(targetStart, targetEnd, existingStart, existingEnd, 0);
  
  if (overlaps) {
    return 'overlapping';
  }
  
  return 'too_close';
}

/**
 * Gets user's joined runs that are still upcoming/active
 */
export async function getUserUpcomingRuns(userId: string): Promise<(Run & { facility?: Facility })[]> {
  const now = new Date().toISOString();
  
  const { data, error } = await supabase
    .from('run_participants')
    .select(`
      run_id,
      runs:run_id (
        id,
        facility_id,
        start_time,
        format,
        max_players,
        created_by,
        status,
        skill_level,
        created_at,
        facility:facilities (
          id,
          name,
          sport_type,
          latitude,
          longitude,
          address
        )
      )
    `)
    .eq('user_id', userId);

  if (error) {
    console.error('Error fetching user runs:', error);
    throw error;
  }

  // Filter to only upcoming/active runs
  const runs = (data || [])
    .map((p: any) => ({
      ...p.runs,
      facility: p.runs?.facility,
    }))
    .filter((r: Run) => {
      if (!r || r.status === 'cancelled' || r.status === 'completed') return false;
      const runEnd = estimateRunEndTime(r);
      return runEnd > new Date(); // Run hasn't ended yet
    }) as (Run & { facility?: Facility })[];

  return runs;
}

/**
 * Checks if a target run conflicts with any of the user's existing runs
 */
export async function checkForConflicts(
  userId: string,
  targetRun: Run
): Promise<ConflictCheckResult> {
  const existingRuns = await getUserUpcomingRuns(userId);
  const conflicts: RunConflict[] = [];
  
  const targetStart = new Date(targetRun.start_time);
  const targetEnd = estimateRunEndTime(targetRun);
  
  for (const existingRun of existingRuns) {
    // Skip the same run
    if (existingRun.id === targetRun.id) continue;
    
    const existingStart = new Date(existingRun.start_time);
    const existingEnd = estimateRunEndTime(existingRun);
    
    // Check for overlap with buffer
    const { overlaps, overlapMinutes } = doTimesOverlap(
      targetStart,
      targetEnd,
      existingStart,
      existingEnd,
      BUFFER_MINUTES
    );
    
    if (overlaps) {
      const overlapType = getOverlapType(targetStart, targetEnd, existingStart, existingEnd);
      
      let message: string;
      const facilityName = existingRun.facility?.name || 'another location';
      const existingTime = existingStart.toLocaleTimeString('en-US', { 
        hour: 'numeric', 
        minute: '2-digit',
        hour12: true 
      });
      
      switch (overlapType) {
        case 'exact':
          message = `You already have a run at ${facilityName} starting at the same time (${existingTime})`;
          break;
        case 'overlapping':
          message = `Overlaps with your ${existingRun.format} at ${facilityName} (${existingTime}) by ~${Math.round(overlapMinutes)} minutes`;
          break;
        case 'too_close':
          message = `Only ${BUFFER_MINUTES} minutes after your run at ${facilityName} ends`;
          break;
      }
      
      conflicts.push({
        run: existingRun,
        overlapType,
        overlapMinutes,
        message,
      });
    }
  }
  
  // Sort by severity (exact > overlapping > too_close)
  conflicts.sort((a, b) => {
    const priority = { exact: 0, overlapping: 1, too_close: 2 };
    return priority[a.overlapType] - priority[b.overlapType];
  });
  
  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
}

/**
 * Formats a run time for display
 */
export function formatConflictTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Gets the severity color for a conflict type
 */
export function getConflictSeverityColor(overlapType: RunConflict['overlapType']): string {
  switch (overlapType) {
    case 'exact':
      return '#FF3B30'; // Red
    case 'overlapping':
      return '#FF9500'; // Orange
    case 'too_close':
      return '#FFCC00'; // Yellow
    default:
      return '#999';
  }
}

/**
 * Gets the icon for a conflict type
 */
export function getConflictIcon(overlapType: RunConflict['overlapType']): string {
  switch (overlapType) {
    case 'exact':
      return 'alert-circle';
    case 'overlapping':
      return 'time';
    case 'too_close':
      return 'warning';
    default:
      return 'information-circle';
  }
}
