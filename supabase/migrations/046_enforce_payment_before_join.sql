-- Enforce payment before joining paid runs
-- RLS: Blocks client INSERT when run has price_cents > 0 unless user paid or is creator
-- (Service role used by Edge Functions bypasses RLS, so confirm-payment-and-join still works)
--
-- To apply: Supabase Dashboard > SQL Editor > paste and run, OR: supabase db push

-- Drop the permissive policy that allowed any user to join any run
DROP POLICY IF EXISTS "Users can join runs" ON public.run_participants;

-- New policy: allow join only for (1) free runs, (2) creator, or (3) has succeeded payment
CREATE POLICY "Users can join runs"
  ON public.run_participants FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND (
      EXISTS (
        SELECT 1 FROM public.runs r
        WHERE r.id = run_id
        AND COALESCE(r.price_cents, 500) <= 0
      )
      OR EXISTS (
        SELECT 1 FROM public.runs r
        WHERE r.id = run_id
        AND r.created_by = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.run_payments rp
        WHERE rp.run_id = run_id
        AND rp.user_id = auth.uid()
        AND rp.status = 'succeeded'
      )
    )
  );
