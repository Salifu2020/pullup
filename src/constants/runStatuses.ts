import type { Run } from '../types';

export type RunRowStatus = Run['status'];

/** Values stored on `runs.status` in the database */
export const RUN_ROW_STATUSES: readonly RunRowStatus[] = [
  'active',
  'in_progress',
  'completed',
  'cancelled',
] as const;
