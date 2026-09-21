// Sends Expo push for high-signal notification inserts:
// - waitlist auto-fill (participant_joined + auto_filled)
// - run_starting (server enqueue)
// - friend_hosted_run (friend hosted nearby)
// Invoked by DB trigger notify_waitlist_push via pg_net.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-waitlist-push-secret',
};

function secretsMatch(provided: string | null, expected: string): boolean {
  if (!provided || provided.length !== expected.length) return false;
  const a = provided;
  const b = expected;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type PrefKey = 'participant_joined' | 'run_starting' | 'friend_hosted_run';

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema: string;
  record: {
    id?: string;
    user_id: string;
    type: string;
    title?: string;
    message?: string;
    data?: Record<string, unknown>;
  };
  old_record?: unknown;
}

function resolvePushIntent(record: WebhookPayload['record']): {
  prefKey: PrefKey;
  title: string;
  body: string;
} | null {
  const data = (record.data || {}) as Record<string, unknown>;

  if (record.type === 'participant_joined' && data.auto_filled === true) {
    return {
      prefKey: 'participant_joined',
      title: record.title || 'Spot Available!',
      body:
        record.message ||
        "A spot opened up in a run you were waiting for. You've been automatically added!",
    };
  }

  if (record.type === 'run_starting') {
    return {
      prefKey: 'run_starting',
      title: record.title || 'Run starting soon',
      body: record.message || 'A run you joined is about to start.',
    };
  }

  if (record.type === 'friend_hosted_run') {
    return {
      prefKey: 'friend_hosted_run',
      title: record.title || 'Friend hosted nearby',
      body: record.message || 'A friend just hosted a run near you.',
    };
  }

  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const expectedSecret = Deno.env.get('WAITLIST_PUSH_SECRET')?.trim() ?? '';
  if (!expectedSecret) {
    console.error('WAITLIST_PUSH_SECRET is not set');
    return new Response(JSON.stringify({ error: 'Push not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const providedSecret = req.headers.get('x-waitlist-push-secret');
  if (!secretsMatch(providedSecret, expectedSecret)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const payload = (await req.json()) as WebhookPayload;

    if (payload.type !== 'INSERT' || payload.table !== 'notifications') {
      return new Response(JSON.stringify({ received: true, skipped: 'not_insert' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { record } = payload;
    const intent = resolvePushIntent(record);
    if (!intent) {
      return new Response(JSON.stringify({ received: true, skipped: 'unsupported_type' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: tokens, error } = await supabase
      .from('device_tokens')
      .select('token')
      .eq('user_id', record.user_id)
      .eq('enabled', true);

    if (error || !tokens?.length) {
      return new Response(
        JSON.stringify({ received: true, skipped: 'no_tokens', count: 0 }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: prefs } = await supabase
      .from('user_notification_preferences')
      .select('participant_joined, run_starting, friend_hosted_run')
      .eq('user_id', record.user_id)
      .maybeSingle();

    if (prefs && prefs[intent.prefKey] === false) {
      return new Response(
        JSON.stringify({ received: true, skipped: `pref_disabled_${intent.prefKey}` }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = (record.data || {}) as Record<string, unknown>;
    const runId = data.run_id as string | undefined;

    const messages = tokens.map((row: { token: string }) => ({
      to: row.token,
      sound: 'default' as const,
      title: intent.title,
      body: intent.body,
      priority: 'high' as const,
      channelId: 'default',
      data: {
        type: record.type,
        run_id: runId,
        runId,
        notification_id: record.id,
        facility_id: data.facility_id,
      },
    }));

    const expoRes = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
      },
      body: JSON.stringify(messages),
    });

    const expoData = await expoRes.json();

    return new Response(
      JSON.stringify({
        received: true,
        kind: intent.prefKey,
        pushed: messages.length,
        expo_response: expoData,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err: unknown) {
    console.error('send-waitlist-push error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
