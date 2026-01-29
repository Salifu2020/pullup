/**
 * Format distance in miles to a human-readable string
 * @param distanceInMiles Distance in miles
 * @returns Formatted distance string (e.g., "0.5 mi", "2.5 mi")
 */
export function formatDistance(distanceInMiles: number): string {
  if (distanceInMiles < 0.1) {
    // For very short distances, show in feet
    const feet = distanceInMiles * 5280;
    return `${Math.round(feet)} ft`;
  }
  if (distanceInMiles < 1) {
    return `${distanceInMiles.toFixed(2)} mi`;
  }
  if (distanceInMiles < 10) {
    return `${distanceInMiles.toFixed(1)} mi`;
  }
  return `${Math.round(distanceInMiles)} mi`;
}
