import { supabase } from './supabase';
import { RunTagSuggestion, RunTagCategory } from '../types';

/**
 * Fetch all active tag suggestions from the database
 */
export async function getTagSuggestions(): Promise<RunTagSuggestion[]> {
  const { data, error } = await supabase
    .from('run_tag_suggestions')
    .select('*')
    .eq('is_active', true)
    .order('display_order');

  if (error) {
    console.error('Error fetching tag suggestions:', error);
    throw error;
  }

  return data || [];
}

/**
 * Fetch tag suggestions grouped by category
 */
export async function getTagSuggestionsByCategory(): Promise<Record<RunTagCategory, RunTagSuggestion[]>> {
  const tags = await getTagSuggestions();
  
  const grouped: Record<RunTagCategory, RunTagSuggestion[]> = {
    intensity: [],
    skill: [],
    social: [],
    equipment: [],
    special: [],
  };

  tags.forEach(tag => {
    if (grouped[tag.category]) {
      grouped[tag.category].push(tag);
    }
  });

  return grouped;
}

/**
 * Get tag details by tag name
 */
export async function getTagByName(tagName: string): Promise<RunTagSuggestion | null> {
  const { data, error } = await supabase
    .from('run_tag_suggestions')
    .select('*')
    .eq('tag_name', tagName)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null; // Not found
    console.error('Error fetching tag:', error);
    throw error;
  }

  return data;
}

/**
 * Get tag details for multiple tag names
 */
export async function getTagsByNames(tagNames: string[]): Promise<RunTagSuggestion[]> {
  if (tagNames.length === 0) return [];

  const { data, error } = await supabase
    .from('run_tag_suggestions')
    .select('*')
    .in('tag_name', tagNames)
    .order('display_order');

  if (error) {
    console.error('Error fetching tags:', error);
    throw error;
  }

  return data || [];
}

/**
 * Get category display name
 */
export function getCategoryDisplayName(category: RunTagCategory): string {
  const names: Record<RunTagCategory, string> = {
    intensity: 'Intensity',
    skill: 'Skill Level',
    social: 'Player Type',
    equipment: 'Equipment',
    special: 'Special',
  };
  return names[category] || category;
}

/**
 * Get category icon
 */
export function getCategoryIcon(category: RunTagCategory): string {
  const icons: Record<RunTagCategory, string> = {
    intensity: 'speedometer-outline',
    skill: 'school-outline',
    social: 'people-outline',
    equipment: 'basketball-outline',
    special: 'star-outline',
  };
  return icons[category] || 'pricetag-outline';
}

// Default tags data for fallback (when DB is not available)
export const DEFAULT_TAG_SUGGESTIONS: RunTagSuggestion[] = [
  // Intensity
  { id: '1', tag_name: 'casual', display_name: 'Casual', description: 'Relaxed, fun-focused gameplay', icon: 'happy-outline', color: '#34C759', category: 'intensity', display_order: 1, is_active: true, created_at: '' },
  { id: '2', tag_name: 'competitive', display_name: 'Competitive', description: 'Serious, high-intensity play', icon: 'flame-outline', color: '#FF3B30', category: 'intensity', display_order: 2, is_active: true, created_at: '' },
  { id: '3', tag_name: 'semi-competitive', display_name: 'Semi-Competitive', description: 'Mix of fun and competitive play', icon: 'trending-up-outline', color: '#FF9500', category: 'intensity', display_order: 3, is_active: true, created_at: '' },
  
  // Skill
  { id: '4', tag_name: 'beginners-welcome', display_name: 'Beginners Welcome', description: 'Open to all skill levels', icon: 'hand-left-outline', color: '#5856D6', category: 'skill', display_order: 10, is_active: true, created_at: '' },
  { id: '5', tag_name: 'intermediate', display_name: 'Intermediate+', description: 'Some experience preferred', icon: 'fitness-outline', color: '#007AFF', category: 'skill', display_order: 11, is_active: true, created_at: '' },
  { id: '6', tag_name: 'advanced-only', display_name: 'Advanced Only', description: 'Experienced players only', icon: 'trophy-outline', color: '#FFD700', category: 'skill', display_order: 12, is_active: true, created_at: '' },
  
  // Social
  { id: '7', tag_name: 'new-players', display_name: 'New Players Encouraged', description: 'Great for meeting the group', icon: 'people-outline', color: '#32ADE6', category: 'social', display_order: 20, is_active: true, created_at: '' },
  { id: '8', tag_name: 'coed', display_name: 'Co-ed', description: 'Mixed gender play', icon: 'male-female-outline', color: '#FF2D55', category: 'social', display_order: 22, is_active: true, created_at: '' },
  
  // Equipment
  { id: '9', tag_name: 'equipment-provided', display_name: 'Equipment Provided', description: 'Balls/equipment available', icon: 'basketball-outline', color: '#30B0C7', category: 'equipment', display_order: 30, is_active: true, created_at: '' },
  { id: '10', tag_name: 'bring-equipment', display_name: 'Bring Your Own', description: 'Bring your own equipment', icon: 'bag-outline', color: '#FF9500', category: 'equipment', display_order: 31, is_active: true, created_at: '' },
];
