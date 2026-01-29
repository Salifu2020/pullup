import { supabase } from './supabase';
import { SkillLevel } from '../types';

/**
 * Update user's skill level
 */
export async function updateSkillLevel(userId: string, skillLevel: SkillLevel): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('users')
      .update({ skill_level: skillLevel })
      .eq('id', userId);

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error updating skill level:', error);
    throw error;
  }
}

/**
 * Get user's skill level
 */
export async function getUserSkillLevel(userId: string): Promise<SkillLevel | null> {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('skill_level')
      .eq('id', userId)
      .single();

    if (error) throw error;
    return data?.skill_level || null;
  } catch (error: any) {
    console.error('Error fetching skill level:', error);
    throw error;
  }
}

/**
 * Get skill level label for display
 */
export function getSkillLevelLabel(skillLevel?: SkillLevel | 'all' | null): string {
  if (!skillLevel || skillLevel === 'all') return 'All Levels';
  
  const labels: Record<SkillLevel, string> = {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
    pro: 'Pro',
  };
  
  return labels[skillLevel] || 'Not Set';
}

/**
 * Get skill level color for badges
 */
export function getSkillLevelColor(skillLevel?: SkillLevel | 'all' | null): string {
  if (!skillLevel || skillLevel === 'all') return '#5ac8fa';
  
  const colors: Record<SkillLevel, string> = {
    beginner: '#34C759',      // Green
    intermediate: '#FF9500',  // Orange
    advanced: '#FF3B30',      // Red
    pro: '#AF52DE',           // Purple
  };
  
  return colors[skillLevel] || '#999';
}

/**
 * Get skill level icon
 */
export function getSkillLevelIcon(skillLevel?: SkillLevel | 'all' | null): string {
  if (!skillLevel || skillLevel === 'all') return 'people-outline';
  
  const icons: Record<SkillLevel, string> = {
    beginner: 'star-outline',
    intermediate: 'star-half',
    advanced: 'star',
    pro: 'trophy-outline',
  };
  
  return icons[skillLevel] || 'help-outline';
}

/**
 * Filter runs by skill level
 */
export function filterRunsBySkillLevel(
  runs: any[],
  skillLevel?: SkillLevel | 'all' | null
): any[] {
  if (!skillLevel || skillLevel === 'all') return runs;
  
  return runs.filter((run) => {
    // Include runs that match skill level or are open to all
    return !run.skill_level || run.skill_level === 'all' || run.skill_level === skillLevel;
  });
}

/**
 * Get skill level recommendations based on user's skill
 */
export function getSkillLevelRecommendations(userSkillLevel?: SkillLevel | null): SkillLevel[] {
  if (!userSkillLevel) return ['beginner', 'intermediate', 'advanced', 'pro'];
  
  const recommendations: Record<SkillLevel, SkillLevel[]> = {
    beginner: ['beginner', 'intermediate'],
    intermediate: ['beginner', 'intermediate', 'advanced'],
    advanced: ['intermediate', 'advanced', 'pro'],
    pro: ['advanced', 'pro'],
  };
  
  return recommendations[userSkillLevel] || [];
}
