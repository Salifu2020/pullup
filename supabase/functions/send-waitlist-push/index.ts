// Sends push notifications when a waitlist user gets a spot (participant_joined with auto_filled)
// Invoked by Database Webhook on notifications INSERT when type = 'participant_joined'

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
    if (record.type !== 'participant_joined') {
      return new Response(JSON.stringify({ received: true, skipped: 'wrong_type' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Only send push for waitlist auto-fill (spot opened, user was promoted from waitlist)
    const data = (record.data || {}) as Record<string, unknown>;
    if (data.auto_filled !== true) {
      return new Response(JSON.stringify({ received: true, skipped: 'not_waitlist_auto_fill' }), {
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
      .select('participant_joined')
      .eq('user_id', record.user_id)
      .maybeSingle();

    if (prefs?.participant_joined === false) {
      return new Response(
        JSON.stringify({ received: true, skipped: 'pref_disabled_participant_joined' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const title = record.title || 'Spot Available!';
    const body = record.message || "A spot opened up in a run you were waiting for. You've been automatically added!";

    const runId = data.run_id as string | undefined;

    const messages = tokens.map((row: { token: string }) => ({
      to: row.token,
      sound: 'default' as const,
      title,
      body,
      priority: 'high' as const,
      channelId: 'default',
      data: {
        type: 'participant_joined',
        run_id: runId,
        runId,
        notification_id: record.id,
      },
    }));

    const expoRes = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip, deflate',
      },
      body: JSON.stringify(messages),
    });

    const expoData = await expoRes.json();

    return new Response(
      JSON.stringify({
        received: true,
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
