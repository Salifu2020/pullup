import { Run, User, WaitlistParticipant } from '../../types';
import { PrimaryAction } from './RunActionBar';

interface PrimaryActionParams {
  status: string;
  isJoined: boolean;
  waitlistStatus: WaitlistParticipant | null;
  waitlistLoading: boolean;
  run: Run;
  user: User | null;
  joining: boolean;
  checkingConflicts: boolean;
  checkedIn: boolean;
  canCheckIn: boolean;
  checkingIn: boolean;
  leaving: boolean;
}

export function getPrimaryAction({
  status,
  isJoined,
  waitlistStatus,
  waitlistLoading,
  run,
  user,
  joining,
  checkingConflicts,
  checkedIn,
  canCheckIn,
  checkingIn,
  leaving,
}: PrimaryActionParams): PrimaryAction {
  if (status === 'cancelled') {
    return { key: 'cancelled', label: 'Cancelled', disabled: true };
  }

  if (!isJoined) {
    if (status === 'full') {
      if (waitlistStatus) {
        return {
          key: 'leave_waitlist',
          label: `On Waitlist (#${waitlistStatus.position})`,
          disabled: waitlistLoading,
        };
      }
      return { key: 'join_waitlist', label: 'Join Waitlist', disabled: waitlistLoading };
    }
    const priceCents = run.price_cents ?? 500;
    const isCreator = run.created_by === user?.id;
    const requiresPayment = priceCents > 0 && !isCreator;
    const joinLabel = requiresPayment ? `Pay $${(priceCents / 100).toFixed(0)} & Join` : 'Join Game';
    return { key: 'join', label: joinLabel, disabled: joining || checkingConflicts };
  }

  if (checkedIn) {
    return { key: 'checked_in', label: 'Checked In', disabled: true };
  }
  if (canCheckIn) {
    return { key: 'check_in', label: 'Check In', disabled: checkingIn };
  }
  return { key: 'leave', label: 'Leave Game', disabled: leaving };
}

export function formatRunDetailsTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatRunDetailsDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}
