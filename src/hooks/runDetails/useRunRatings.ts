import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import type { User as AuthUser } from '@supabase/supabase-js';
import { Run } from '../../types';
import { getRatingsByRaterForRun, submitPlayerRating } from '../../services/playerRatings';
import { successHaptic } from '../../utils/haptics';
import { useAppAlert } from '../useAppAlert';

export type RunRatingForm = {
  overall: number;
  sportsmanship: number;
  skill: number;
  punctuality: number;
  comment: string;
};

export function useRunRatings(
  run: Run | null,
  user: AuthUser | null,
  isJoined: boolean,
  runId: string | undefined
) {
  const { showError } = useAppAlert();
  const [ratingValues, setRatingValues] = useState<Record<string, RunRatingForm>>({});
  const [submittingRatings, setSubmittingRatings] = useState<Record<string, boolean>>({});

  const fetchExistingRatings = useCallback(async () => {
    if (!user || !runId) return;
    try {
      const ratings = await getRatingsByRaterForRun(user.id, runId);
      const mapped: Record<string, RunRatingForm> = {};
      ratings.forEach((rating) => {
        mapped[rating.rated_user_id] = {
          overall: rating.overall_rating || 0,
          sportsmanship: rating.sportsmanship_rating || 0,
          skill: rating.skill_rating || 0,
          punctuality: rating.punctuality_rating || 0,
          comment: rating.comment || '',
        };
      });
      setRatingValues(mapped);
    } catch (error: unknown) {
      console.error('Error fetching existing ratings:', error);
    }
  }, [user, runId]);

  const updateRatingValue = useCallback(
    (ratedUserId: string, field: keyof RunRatingForm, value: number | string) => {
      setRatingValues((prev) => ({
        ...prev,
        [ratedUserId]: {
          overall: prev[ratedUserId]?.overall || 0,
          sportsmanship: prev[ratedUserId]?.sportsmanship || 0,
          skill: prev[ratedUserId]?.skill || 0,
          punctuality: prev[ratedUserId]?.punctuality || 0,
          comment: prev[ratedUserId]?.comment || '',
          [field]: value,
        },
      }));
    },
    []
  );

  const handleSubmitRating = useCallback(
    async (ratedUserId: string) => {
      if (!user || !run) return;
      const rating = ratingValues[ratedUserId];
      if (!rating || rating.overall < 1) {
        Alert.alert('Rating Required', 'Please give an overall rating before submitting.');
        return;
      }

      setSubmittingRatings((prev) => ({ ...prev, [ratedUserId]: true }));
      try {
        await submitPlayerRating(user.id, {
          ratedUserId,
          runId: run.id,
          overallRating: rating.overall,
          sportsmanshipRating: rating.sportsmanship || null,
          skillRating: rating.skill || null,
          punctualityRating: rating.punctuality || null,
          comment: rating.comment || null,
        });
        successHaptic();
        Alert.alert('Thank you!', 'Your rating has been submitted.');
      } catch (error: unknown) {
        console.error('Error submitting rating:', error);
        const msg = error instanceof Error ? error.message : undefined;
        showError(msg, 'Failed to submit rating. Please try again.');
      } finally {
        setSubmittingRatings((prev) => ({ ...prev, [ratedUserId]: false }));
      }
    },
    [user, run, ratingValues, showError]
  );

  return {
    ratingValues,
    submittingRatings,
    fetchExistingRatings,
    updateRatingValue,
    handleSubmitRating,
  };
}
