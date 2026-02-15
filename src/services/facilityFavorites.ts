import { supabase } from './supabase';
import { FacilityFavorite } from '../types';
import { onFacilityFavorited, onFacilityUnfavorited } from './facilityNotifications';

/**
 * Get all favorite facilities for the current user
 */
export async function getFavoriteFacilities(userId: string): Promise<FacilityFavorite[]> {
  try {
    const { data, error } = await supabase
      .from('facility_favorites')
      .select(`
        *,
        facility:facilities(*)
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as FacilityFavorite[];
  } catch (error) {
    console.error('Error fetching favorite facilities:', error);
    throw error;
  }
}

/**
 * Check if a facility is favorited by the current user
 */
export async function isFacilityFavorited(
  userId: string,
  facilityId: string
): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('facility_favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('facility_id', facilityId)
      .maybeSingle();

    if (error) throw error;
    return !!data;
  } catch (error) {
    console.error('Error checking favorite status:', error);
    return false;
  }
}

/**
 * Add a facility to favorites
 */
export async function addToFavorites(
  userId: string,
  facilityId: string
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('facility_favorites')
      .insert({
        user_id: userId,
        facility_id: facilityId,
      });

    if (error) throw error;
    
    // Auto-enable notifications for this facility
    try {
      await onFacilityFavorited(userId, facilityId);
    } catch (notifError) {
      // Don't fail the favorite action if notification setup fails
      console.warn('Failed to enable facility notifications:', notifError);
    }
    
    return true;
  } catch (error: any) {
    console.error('Error adding to favorites:', error);
    if (error.code === '23505') {
      // Already favorited (unique constraint violation)
      return true;
    }
    throw error;
  }
}

/**
 * Remove a facility from favorites
 */
export async function removeFromFavorites(
  userId: string,
  facilityId: string
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('facility_favorites')
      .delete()
      .eq('user_id', userId)
      .eq('facility_id', facilityId);

    if (error) throw error;
    
    // Disable notifications for this facility
    try {
      await onFacilityUnfavorited(userId, facilityId);
    } catch (notifError) {
      // Don't fail the unfavorite action if notification removal fails
      console.warn('Failed to disable facility notifications:', notifError);
    }
    
    return true;
  } catch (error) {
    console.error('Error removing from favorites:', error);
    throw error;
  }
}

/**
 * Toggle favorite status
 */
export async function toggleFavorite(
  userId: string,
  facilityId: string
): Promise<boolean> {
  const isFavorited = await isFacilityFavorited(userId, facilityId);
  if (isFavorited) {
    return await removeFromFavorites(userId, facilityId);
  } else {
    return await addToFavorites(userId, facilityId);
  }
}
