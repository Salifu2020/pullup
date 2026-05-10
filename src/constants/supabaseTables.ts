/** Central table names for Supabase `.from(...)` — reduces typos & eases refactors */
export const TABLES = {
  runs: 'runs',
  runParticipants: 'run_participants',
  runComments: 'run_comments',
  facilities: 'facilities',
  users: 'users',
} as const;
