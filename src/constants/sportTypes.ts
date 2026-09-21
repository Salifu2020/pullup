/**
 * Sports PullUp officially hosts (facilities, runs, leagues, onboarding, marketing).
 * Soccer-first wedge for now — other sports stay out of primary product surfaces.
 * Stored in DB as lowercase labels, e.g. "soccer".
 */
export const HOSTED_SPORT_LABELS = ['Soccer'] as const;

export type HostedSportLabel = (typeof HOSTED_SPORT_LABELS)[number];

export function toStoredSportType(displayLabel: string): string {
  return displayLabel.trim().toLowerCase();
}

/**
 * Onboarding keys match `users.preferred_sport_types` / facility `sport_type` (lowercase).
 */
export const ONBOARDING_SPORT_OPTIONS = [
  { key: 'soccer', label: 'Soccer', icon: 'football-outline' as const, emoji: '⚽' },
] as const;

/** Emoji for a stored sport_type (lowercase key). Hosted sports only; use in share copy, etc. */
export function emojiForStoredSportType(stored: string): string | null {
  const k = stored.trim().toLowerCase();
  const row = ONBOARDING_SPORT_OPTIONS.find((o) => o.key === k);
  return row ? row.emoji : null;
}

export function isSoccerSportType(stored?: string | null): boolean {
  return (stored || '').trim().toLowerCase().includes('soccer');
}
