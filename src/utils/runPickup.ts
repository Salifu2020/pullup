/** Stored cap for pickup runs (effectively unlimited in the UI). */
export const PICKUP_UNLIMITED_MAX_PLAYERS = 9999;

export function isPickupFormat(format: string): boolean {
  return format.trim().toLowerCase() === 'pickup';
}

/** Default max players string when switching format chips (non-pickup uses NxN sum or 10). */
export function getDefaultMaxPlayersForFormat(format: string): string {
  const [a, b] = format.split('v').map((p) => parseInt(p, 10));
  if (!Number.isNaN(a) && !Number.isNaN(b)) {
    return String(a + b);
  }
  if (isPickupFormat(format)) return String(PICKUP_UNLIMITED_MAX_PLAYERS);
  return '10';
}
