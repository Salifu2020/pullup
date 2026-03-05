/**
 * Runtime validation helpers to replace unsafe type assertions.
 */

import type { Facility } from '../types';

export function isFacility(x: unknown): x is Facility {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    typeof o.sport_type === 'string' &&
    typeof o.latitude === 'number' &&
    typeof o.longitude === 'number' &&
    typeof o.created_at === 'string'
  );
}

/** Parse and filter an array to Facility[], discarding invalid items. */
export function parseFacilities(data: unknown): Facility[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isFacility);
}

/** Shape of run row from Supabase with facility join (for rematch prefill). */
export interface RematchRunShape {
  start_time: string;
  format?: string;
  facility?: unknown;
  duration_minutes?: number;
  price_cents?: number;
  tags?: string[];
}

export function isRematchRunShape(x: unknown): x is RematchRunShape {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return typeof o.start_time === 'string';
}
