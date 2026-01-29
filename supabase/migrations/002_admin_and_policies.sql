-- Admins table: seed this with your user_id to become an admin
CREATE TABLE IF NOT EXISTS public.admins (
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- Anyone can read admins? Usually no. Keep it readable only to authed users (for client-side gating).
DROP POLICY IF EXISTS "Authed users can read admins" ON public.admins;
CREATE POLICY "Authed users can read admins"
  ON public.admins FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Only service role / DB owner should insert admins via dashboard/SQL Editor.
-- (No INSERT policy means clients cannot grant themselves admin.)

-- Tighten creation rights: only admins can create facilities and runs

-- Facilities: allow admin insert/update
DROP POLICY IF EXISTS "Admins can create facilities" ON public.facilities;
CREATE POLICY "Admins can create facilities"
  ON public.facilities FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admins can update facilities" ON public.facilities;
CREATE POLICY "Admins can update facilities"
  ON public.facilities FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

-- Runs: remove user-create policy, add admin-create
DROP POLICY IF EXISTS "Users can create runs" ON public.runs;
DROP POLICY IF EXISTS "Admins can create runs" ON public.runs;
CREATE POLICY "Admins can create runs"
  ON public.runs FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));

-- Runs: allow admin update (optional)
DROP POLICY IF EXISTS "Admins can update runs" ON public.runs;
CREATE POLICY "Admins can update runs"
  ON public.runs FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid()));
