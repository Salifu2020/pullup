import { supabase } from './supabase';
import { CommunityGuideline, GuidelineAcknowledgment, GuidelineSection } from '../types';

/**
 * Fetches the current community guidelines
 */
export async function getCurrentGuidelines(): Promise<CommunityGuideline | null> {
  const { data, error } = await supabase
    .from('community_guidelines')
    .select('*')
    .eq('is_current', true)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      // No rows returned
      return null;
    }
    console.error('Error fetching guidelines:', error);
    throw error;
  }

  // Parse the content from JSONB
  return {
    ...data,
    content: data.content as GuidelineSection[],
  } as CommunityGuideline;
}

/**
 * Fetches a specific version of the guidelines
 */
export async function getGuidelinesByVersion(version: string): Promise<CommunityGuideline | null> {
  const { data, error } = await supabase
    .from('community_guidelines')
    .select('*')
    .eq('version', version)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      return null;
    }
    console.error('Error fetching guidelines:', error);
    throw error;
  }

  return {
    ...data,
    content: data.content as GuidelineSection[],
  } as CommunityGuideline;
}

/**
 * Fetches all guideline versions (for admin purposes)
 */
export async function getAllGuidelines(): Promise<CommunityGuideline[]> {
  const { data, error } = await supabase
    .from('community_guidelines')
    .select('*')
    .order('effective_date', { ascending: false });

  if (error) {
    console.error('Error fetching guidelines:', error);
    throw error;
  }

  return (data || []).map(g => ({
    ...g,
    content: g.content as GuidelineSection[],
  })) as CommunityGuideline[];
}

/**
 * Checks if a user has acknowledged the current guidelines
 */
export async function hasUserAcknowledgedCurrentGuidelines(userId: string): Promise<boolean> {
  // First get the current guideline
  const currentGuideline = await getCurrentGuidelines();
  if (!currentGuideline) {
    // No guidelines to acknowledge
    return true;
  }

  // Check if user has acknowledgment for this version
  const { data, error } = await supabase
    .from('guideline_acknowledgments')
    .select('id')
    .eq('user_id', userId)
    .eq('guideline_id', currentGuideline.id)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Error checking acknowledgment:', error);
    throw error;
  }

  return !!data;
}

/**
 * Gets the user's acknowledgment for the current guidelines
 */
export async function getUserAcknowledgment(userId: string): Promise<GuidelineAcknowledgment | null> {
  const currentGuideline = await getCurrentGuidelines();
  if (!currentGuideline) {
    return null;
  }

  const { data, error } = await supabase
    .from('guideline_acknowledgments')
    .select('*')
    .eq('user_id', userId)
    .eq('guideline_id', currentGuideline.id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      return null;
    }
    console.error('Error fetching acknowledgment:', error);
    throw error;
  }

  return data as GuidelineAcknowledgment;
}

/**
 * Records the user's acknowledgment of the guidelines
 */
export async function acknowledgeGuidelines(
  userId: string,
  guidelineId: string,
  guidelineVersion: string
): Promise<GuidelineAcknowledgment> {
  const { data, error } = await supabase
    .from('guideline_acknowledgments')
    .upsert({
      user_id: userId,
      guideline_id: guidelineId,
      guideline_version: guidelineVersion,
      acknowledged_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id,guideline_id',
    })
    .select()
    .single();

  if (error) {
    console.error('Error acknowledging guidelines:', error);
    throw error;
  }

  return data as GuidelineAcknowledgment;
}

/**
 * Gets the user's acknowledgment status with guideline info
 */
export async function getGuidelinesStatus(userId: string): Promise<{
  guidelines: CommunityGuideline | null;
  hasAcknowledged: boolean;
  acknowledgment: GuidelineAcknowledgment | null;
}> {
  const guidelines = await getCurrentGuidelines();
  
  if (!guidelines) {
    return {
      guidelines: null,
      hasAcknowledged: true,
      acknowledgment: null,
    };
  }

  const { data: acknowledgment, error } = await supabase
    .from('guideline_acknowledgments')
    .select('*')
    .eq('user_id', userId)
    .eq('guideline_id', guidelines.id)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Error checking acknowledgment:', error);
    throw error;
  }

  return {
    guidelines,
    hasAcknowledged: !!acknowledgment,
    acknowledgment: acknowledgment as GuidelineAcknowledgment | null,
  };
}

/**
 * Creates a new version of the guidelines (admin only)
 */
export async function createGuidelines(
  version: string,
  title: string,
  content: GuidelineSection[],
  summary: string,
  isCurrent: boolean = false,
  createdBy?: string
): Promise<CommunityGuideline> {
  const { data, error } = await supabase
    .from('community_guidelines')
    .insert({
      version,
      title,
      content,
      summary,
      is_current: isCurrent,
      created_by: createdBy,
      effective_date: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating guidelines:', error);
    throw error;
  }

  return {
    ...data,
    content: data.content as GuidelineSection[],
  } as CommunityGuideline;
}

/**
 * Sets a guideline version as the current one (admin only)
 */
export async function setCurrentGuideline(guidelineId: string): Promise<void> {
  const { error } = await supabase
    .from('community_guidelines')
    .update({ is_current: true })
    .eq('id', guidelineId);

  if (error) {
    console.error('Error setting current guideline:', error);
    throw error;
  }
}
