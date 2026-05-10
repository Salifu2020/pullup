/**
 * Sports PullUp officially hosts (facilities, runs, leagues, onboarding, marketing).
 * Stored in DB as lowercase labels, e.g. "beach volleyball", "table tennis".
 */
export const HOSTED_SPORT_LABELS = [
  'Soccer',
  'Basketball',
  'Volleyball',
  'Beach Volleyball',
  'Tennis',
  'Table Tennis',
] as const;

export type HostedSportLabel = (typeof HOSTED_SPORT_LABELS)[number];

export function toStoredSportType(displayLabel: string): string {
  return displayLabel.trim().toLowerCase();
}

/** Onboarding keys match `users.preferred_sport_types` / facility `sport_type` (lowercase). */
export const ONBOARDING_SPORT_OPTIONS = [
  { key: 'soccer', label: 'Soccer', icon: 'football-outline' as const, emoji: '⚽' },
  { key: 'basketball', label: 'Basketball', icon: 'basketball-outline' as const, emoji: '🏀' },
  { key: 'volleyball', label: 'Volleyball', icon: 'tennisball-outline' as const, emoji: '🏐' },
  { key: 'beach volleyball', label: 'Beach Volleyball', icon: 'sunny-outline' as const, emoji: '🏖️' },
  { key: 'tennis', label: 'Tennis', icon: 'tennisball-outline' as const, emoji: '🎾' },
  { key: 'table tennis', label: 'Table Tennis', icon: 'tennisball-outline' as const, emoji: '🏓' },
] as const;
