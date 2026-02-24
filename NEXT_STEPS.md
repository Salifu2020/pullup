# Next Steps — PullUp

Prioritized roadmap after getting paid runs working.

---

## Immediate (Payment & Data Layer)

1. **Apply migration 046** — Run it in Supabase Dashboard → SQL Editor if you haven't. This enforces payment at the DB level so unpaid joins are rejected even if the client is bypassed.

2. **Switch to Stripe live mode** — When ready for real users, update to live keys (`pk_live_...` / `sk_live_...`) in `.env.local` and Supabase secrets.

3. **Stripe webhooks** — Deploy `stripe-webhook` and configure in Stripe Dashboard. See PAYMENT_SETUP.md §5.

---

## App & UX

4. **End-to-end testing** — Create a paid run → pay as another user → verify you're joined → leave run. Confirm the flow feels right.

5. **Refund policy** — Decide whether "Leave game" on a paid run triggers a refund (full, partial, or none) and implement if needed.

6. **Payment history** — Add a screen (Profile/Settings) where users can see past payments.

---

## Production Readiness

7. **Error tracking** — Ensure `src/services/errorTracking.ts` is wired to log payment errors in production.

8. **Store review** — After successful payments, trigger `src/services/storeReview.ts` to prompt for app store reviews.

---

## Other Roadmap

- Review `UI_AND_FEATURE_IMPROVEMENTS.md` and `MARKETING_AND_MONETIZATION.md` for feature ideas and monetization strategies.

- Verify messaging, notifications, and other recent features are polished and tested.

---

**Priority:** Apply migration 046 if you haven't—it's the security backbone for paid runs.
