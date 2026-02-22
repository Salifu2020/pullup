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

```bash
supabase functions deploy create-payment-intent
supabase functions deploy confirm-payment-and-join
```

## 5. Stripe Provider (Optional for Apple Pay)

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
