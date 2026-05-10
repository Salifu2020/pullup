import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { LocationObject } from 'expo-location';
import { supabase } from '../../services/supabase';
import type { User as AuthUser } from '@supabase/supabase-js';
import { Run, WaitlistParticipant } from '../../types';
import { cancelAllRunNotifications } from '../../contexts/NotificationContext';
import { getUserReminderMinutes } from '../../services/runReminders';
import { scheduleRunReminderNotifications } from '../../services/notifications';
import { syncProactiveAlertsForJoinedRun } from '../../services/proactiveNotifications';
import { joinWaitlist, leaveWaitlist } from '../../services/runWaitlist';
import { checkForConflicts, RunConflict } from '../../services/conflictDetection';
import { calculateDistance } from '../../utils/distance';
import { mediumHaptic, successHaptic } from '../../utils/haptics';
import { TABLES } from '../../constants/supabaseTables';
import {
  CHECK_IN_DISTANCE_NEAR_THRESHOLD_MILES,
  CHECK_IN_RADIUS_MILES,
} from '../../constants/checkIn';
import { useAppAlert } from '../useAppAlert';
import { DEFAULT_RUN_PRICE_CENTS } from '../../constants/defaults';

export function useJoinFlow(params: {
  run: Run | null;
  user: AuthUser | null;
  runId: string | undefined;
  location: LocationObject | null;
  isJoined: boolean;
  waitlistStatus: WaitlistParticipant | null;
  setIsJoined: (v: boolean) => void;
  setCheckedIn: (v: boolean) => void;
  setWaitlistStatus: (v: WaitlistParticipant | null) => void;
  fetchRunDetails: () => Promise<void>;
}) {
  const {
    run,
    user,
    location,
    isJoined,
    waitlistStatus,
    setIsJoined,
    setCheckedIn,
    setWaitlistStatus,
    fetchRunDetails,
  } = params;

  const { showError, showAlert } = useAppAlert();

  const [checkingIn, setCheckingIn] = useState(false);
  const [joining, setJoining] = useState(false);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [conflictWarningVisible, setConflictWarningVisible] = useState(false);
  const [conflicts, setConflicts] = useState<RunConflict[]>([]);
  const [checkingConflicts, setCheckingConflicts] = useState(false);

  const handleJoin = useCallback(
    async (skipConflictCheck = false) => {
      if (!user || !run) return;
      if (isJoined) return;

      const priceCents = run.price_cents != null ? Number(run.price_cents) : DEFAULT_RUN_PRICE_CENTS;
      const isCreator = run.created_by === user.id;
      const requiresPayment = priceCents > 0 && !isCreator;

      if (requiresPayment) {
        if (!skipConflictCheck) {
          setCheckingConflicts(true);
          try {
            const conflictResult = await checkForConflicts(user.id, run);
            if (conflictResult.hasConflict) {
              setConflicts(conflictResult.conflicts);
              setConflictWarningVisible(true);
              setCheckingConflicts(false);
              return;
            }
          } catch (err) {
            console.error('Error checking conflicts:', err);
          } finally {
            setCheckingConflicts(false);
          }
        }
        setShowPayModal(true);
        return;
      }

      if (!skipConflictCheck) {
        setCheckingConflicts(true);
        try {
          const conflictResult = await checkForConflicts(user.id, run);
          if (conflictResult.hasConflict) {
            setConflicts(conflictResult.conflicts);
            setConflictWarningVisible(true);
            setCheckingConflicts(false);
            return;
          }
        } catch (err) {
          console.error('Error checking conflicts:', err);
        } finally {
          setCheckingConflicts(false);
        }
      }

      setJoining(true);
      mediumHaptic();
      try {
        const { error } = await supabase.from(TABLES.runParticipants).insert({
          run_id: run.id,
          user_id: user.id,
          checked_in: false,
        });
        if (error) {
          if (error.message?.includes('Payment required') || error.message?.includes('payment')) {
            setShowPayModal(true);
          } else {
            throw error;
          }
          return;
        }
        setIsJoined(true);

        if (waitlistStatus) {
          await leaveWaitlist(run.id, user.id);
          setWaitlistStatus(null);
        }

        if (run.facility) {
          const startTime = new Date(run.start_time);
          const runTitle = `${run.facility.name} - ${run.format}`;
          const minutes = await getUserReminderMinutes(user.id);
          await cancelAllRunNotifications(run.id);
          await scheduleRunReminderNotifications(run.id, runTitle, startTime, minutes);
          await syncProactiveAlertsForJoinedRun({
            runId: run.id,
            facility: run.facility,
            format: run.format,
            startTime,
          });
        }

        successHaptic();
        showAlert("You're in", 'See you there!');
      } catch (e: unknown) {
        console.error(e);
        const msg = e instanceof Error ? e.message : undefined;
        if (msg?.includes('Payment required') || msg?.includes('payment')) {
          setShowPayModal(true);
        } else {
          showError(msg, 'Failed to join run');
        }
      } finally {
        setJoining(false);
      }
    },
    [user, run, isJoined, waitlistStatus, setIsJoined, setWaitlistStatus, showError, showAlert]
  );

  const handlePaySuccess = useCallback(async () => {
    setIsJoined(true);
    if (waitlistStatus && run && user) {
      await leaveWaitlist(run.id, user.id);
      setWaitlistStatus(null);
    }
    if (run?.facility && user) {
      const startTime = new Date(run.start_time);
      const runTitle = `${run.facility.name} - ${run.format}`;
      const minutes = await getUserReminderMinutes(user.id);
      await cancelAllRunNotifications(run.id);
      await scheduleRunReminderNotifications(run.id, runTitle, startTime, minutes);
      await syncProactiveAlertsForJoinedRun({
        runId: run.id,
        facility: run.facility,
        format: run.format,
        startTime,
      });
    }
    successHaptic();
    showAlert("You're in", 'See you there!');
    fetchRunDetails();
  }, [run, user, waitlistStatus, setIsJoined, setWaitlistStatus, fetchRunDetails, showAlert]);

  const handleJoinWithConflict = useCallback(async () => {
    setConflictWarningVisible(false);
    await handleJoin(true);
  }, [handleJoin]);

  const handleJoinWaitlist = useCallback(async () => {
    if (!user || !run) return;
    if (waitlistStatus) return;

    setWaitlistLoading(true);
    mediumHaptic();
    try {
      const waitlistEntry = await joinWaitlist(run.id, user.id);
      setWaitlistStatus(waitlistEntry);
      successHaptic();
      showAlert(
        'Added to Waitlist',
        `You're #${waitlistEntry.position} on the waitlist. You'll be notified if a spot opens up!`
      );
    } catch (e: unknown) {
      console.error('Error joining waitlist:', e);
      const msg = e instanceof Error ? e.message : undefined;
      showError(msg, 'Failed to join waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  }, [user, run, waitlistStatus, setWaitlistStatus, showError, showAlert]);

  const handleLeaveWaitlist = useCallback(async () => {
    if (!user || !run || !waitlistStatus) return;

    setWaitlistLoading(true);
    mediumHaptic();
    try {
      await leaveWaitlist(run.id, user.id);
      setWaitlistStatus(null);
      successHaptic();
    } catch (e: unknown) {
      console.error('Error leaving waitlist:', e);
      const msg = e instanceof Error ? e.message : undefined;
      showError(msg, 'Failed to leave waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  }, [user, run, waitlistStatus, setWaitlistStatus, showError]);

  const handleLeave = useCallback(async () => {
    if (!user || !run) return;
    if (!isJoined) return;

    setLeaving(true);
    mediumHaptic();
    try {
      const { error } = await supabase
        .from(TABLES.runParticipants)
        .delete()
        .eq('run_id', run.id)
        .eq('user_id', user.id);

      if (error) throw error;

      setIsJoined(false);
      setCheckedIn(false);
      successHaptic();
      fetchRunDetails();

      await cancelAllRunNotifications(run.id);
      showAlert('Left', "You've left this game.");
    } catch (e: unknown) {
      console.error('Error leaving run:', e);
      const msg = e instanceof Error ? e.message : undefined;
      showError(msg, 'Failed to leave game');
    } finally {
      setLeaving(false);
    }
  }, [user, run, isJoined, setIsJoined, setCheckedIn, fetchRunDetails, showError, showAlert]);

  const handleCheckIn = useCallback(async () => {
    if (!user || !run || !location) return;

    const dist = calculateDistance(
      location.coords.latitude,
      location.coords.longitude,
      run.facility!.latitude,
      run.facility!.longitude
    );

    if (dist > CHECK_IN_RADIUS_MILES) {
      const distanceText =
        dist < CHECK_IN_DISTANCE_NEAR_THRESHOLD_MILES
          ? `${Math.round(dist * 5280)} ft`
          : `${dist.toFixed(2)} mi`;
      Alert.alert(
        'Too Far',
        `You need to be within 0.06 mi (100m) of the facility. You are ${distanceText} away.`
      );
      return;
    }

    setCheckingIn(true);
    try {
      const { error } = await supabase
        .from(TABLES.runParticipants)
        .update({ checked_in: true })
        .eq('run_id', run.id)
        .eq('user_id', user.id);

      if (error) throw error;

      setCheckedIn(true);
      Alert.alert('Success', 'You pulled up! Have fun!');

      try {
        const { recordCheckInAndMaybePromptReview } = require('../../services/storeReview');
        recordCheckInAndMaybePromptReview();
      } catch {
        // Non-critical
      }
    } catch (error: unknown) {
      console.error('Error checking in:', error);
      showError(undefined, 'Failed to check in');
    } finally {
      setCheckingIn(false);
    }
  }, [user, run, location, setCheckedIn, showError]);

  return {
    checkingIn,
    joining,
    waitlistLoading,
    showPayModal,
    setShowPayModal,
    leaving,
    conflictWarningVisible,
    setConflictWarningVisible,
    conflicts,
    checkingConflicts,
    handleJoin,
    handlePaySuccess,
    handleJoinWithConflict,
    handleJoinWaitlist,
    handleLeaveWaitlist,
    handleLeave,
    handleCheckIn,
  };
}
