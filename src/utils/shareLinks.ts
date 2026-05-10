import * as ExpoLinking from 'expo-linking';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidShareEntityId(id: string): boolean {
  return UUID_RE.test(id);
}

/**
 * Base URL for the `share-preview` Edge Function (HTML + Open Graph for crawlers).
 * Defaults to `{EXPO_PUBLIC_SUPABASE_URL}/functions/v1/share-preview`.
 * Override with `EXPO_PUBLIC_SHARE_PREVIEW_URL` if you proxy a shorter domain (e.g. https://pullup.app/r).
 */
function resolveSharePreviewBase(): string | null {
  const explicit = process.env.EXPO_PUBLIC_SHARE_PREVIEW_URL?.trim().replace(/\/$/, '');
  if (explicit) return explicit;
  const supabase = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
  if (!supabase) return null;
  return `${supabase}/functions/v1/share-preview`;
}

/** Public HTTPS link for a run — used in share sheets so iMessage/Slack/Twitter unfurl metadata. */
export function getRunShareWebUrl(runId: string, referralCode?: string): string {
  if (!isValidShareEntityId(runId)) {
    return ExpoLinking.createURL('/run-details', { queryParams: { runId } });
  }
  const base = resolveSharePreviewBase();
  if (!base) {
    return ExpoLinking.createURL('/run-details', { queryParams: { runId } });
  }
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return ExpoLinking.createURL('/run-details', { queryParams: { runId } });
  }
  url.searchParams.set('kind', 'run');
  url.searchParams.set('id', runId);
  const ref = referralCode?.trim();
  if (ref) url.searchParams.set('ref', ref);
  return url.toString();
}

/** Public HTTPS link for a facility. */
export function getFacilityShareWebUrl(facilityId: string, referralCode?: string): string {
  if (!isValidShareEntityId(facilityId)) {
    return ExpoLinking.createURL(`/facility/${facilityId}`);
  }
  const base = resolveSharePreviewBase();
  if (!base) {
    return ExpoLinking.createURL(`/facility/${facilityId}`);
  }
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return ExpoLinking.createURL(`/facility/${facilityId}`);
  }
  url.searchParams.set('kind', 'facility');
  url.searchParams.set('id', facilityId);
  const ref = referralCode?.trim();
  if (ref) url.searchParams.set('ref', ref);
  return url.toString();
}

/**
 * Detect run share messages: legacy in-app path, universal web URL, or share-preview Edge URL.
 */
export function extractRunIdFromShareContent(text: string): string | null {
  const s = text.trim();
  if (!s) return null;

  let m = s.match(/\/run-details\?runId=([a-f0-9-]{36})/i);
  if (m) return m[1];

  m = s.match(/run-details[?&]runId=([a-f0-9-]{36})/i);
  if (m) return m[1];

  const urlMatches = s.match(/https?:\/\/[^\s<>"']+/gi);
  if (urlMatches) {
    for (const raw of urlMatches) {
      try {
        const u = new URL(raw.replace(/[),.;]+$/, ''));
        if (u.pathname.includes('share-preview') && u.searchParams.get('kind') === 'run') {
          const id = u.searchParams.get('id');
          if (id && isValidShareEntityId(id)) return id;
        }
        if (u.pathname.includes('run-details')) {
          const rid = u.searchParams.get('runId');
          if (rid && isValidShareEntityId(rid)) return rid;
        }
      } catch {
        /* next */
      }
    }
  }

  if (/share-preview/i.test(s) && /kind=run/i.test(s)) {
    const idm = s.match(/[?&]id=([a-f0-9-]{36})/i);
    if (idm && isValidShareEntityId(idm[1])) return idm[1];
  }

  return null;
}

export function isRunShareContent(text: string): boolean {
  return extractRunIdFromShareContent(text) !== null;
}
