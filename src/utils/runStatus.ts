import { Run } from '../types';

export type RunStatusType = 'upcoming' | 'in_progress' | 'full' | 'cancelled' | 'almost_full' | 'confirmed';

export interface RunStatusInfo {
  type: RunStatusType;
  label: string;
  color: string;
  icon: string;
}

/** Run with optional participant_count (used when participants array not loaded) */
type RunWithCount = Run & { participant_count?: number };

function getPlayerCount(run: RunWithCount): number {
  if (run.participants && run.participants.length > 0) {
    return run.participants.length;
  }
  if (typeof (run as RunWithCount).participant_count === 'number') {
    return (run as RunWithCount).participant_count!;
  }
  return 0;
}

/**
 * Get run status based on current time, participant count, and run status.
 * 90%+ filled → confirmed (game is happening).
 */
export function getRunStatus(run: RunWithCount): RunStatusType {
  // Check if cancelled first
  if (run.status === 'cancelled') {
    return 'cancelled';
  }

  // Check if in progress
  if (run.status === 'in_progress') {
    return 'in_progress';
  }

  // Check if full
  const playerCount = getPlayerCount(run);
  if (playerCount >= run.max_players) {
    return 'full';
  }

  const spotsLeft = run.max_players - playerCount;

  // 90%+ filled → confirmed (game is happening)
  if (playerCount >= run.max_players * 0.9 && spotsLeft > 0) {
    return 'confirmed';
  }

  // Check if almost full (2 or fewer spots left)
  if (spotsLeft <= 2 && spotsLeft > 0) {
    return 'almost_full';
  }

  // Check if started (in progress but status not updated)
  const now = new Date();
  const startTime = new Date(run.start_time);
  if (now >= startTime) {
    return 'in_progress';
  }

  // Default to upcoming
  return 'upcoming';
}

/**
 * Get status info (label, color, icon) for a run status
 */
export function getRunStatusInfo(status: RunStatusType): RunStatusInfo {
  switch (status) {
    case 'upcoming':
      return {
        type: 'upcoming',
        label: 'Upcoming',
        color: '#5ac8fa',
        icon: 'time-outline',
      };
    case 'in_progress':
      return {
        type: 'in_progress',
        label: 'In Progress',
        color: '#34C759',
        icon: 'play-circle-outline',
      };
    case 'full':
      return {
        type: 'full',
        label: 'Full',
        color: '#FF9500',
        icon: 'lock-closed-outline',
      };
    case 'confirmed':
      return {
        type: 'confirmed',
        label: 'Confirmed',
        color: '#34C759',
        icon: 'checkmark-circle-outline',
      };
    case 'almost_full':
      return {
        type: 'almost_full',
        label: 'Almost Full',
        color: '#FF9500',
        icon: 'warning-outline',
      };
    case 'cancelled':
      return {
        type: 'cancelled',
        label: 'Cancelled',
        color: '#FF3B30',
        icon: 'close-circle-outline',
      };
    default:
      return {
        type: 'upcoming',
        label: 'Upcoming',
        color: '#5ac8fa',
        icon: 'time-outline',
      };
  }
}

/**
 * Calculate time remaining until run starts
 */
export function getTimeUntilStart(startTime: string): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
} {
  const now = new Date();
  const start = new Date(startTime);
  const diff = start.getTime() - now.getTime();

  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds, totalSeconds };
}

/**
 * Format countdown timer string
 */
export function formatCountdown(timeUntil: ReturnType<typeof getTimeUntilStart>): string {
  if (timeUntil.totalSeconds <= 0) {
    return 'Started';
  }

  if (timeUntil.days > 0) {
    return `${timeUntil.days}d ${timeUntil.hours}h`;
  }

  if (timeUntil.hours > 0) {
    return `${timeUntil.hours}h ${timeUntil.minutes}m`;
  }

  if (timeUntil.minutes > 0) {
    return `${timeUntil.minutes}m ${timeUntil.seconds}s`;
  }

  return `${timeUntil.seconds}s`;
}

/**
 * Check if run is almost full (2 or fewer spots left)
 */
export function isAlmostFull(run: RunWithCount): boolean {
  const playerCount = getPlayerCount(run);
  const spotsLeft = run.max_players - playerCount;
  return spotsLeft <= 2 && spotsLeft > 0;
}

/**
 * Get spots left message
 */
export function getSpotsLeftMessage(run: RunWithCount): string | null {
  const playerCount = getPlayerCount(run);
  const spotsLeft = run.max_players - playerCount;

  if (spotsLeft <= 0) {
    return null;
  }

  if (spotsLeft === 1) {
    return '1 spot left!';
  }

  if (spotsLeft <= 2) {
    return `${spotsLeft} spots left!`;
  }

  return null;
}
