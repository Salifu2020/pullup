-- Stripe webhooks: add disputed status and payment notification types

-- 1. Add 'disputed' to run_payments status (for charge.dispute.* events)
ALTER TABLE public.run_payments DROP CONSTRAINT IF EXISTS run_payments_status_check;
ALTER TABLE public.run_payments
  ADD CONSTRAINT run_payments_status_check CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded', 'disputed'));

-- 2. Add payment notification types for in-app alerts
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check CHECK (type IN (
    'run_starting',
    'participant_joined',
    'run_cancelled',
    'check_in_success',
    'run_full',
    'almost_full',
    'comment_reply',
    'direct_message',
    'weather_alert',
    'payment_failed',
    'payment_refunded',
    'payment_disputed'
  ));
