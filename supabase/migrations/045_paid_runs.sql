-- Paid runs: players must pay to join
-- Adds price to runs and records payments (Stripe)

-- Add price_cents to runs (e.g. 500 = $5.00)
ALTER TABLE public.runs
ADD COLUMN IF NOT EXISTS price_cents INTEGER NOT NULL DEFAULT 500;

-- Constraint: price must be >= 0 (ignore if exists)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'runs_price_non_negative') THEN
    ALTER TABLE public.runs ADD CONSTRAINT runs_price_non_negative CHECK (price_cents >= 0);
  END IF;
END $$;

-- Run payments: links a Stripe payment to a run participation
CREATE TABLE IF NOT EXISTS public.run_payments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  amount_cents INTEGER NOT NULL,
  stripe_payment_intent_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  UNIQUE(run_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_run_payments_run_id ON public.run_payments(run_id);
CREATE INDEX IF NOT EXISTS idx_run_payments_user_id ON public.run_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_run_payments_stripe ON public.run_payments(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;

ALTER TABLE public.run_payments ENABLE ROW LEVEL SECURITY;

-- Users can view their own payments only
CREATE POLICY "Users can view own payments"
  ON public.run_payments FOR SELECT
  USING (auth.uid() = user_id);

-- Inserts/updates/deletes done by Edge Function with service role (bypasses RLS)
