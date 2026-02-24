# Paid Runs — Setup Guide

Players must pay to join runs. This guide covers configuring Stripe for the PullUp app.

## Overview

- **Run organizers** set an entry fee ($3–$20) when creating a run.
- **Organizers** join their own runs for free.
- **Other players** pay via Stripe Payment Sheet before joining.
- Default price: $5 (500 cents) for new runs.

## 1. Database

Run the migration:

```bash
supabase db push
# or: supabase migration up
```

This adds:
- `runs.price_cents` (default 500)
- `run_payments` table for Stripe payment records
- **Migration 046**: RLS policy that blocks unpaid joins for paid runs (required for enforcement)
- **Migration 047**: `disputed` status for run_payments; payment notification types (payment_failed, payment_refunded, payment_disputed)

## 2. Stripe Account

1. Create a [Stripe account](https://dashboard.stripe.com/register) (use Test mode for development).
2. Get your API keys: Dashboard → Developers → API keys.
3. You need:
   - **Publishable key** (pk_test_... or pk_live_...)
   - **Secret key** (sk_test_... or sk_live_...)

## 3. Environment Variables

### Client (Expo)

Add to `.env` or `.env.local`:

```
EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_your_key_here
```

### Supabase Edge Functions

Set secrets for the Edge Functions:

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_test_your_key_here
supabase secrets set STRIPE_PUBLISHABLE_KEY=pk_test_your_key_here  # optional, returned to client
```

## 4. Deploy Edge Functions

The project's `supabase/config.toml` sets `verify_jwt = false` for payment functions so JWT validation happens inside the function (avoids gateway 401 with asymmetric JWTs). Auth is still enforced via `getUser()`.

```bash
npx supabase functions deploy create-payment-intent --project-ref YOUR_PROJECT_REF
npx supabase functions deploy confirm-payment-and-join --project-ref YOUR_PROJECT_REF
```

## 5. Stripe Webhooks (Recommended)

Handles payment failures, refunds, and disputes. Updates `run_payments` status and notifies users in-app.

### 5a. Deploy the webhook function

```bash
npx supabase functions deploy stripe-webhook --project-ref YOUR_PROJECT_REF
```

### 5b. Get the webhook URL

Your webhook URL (replace `YOUR_PROJECT_REF` with your Supabase project ref):

```
https://YOUR_PROJECT_REF.supabase.co/functions/v1/stripe-webhook
```

### 5c. Create the webhook in Stripe Dashboard

1. Go to [Stripe Dashboard → Developers → Webhooks](https://dashboard.stripe.com/webhooks)
2. Click **Add endpoint**
3. **Endpoint URL**: paste the URL above
4. **Events to listen to**: select these events:
   - `payment_intent.payment_failed`
   - `charge.refunded`
   - `charge.dispute.created`
   - `charge.dispute.updated`
   - `charge.dispute.closed`
5. Click **Add endpoint**
6. Reveal the **Signing secret** (starts with `whsec_`) and copy it

### 5d. Add the webhook secret to Supabase

```bash
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_your_signing_secret --project-ref YOUR_PROJECT_REF
```

## 6. Stripe Provider (Optional for Apple Pay)

If using Apple Pay, add a [Merchant ID](https://stripe.com/docs/apple-pay) and configure in `app.json`:

```json
{
  "expo": {
    "plugins": [
      ["@stripe/stripe-react-native", {
        "merchantIdentifier": "merchant.com.pullup.app",
        "enableGooglePay": true
      }]
    ]
  }
}
```

Then run `npx expo prebuild` (if using a development build).

## 6. Verify

1. Create a run with an entry fee (Create Run → Entry Fee step).
2. As a different user, open the run and tap "Join Game".
3. The Pay to Join modal should open.
4. Complete a test payment (use card `4242 4242 4242 4242` in Test mode).

## Troubleshooting

| Issue | Fix |
|-------|-----|
| "Stripe not configured" | Set `STRIPE_SECRET_KEY` in Supabase secrets |
| "Invalid response from payment server" | Check Edge Function logs: `supabase functions logs create-payment-intent` |
| Payment sheet doesn't open | Ensure `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` is set in client env |
| RLS errors on run_payments | Edge Functions use service role and bypass RLS |
| Joining without payment succeeds | Run migration 046 (`046_enforce_payment_before_join.sql`). In Supabase Dashboard: SQL Editor → paste migration → Run |
| "Edge Function returned a non-2xx status code" | The app now shows the real error. Common causes: (1) `STRIPE_SECRET_KEY` not set in Supabase secrets, (2) Edge Functions not deployed, (3) user missing from `public.users` (sign up creates auth user; ensure `public.users` row exists). Check logs: `supabase functions logs create-payment-intent` and `supabase functions logs confirm-payment-and-join` |
| Webhook signature verification failed | Ensure `STRIPE_WEBHOOK_SECRET` is set in Supabase secrets and matches the signing secret from your Stripe webhook endpoint |
