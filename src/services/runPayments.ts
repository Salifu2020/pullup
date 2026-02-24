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

/** Extract error message from Edge Function non-2xx response */
async function getEdgeFunctionError(error: unknown): Promise<string> {
  const fallback = 'Payment request failed';
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: { text?: () => Promise<string>; status?: number } }).context;
    if (ctx && typeof ctx.text === 'function') {
      try {
        const text = await ctx.text();
        if (text) {
          const body = JSON.parse(text);
          if (body && typeof body.error === 'string') return body.error;
        }
      } catch (_) {}
    }
    const status = ctx?.status;
    if (typeof status === 'number') {
      if (status === 404) return 'Payment service not found. Deploy: supabase functions deploy create-payment-intent confirm-payment-and-join';
      if (status === 401) return 'Session expired. Please sign in again.';
      if (status === 500) return 'Payment server error. Check STRIPE_SECRET_KEY and function logs.';
    }
  }
  return (error as Error)?.message ?? fallback;
}

/**
 * Create a Stripe PaymentIntent for joining a paid run.
 * Returns client_secret for PaymentSheet.
 * Pass accessToken to ensure a fresh session is used (avoids 401 from stale tokens).
 */
export async function createPaymentIntent(
  runId: string,
  accessToken?: string | null
): Promise<CreatePaymentIntentResult> {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const { data, error } = await supabase.functions.invoke<CreatePaymentIntentResult & { error?: string }>(
    'create-payment-intent',
    { body: { run_id: runId }, headers }
  );

  if (error) {
    const msg = await getEdgeFunctionError(error);
    if (msg === 'Edge Function returned a non-2xx status code') {
      console.warn('[create-payment-intent] Raw error:', JSON.stringify({ name: (error as Error).name, hasContext: !!(error as { context?: unknown }).context }, null, 2));
    }
    throw new Error(msg);
  }
  if (!data?.client_secret) {
    throw new Error((data as any)?.error ?? 'Invalid response from payment server');
  }
  return data;
}

/**
 * After payment succeeds, verify with Stripe and add user to run.
 * Pass accessToken to ensure a fresh session is used.
 */
export async function confirmPaymentAndJoin(
  paymentIntentId: string,
  accessToken?: string | null
): Promise<{ success: boolean; already_joined?: boolean }> {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const { data, error } = await supabase.functions.invoke<{ success: boolean; already_joined?: boolean; error?: string }>(
    'confirm-payment-and-join',
    { body: { payment_intent_id: paymentIntentId }, headers }
  );

  if (error) {
    const msg = await getEdgeFunctionError(error);
    if (msg === 'Edge Function returned a non-2xx status code') {
      console.warn('[confirm-payment-and-join] Raw error:', JSON.stringify({ name: (error as Error).name, hasContext: !!(error as { context?: unknown }).context }, null, 2));
    }
    throw new Error(msg);
  }
  if ((data as any)?.error) {
    throw new Error((data as any).error);
  }
  return data ?? { success: false };
}
