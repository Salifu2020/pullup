-- Re-assert: only admins may create runs (player Host UI removed in app).
-- Idempotent with migration 002.

DROP POLICY IF EXISTS "Users can create runs" ON public.runs;
DROP POLICY IF EXISTS "Admins can create runs" ON public.runs;
CREATE POLICY "Admins can create runs"
  ON public.runs FOR INSERT
  WITH CHECK (
    auth.uid() = created_by
    AND EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid())
  );

COMMENT ON POLICY "Admins can create runs" ON public.runs IS
  'Match calendar is admin-controlled; players join only.';
