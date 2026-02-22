/**
 * Run payment service — Stripe integration for paid runs
 *
 * Setup:
 * 1. Add STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY to Supabase Edge Function secrets
 * 2. Deploy: supabase functions deploy create-payment-intent confirm-payment-and-join
 * 3. Install: npx expo install @stripe/stripe-react-native
 */

import { supabase } from './supabase';

export interface CreatePaymentIntentResult {
  client_secret: string;
  publishable_key?: string;
}

/**
 * Create a Stripe PaymentIntent for joining a paid run.
 * Returns client_secret for PaymentSheet.
 */
export async function createPaymentIntent(runId: string): Promise<CreatePaymentIntentResult> {
  const { data, error } = await supabase.functions.invoke<CreatePaymentIntentResult & { error?: string }>(
    'create-payment-intent',
    { body: { run_id: runId } }
  );

  if (error) {
    throw new Error(error.message ?? 'Failed to create payment intent');
  }
  if (!data?.client_secret) {
    throw new Error((data as any)?.error ?? 'Invalid response from payment server');
  }
  return data;
}

/**
 * After payment succeeds, verify with Stripe and add user to run.
 */
export async function confirmPaymentAndJoin(
  paymentIntentId: string
): Promise<{ success: boolean; already_joined?: boolean }> {
  const { data, error } = await supabase.functions.invoke<{ success: boolean; already_joined?: boolean; error?: string }>(
    'confirm-payment-and-join',
    { body: { payment_intent_id: paymentIntentId } }
  );

  if (error) {
    throw new Error(error.message ?? 'Failed to confirm payment');
  }
  if ((data as any)?.error) {
    throw new Error((data as any).error);
  }
  return data ?? { success: false };
}
