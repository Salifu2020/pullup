-- Add DELETE policies for admins

-- Allow admins to delete facilities
DROP POLICY IF EXISTS "Admins can delete facilities" ON public.facilities;
CREATE POLICY "Admins can delete facilities"
  ON public.facilities FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

-- Allow admins to delete runs
DROP POLICY IF EXISTS "Admins can delete runs" ON public.runs;
CREATE POLICY "Admins can delete runs"
  ON public.runs FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));
