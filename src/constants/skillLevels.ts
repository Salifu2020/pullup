import type { SkillLevel } from '../types';

/** Ordered list for settings / selectors */
export const SKILL_LEVEL_OPTIONS: readonly SkillLevel[] = [
  'beginner',
  'intermediate',
  'advanced',
  'pro',
] as const;
