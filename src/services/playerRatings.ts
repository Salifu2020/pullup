import { supabase } from './supabase';
import { PlayerRating, User } from '../types';

export interface PlayerRatingSummary {
  averageOverall: number;
  totalRatings: number;
  averageSportsmanship: number;
  averageSkill: number;
  averagePunctuality: number;
}

export interface PlayerRatingInput {
  ratedUserId: string;
  runId: string;
  overallRating: number;
  sportsmanshipRating?: number | null;
  skillRating?: number | null;
  punctualityRating?: number | null;
  comment?: string | null;
}

export async function submitPlayerRating(
  raterId: string,
  input: PlayerRatingInput
): Promise<PlayerRating> {
  const { data, error } = await supabase
    .from('player_ratings')
    .upsert(
      {
        rater_id: raterId,
        rated_user_id: input.ratedUserId,
        run_id: input.runId,
        overall_rating: input.overallRating,
        sportsmanship_rating: input.sportsmanshipRating ?? null,
        skill_rating: input.skillRating ?? null,
        punctuality_rating: input.punctualityRating ?? null,
        comment: input.comment ?? null,
      },
      { onConflict: 'rater_id,rated_user_id,run_id' }
    )
    .select()
    .single();

  if (error) throw error;
  return data as PlayerRating;
}

export async function getPlayerRatingsForUser(
  userId: string,
  limit = 10
): Promise<(PlayerRating & { rater?: User })[]> {
  const { data, error } = await supabase
    .from('player_ratings')
    .select(
      `
      *,
      rater:users!player_ratings_rater_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `
    )
    .eq('rated_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []) as (PlayerRating & { rater?: User })[];
}

export async function getPlayerRatingSummary(userId: string): Promise<PlayerRatingSummary> {
  const { data, error } = await supabase
    .from('player_ratings')
    .select(
      `
      overall_rating,
      sportsmanship_rating,
      skill_rating,
      punctuality_rating
    `
    )
    .eq('rated_user_id', userId);

  if (error) throw error;

  const ratings = data || [];
  if (ratings.length === 0) {
    return {
      averageOverall: 0,
      totalRatings: 0,
      averageSportsmanship: 0,
      averageSkill: 0,
      averagePunctuality: 0,
    };
  }

  const totalOverall = ratings.reduce((sum, r) => sum + (r.overall_rating || 0), 0);
  const totalSportsmanship = ratings.reduce((sum, r) => sum + (r.sportsmanship_rating || 0), 0);
  const totalSkill = ratings.reduce((sum, r) => sum + (r.skill_rating || 0), 0);
  const totalPunctuality = ratings.reduce((sum, r) => sum + (r.punctuality_rating || 0), 0);
  const countSportsmanship = ratings.filter(r => r.sportsmanship_rating !== null).length;
  const countSkill = ratings.filter(r => r.skill_rating !== null).length;
  const countPunctuality = ratings.filter(r => r.punctuality_rating !== null).length;

  return {
    averageOverall: Number((totalOverall / ratings.length).toFixed(1)),
    totalRatings: ratings.length,
    averageSportsmanship: countSportsmanship
      ? Number((totalSportsmanship / countSportsmanship).toFixed(1))
      : 0,
    averageSkill: countSkill ? Number((totalSkill / countSkill).toFixed(1)) : 0,
    averagePunctuality: countPunctuality
      ? Number((totalPunctuality / countPunctuality).toFixed(1))
      : 0,
  };
}

export async function getRatingsByRaterForRun(
  raterId: string,
  runId: string
): Promise<PlayerRating[]> {
  const { data, error } = await supabase
    .from('player_ratings')
    .select('*')
    .eq('rater_id', raterId)
    .eq('run_id', runId);

  if (error) throw error;
  return (data || []) as PlayerRating[];
}
