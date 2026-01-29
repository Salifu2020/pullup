import { supabase } from './supabase';
import { FacilityReview } from '../types';

/**
 * Get all reviews for a facility
 */
export async function getFacilityReviews(facilityId: string): Promise<FacilityReview[]> {
  try {
    const { data, error } = await supabase
      .from('facility_reviews')
      .select(`
        *,
        user:users(id, name, email)
      `)
      .eq('facility_id', facilityId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as FacilityReview[];
  } catch (error) {
    console.error('Error fetching facility reviews:', error);
    throw error;
  }
}

/**
 * Get user's review for a facility
 */
export async function getUserReview(
  userId: string,
  facilityId: string
): Promise<FacilityReview | null> {
  try {
    const { data, error } = await supabase
      .from('facility_reviews')
      .select('*')
      .eq('user_id', userId)
      .eq('facility_id', facilityId)
      .maybeSingle();

    if (error) throw error;
    return data as FacilityReview | null;
  } catch (error) {
    console.error('Error fetching user review:', error);
    return null;
  }
}

/**
 * Create or update a review
 */
export async function upsertReview(
  facilityId: string,
  userId: string,
  rating: number,
  comment?: string
): Promise<FacilityReview> {
  try {
    const { data, error } = await supabase
      .from('facility_reviews')
      .upsert(
        {
          facility_id: facilityId,
          user_id: userId,
          rating,
          comment: comment || null,
        },
        {
          onConflict: 'facility_id,user_id',
        }
      )
      .select()
      .single();

    if (error) throw error;
    return data as FacilityReview;
  } catch (error) {
    console.error('Error upserting review:', error);
    throw error;
  }
}

/**
 * Delete a review
 */
export async function deleteReview(reviewId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('facility_reviews')
      .delete()
      .eq('id', reviewId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting review:', error);
    throw error;
  }
}
