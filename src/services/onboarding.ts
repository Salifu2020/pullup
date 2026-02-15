import { supabase } from './supabase';

/**
 * Check if user has completed onboarding.
 * If the column doesn't exist yet (migration not applied), we treat it as completed
 * so the app doesn't force onboarding before the DB is ready.
 */
export async function hasCompletedOnboarding(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('has_completed_onboarding')
      .eq('id', userId)
      .single();

    if (error) {
      // PGRST204 = column not found in schema cache — migration not applied yet
      if (error.code === 'PGRST204' || error.message?.includes('schema cache')) {
        return true; // Skip onboarding if DB isn't ready
      }
      // Any other error — skip onboarding to avoid blocking the user
      return true;
    }

    return data?.has_completed_onboarding ?? false;
  } catch {
    // Network or unexpected error — don't block the user
    return true;
  }
}

/**
 * Complete onboarding and save preferences.
 * Gracefully handles the case where onboarding columns don't exist yet.
 */
export async function completeOnboarding(
  userId: string,
  preferences: {
    name?: string;
    preferredSportTypes?: string[];
    skillLevel?: string;
  }
): Promise<void> {
  // First, try saving only standard columns that always exist (name, skill_level)
  const safeUpdates: Record<string, any> = {};

  if (preferences.name) {
    safeUpdates.name = preferences.name;
  }
  if (preferences.skillLevel) {
    safeUpdates.skill_level = preferences.skillLevel;
  }

  // Save the safe fields first
  if (Object.keys(safeUpdates).length > 0) {
    const { error } = await supabase
      .from('users')
      .update(safeUpdates)
      .eq('id', userId);

    if (error) throw error;
  }

  // Now try to save onboarding-specific columns (may fail if migration not applied)
  try {
    const onboardingUpdates: Record<string, any> = {
      has_completed_onboarding: true,
      onboarding_completed_at: new Date().toISOString(),
    };

    if (preferences.preferredSportTypes && preferences.preferredSportTypes.length > 0) {
      onboardingUpdates.preferred_sport_types = preferences.preferredSportTypes;
    }

    const { error } = await supabase
      .from('users')
      .update(onboardingUpdates)
      .eq('id', userId);

    if (error) {
      // If the columns don't exist yet, log but don't throw — the safe fields were already saved
      if (error.code === 'PGRST204' || error.message?.includes('schema cache')) {
        if (__DEV__) {
          console.warn(
            'Onboarding columns not found. Run migration 031_onboarding.sql against your Supabase database.'
          );
        }
        return;
      }
      throw error;
    }
  } catch (err: any) {
    // If it's the schema error we already handled, swallow it
    if (err?.code === 'PGRST204' || err?.message?.includes('schema cache')) {
      return;
    }
    throw err;
  }
}

/**
 * Get user's preferred sport types
 */
export async function getPreferredSportTypes(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('preferred_sport_types')
      .eq('id', userId)
      .single();

    if (error) return [];
    return data?.preferred_sport_types ?? [];
  } catch {
    return [];
  }
}
