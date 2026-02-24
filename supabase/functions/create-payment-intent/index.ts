// Create Stripe PaymentIntent for joining a paid run
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14?target=deno';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeSecret) {
      return new Response(
        JSON.stringify({ error: 'Stripe not configured (STRIPE_SECRET_KEY missing)' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Use anon-key client with user's auth header for JWT validation (works with asymetric keys)
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);

    if (authError || !user) {
      console.error('Auth error:', authError?.message ?? 'No user');
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json().catch(() => ({}));
    const runId = body.run_id;
    if (!runId || typeof runId !== 'string') {
      return new Response(JSON.stringify({ error: 'run_id required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch run and verify price
    const { data: run, error: runError } = await supabase
      .from('runs')
      .select('id, price_cents, facility_id, facility:facilities(name)')
      .eq('id', runId)
      .single();

    if (runError || !run) {
      return new Response(JSON.stringify({ error: 'Run not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const priceCents = (run as any).price_cents ?? 500;
    if (priceCents <= 0) {
      return new Response(JSON.stringify({ error: 'Run has no entry fee' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if already joined
    const { data: existing } = await supabase
      .from('run_participants')
      .select('id')
      .eq('run_id', runId)
      .eq('user_id', user.id)
      .single();

    if (existing) {
      return new Response(JSON.stringify({ error: 'Already joined this run' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if already has pending/succeeded payment
    const { data: existingPayment } = await supabase
      .from('run_payments')
      .select('id, status')
      .eq('run_id', runId)
      .eq('user_id', user.id)
      .single();

    if (existingPayment?.status === 'succeeded') {
      return new Response(JSON.stringify({ error: 'Already paid for this run' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const facilityName = (run as any).facility?.name ?? 'Facility';
    const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' });

    const paymentIntent = await stripe.paymentIntents.create({
      amount: priceCents,
      currency: 'usd',
      automatic_payment_methods: { enabled: true },
      metadata: { run_id: runId, user_id: user.id },
      description: `PullUp: ${facilityName}`,
    });

    // Upsert run_payment record (pending)
    await supabase.from('run_payments').upsert(
      {
        run_id: runId,
        user_id: user.id,
        amount_cents: priceCents,
        stripe_payment_intent_id: paymentIntent.id,
        status: 'pending',
      },
      { onConflict: 'run_id,user_id' }
    );

    return new Response(
      JSON.stringify({
        client_secret: paymentIntent.client_secret,
        publishable_key: Deno.env.get('STRIPE_PUBLISHABLE_KEY') ?? undefined,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('create-payment-intent error:', err);
    return new Response(
      JSON.stringify({ error: err?.message ?? 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
