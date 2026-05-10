import { supabase } from './supabase';
import { isRunShareContent } from '../utils/shareLinks';

export interface LinkPreviewData {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
}

export async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  try {
    const { data, error } = await supabase.functions.invoke<LinkPreviewData>('link-preview', {
      body: { url },
    });
    if (error || !data || data.error) return null;
    return {
      url: data.url || url,
      title: data.title ?? null,
      description: data.description ?? null,
      image: data.image ?? null,
    };
  } catch {
    return null;
  }
}

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;

/**
 * Extract the first HTTP(S) URL from text, excluding run-details links.
 */
export function extractFirstUrl(text: string): string | null {
  const match = text.match(URL_REGEX);
  if (!match) return null;
  const url = match[0];
  if (/\/run-details\?runId=/i.test(url)) return null;
  if (/share-preview/i.test(url) && /kind=run/i.test(url)) return null;
  if (isRunShareContent(url)) return null;
  try {
    new URL(url);
    return url;
  } catch {
    return null;
  }
}
