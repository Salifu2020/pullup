/**
 * Public GET HTML for shared links (Open Graph + Twitter Card).
 * Query: ?kind=run&id=<uuid> or ?kind=facility&id=<uuid>  optional &ref=<referral code>
 *
 * Deploy: supabase functions deploy share-preview
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DEFAULT_OG_IMAGE = 'https://pullup.app/og-image.png';
const SITE_NAME = 'PullUp';
const DEFAULT_APP_ORIGIN = 'https://pullup.app';
/** Matches marketing copy: hosted sports only */
const HOSTED_SPORTS_BLURB =
  'Soccer, basketball, volleyball, beach volleyball, tennis, and table tennis. Discover local runs on PullUp.';
const IOS_STORE = 'https://apps.apple.com/app/pullup';
const ANDROID_STORE = 'https://play.google.com/store/apps/details?id=com.pullup.app';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function esc(s: string | null | undefined): string {
  if (s == null || s === '') return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function appOrigin(): string {
  return (Deno.env.get('PUBLIC_APP_WEB_URL') || DEFAULT_APP_ORIGIN).replace(/\/$/, '');
}

function htmlResponse(html: string, status = 200) {
  return new Response(html, {
    status,
    headers: {
      ...cors,
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}

function pageHtml(opts: {
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  bodyTitle: string;
  bodySubtitle: string;
  openWebUrl: string;
  deepLink: string;
  /** "run" | "facility" | "home" for microcopy */
  entityLabel: string;
}) {
  const t = esc(opts.title);
  const d = esc(opts.description);
  const c = esc(opts.canonical);
  const img = esc(opts.ogImage);
  const bt = esc(opts.bodyTitle);
  const bs = esc(opts.bodySubtitle);
  const web = esc(opts.openWebUrl);
  const deep = JSON.stringify(opts.deepLink);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${t}</title>
  <link rel="canonical" href="${c}" />
  <meta name="description" content="${d}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:url" content="${c}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${img}" />
  <style>
    :root { --bg:#083916; --card:#141f16; --line:rgba(255,255,255,0.14); --text:#e8f5e9; --muted:rgba(255,255,255,0.75); --accent:#34C759; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; }
    .card { max-width:420px; width:100%; background: var(--card); border:1px solid var(--line); border-radius:16px; padding:24px; text-align:center; }
    h1 { font-size:1.35rem; margin:0 0 8px; line-height:1.25; }
    p { margin:0 0 20px; color: var(--muted); font-size:0.95rem; line-height:1.45; }
    .btn { display:inline-flex; align-items:center; justify-content:center; width:100%; padding:14px 18px; border-radius:12px; background: linear-gradient(135deg, var(--accent), #1B7A42); color:#fff; font-weight:700; text-decoration:none; font-size:1rem; margin-bottom:10px; }
    .sub { font-size:0.8rem; color: var(--muted); margin-top:16px; }
    .stores { display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-top:8px; }
    .stores a { color:#2dd4bf; font-size:0.85rem; font-weight:600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${bt}</h1>
    <p>${bs}</p>
    <a class="btn" href="${web}">Open in PullUp</a>
    <div class="stores">
      <a href="${IOS_STORE}" target="_blank" rel="noopener">App Store</a>
      <a href="${ANDROID_STORE}" target="_blank" rel="noopener">Google Play</a>
    </div>
    <p class="sub">New here? Install the app — we’ll get you to this ${esc(opts.entityLabel)}.</p>
  </div>
  <script>
    (function () {
      var app = ${deep};
      var u = ${JSON.stringify(opts.openWebUrl)};
      try { window.location = app; } catch (e) {}
      setTimeout(function () { try { window.location = u; } catch (e2) {} }, 1200);
    })();
  </script>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405, headers: cors });
  }

  const url = new URL(req.url);
  const kind = (url.searchParams.get('kind') || '').toLowerCase();
  const id = url.searchParams.get('id') || '';
  const ref = (url.searchParams.get('ref') || '').trim();

  const origin = appOrigin();
  const refWeb = ref ? `&ref=${encodeURIComponent(ref)}` : '';
  const refWebFacility = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const refDeep = ref ? `&ref=${encodeURIComponent(ref)}` : '';
  const refDeepFac = ref ? `?ref=${encodeURIComponent(ref)}` : '';

  if (!UUID_RE.test(id) || (kind !== 'run' && kind !== 'facility')) {
    return htmlResponse(
      pageHtml({
        title: `${SITE_NAME} — Pickup games`,
        description: HOSTED_SPORTS_BLURB,
        canonical: `${origin}/`,
        ogImage: DEFAULT_OG_IMAGE,
        bodyTitle: 'PullUp',
        bodySubtitle: 'Open the app to browse runs and facilities.',
        openWebUrl: `${origin}/`,
        deepLink: 'pullup://',
        entityLabel: 'link',
      }),
      404
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnon) {
    return new Response('Server misconfigured', { status: 500, headers: cors });
  }
  const supabase = createClient(supabaseUrl, supabaseAnon);

  if (kind === 'facility') {
    const { data: f, error } = await supabase
      .from('facilities')
      .select('id, name, sport_type, address, image_url, average_rating')
      .eq('id', id)
      .maybeSingle();

    if (error || !f) {
      return htmlResponse(
        pageHtml({
          title: `${SITE_NAME} — Facility`,
          description: HOSTED_SPORTS_BLURB,
          canonical: `${origin}/`,
          ogImage: DEFAULT_OG_IMAGE,
          bodyTitle: 'Facility',
          bodySubtitle: 'This link may be outdated. Open PullUp to browse.',
          openWebUrl: `${origin}/`,
          deepLink: 'pullup://',
          entityLabel: 'facility',
        }),
        404
      );
    }

    const rating =
      f.average_rating != null && Number(f.average_rating) > 0
        ? ` ★ ${Number(f.average_rating).toFixed(1)}`
        : '';
    const desc = `${f.sport_type} · ${f.address || 'Pickup games nearby'}${rating}`;

    const img =
      typeof f.image_url === 'string' && f.image_url.startsWith('http')
        ? f.image_url
        : DEFAULT_OG_IMAGE;

    const webOpen = `${origin}/facility/${f.id}${refWebFacility}`;
    const deepOpen = `pullup://facility/${f.id}${refDeepFac}`;

    return htmlResponse(
      pageHtml({
        title: `${esc(f.name)} — ${SITE_NAME}`,
        description: desc,
        canonical: webOpen,
        ogImage: img,
        bodyTitle: f.name,
        bodySubtitle: desc,
        openWebUrl: webOpen,
        deepLink: deepOpen,
        entityLabel: 'facility',
      })
    );
  }

  const { data: run, error: runErr } = await supabase
    .from('runs')
    .select(
      `
      id,
      format,
      start_time,
      max_players,
      status,
      facility:facilities (
        name,
        sport_type,
        address,
        image_url
      )
    `
    )
    .eq('id', id)
    .maybeSingle();

  if (runErr || !run) {
    return htmlResponse(
      pageHtml({
        title: `${SITE_NAME} — Run`,
        description: HOSTED_SPORTS_BLURB,
        canonical: `${origin}/`,
        ogImage: DEFAULT_OG_IMAGE,
        bodyTitle: 'Run',
        bodySubtitle: 'This game may have ended or the link is invalid.',
        openWebUrl: `${origin}/`,
        deepLink: 'pullup://',
        entityLabel: 'run',
      }),
      404
    );
  }

  const facility = run.facility as
    | { name: string; sport_type: string; address?: string | null; image_url?: string | null }
    | null
    | undefined;

  const facilityName = facility?.name || 'Pickup game';
  const start = new Date(run.start_time as string);
  const dateStr = start.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  let spots = '';
  const { count } = await supabase
    .from('run_participants')
    .select('id', { count: 'exact', head: true })
    .eq('run_id', id);

  const n = count ?? 0;
  const max = run.max_players as number;
  if (max > 0) {
    spots = ` · ${Math.max(0, max - n)} spots open`;
  }

  const statusNote =
    run.status === 'cancelled'
      ? ' (Cancelled)'
      : run.status === 'completed'
        ? ' (Completed)'
        : '';

  const description = `${run.format} at ${facilityName} · ${dateStr}${spots}${statusNote}`;

  const img =
    facility?.image_url && String(facility.image_url).startsWith('http')
      ? String(facility.image_url)
      : DEFAULT_OG_IMAGE;

  const webOpen = `${origin}/run-details?runId=${run.id}${refWeb}`;
  const deepOpen = `pullup://run-details?runId=${run.id}${refDeep}`;

  return htmlResponse(
    pageHtml({
      title: `${esc(run.format as string)} @ ${esc(facilityName)} — ${SITE_NAME}`,
      description,
      canonical: webOpen,
      ogImage: img,
      bodyTitle: `${run.format} @ ${facilityName}`,
      bodySubtitle: description,
      openWebUrl: webOpen,
      deepLink: deepOpen,
      entityLabel: 'run',
    })
  );
});
