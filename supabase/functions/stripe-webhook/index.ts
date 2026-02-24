// Stripe webhook handler: payment failures, refunds, disputes
// Requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Supabase secrets

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14?target=deno';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature',
};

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

  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

  if (!stripeSecret) {
    console.error('STRIPE_SECRET_KEY missing');
    return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET missing');
    return new Response(JSON.stringify({ error: 'Webhook secret not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const signature = req.headers.get('Stripe-Signature');
  if (!signature) {
    return new Response(JSON.stringify({ error: 'Missing Stripe-Signature' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const body = await req.text();
  let event: Stripe.Event;

  try {
    const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' });
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      webhookSecret,
      undefined
    );
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' });

  try {
    switch (event.type) {
      case 'payment_intent.payment_failed': {
        const pi = event.data.object as Stripe.PaymentIntent;
        const paymentIntentId = pi.id;
        const { error: updateError } = await supabase
          .from('run_payments')
          .update({ status: 'failed' })
          .eq('stripe_payment_intent_id', paymentIntentId);

        if (updateError) {
          console.error('run_payments update (failed):', updateError);
        } else {
          const metadata = pi.metadata as { user_id?: string; run_id?: string };
          if (metadata?.user_id) {
            await supabase.from('notifications').insert({
              user_id: metadata.user_id,
              type: 'payment_failed',
              title: 'Payment failed',
              message: 'Your payment for the run could not be processed. Please try again or use a different card.',
              data: { run_id: metadata.run_id },
            });
          }
        }
        break;
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntentId = typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : charge.payment_intent?.id;
        if (!paymentIntentId) break;

        const { data: payment, error: fetchError } = await supabase
          .from('run_payments')
          .select('user_id, run_id')
          .eq('stripe_payment_intent_id', paymentIntentId)
          .single();

        if (fetchError || !payment) {
          console.error('run_payments fetch (refund):', fetchError);
          break;
        }

        await supabase
          .from('run_payments')
          .update({ status: 'refunded' })
          .eq('stripe_payment_intent_id', paymentIntentId);

        await supabase.from('notifications').insert({
          user_id: payment.user_id,
          type: 'payment_refunded',
          title: 'Payment refunded',
          message: 'Your entry fee has been refunded to your original payment method.',
          data: { run_id: payment.run_id },
        });
        break;
      }

      case 'charge.dispute.created':
      case 'charge.dispute.updated': {
        const dispute = event.data.object as Stripe.Dispute;
        const paymentIntentId = dispute.payment_intent;
        if (!paymentIntentId) break;

        const { data: payment, error: fetchError } = await supabase
          .from('run_payments')
          .select('user_id, run_id')
          .eq('stripe_payment_intent_id', paymentIntentId)
          .single();

        if (fetchError || !payment) {
          console.error('run_payments fetch (dispute):', fetchError);
          break;
        }

        await supabase
          .from('run_payments')
          .update({ status: 'disputed' })
          .eq('stripe_payment_intent_id', paymentIntentId);

        await supabase.from('notifications').insert({
          user_id: payment.user_id,
          type: 'payment_disputed',
          title: 'Payment disputed',
          message: 'A dispute was filed on your payment. Our team will review and contact you if needed.',
          data: { run_id: payment.run_id, dispute_id: dispute.id },
        });
        break;
      }

      case 'charge.dispute.closed': {
        const dispute = event.data.object as Stripe.Dispute;
        const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id;
        if (!chargeId) break;

        const charge = await stripe.charges.retrieve(chargeId);
        const paymentIntentId = typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : charge.payment_intent?.id;
        if (!paymentIntentId) break;

        if (dispute.status === 'won') {
          await supabase
            .from('run_payments')
            .update({ status: 'succeeded' })
            .eq('stripe_payment_intent_id', paymentIntentId);
        } else {
          await supabase
            .from('run_payments')
            .update({ status: 'refunded' })
            .eq('stripe_payment_intent_id', paymentIntentId);
        }
        break;
      }

      default:
        console.log('Unhandled Stripe event:', event.type);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('stripe-webhook error:', err);
    return new Response(
      JSON.stringify({ error: err?.message ?? 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
