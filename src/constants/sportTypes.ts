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

/**
 * Onboarding keys match `users.preferred_sport_types` / facility `sport_type` (lowercase).
 * Emojis use standard Unicode “ball” glyphs where they exist:
 * - Table tennis has no separate ball-only character; U+1F3D3 🏓 is “paddle and ball” (official sport emoji).
 */
export const ONBOARDING_SPORT_OPTIONS = [
  { key: 'soccer', label: 'Soccer', icon: 'football-outline' as const, emoji: '⚽' },
  { key: 'basketball', label: 'Basketball', icon: 'basketball-outline' as const, emoji: '🏀' },
  { key: 'volleyball', label: 'Volleyball', icon: 'tennisball-outline' as const, emoji: '🏐' },
  {
    key: 'beach volleyball',
    label: 'Beach Volleyball',
    icon: 'tennisball-outline' as const,
    emoji: '🏐',
  },
  { key: 'tennis', label: 'Tennis', icon: 'tennisball-outline' as const, emoji: '🎾' },
  { key: 'table tennis', label: 'Table Tennis', icon: 'tennisball-outline' as const, emoji: '🏓' },
] as const;

/** Emoji for a stored sport_type (lowercase key). Hosted sports only; use in share copy, etc. */
export function emojiForStoredSportType(stored: string): string | null {
  const k = stored.trim().toLowerCase();
  const row = ONBOARDING_SPORT_OPTIONS.find((o) => o.key === k);
  return row ? row.emoji : null;
}
