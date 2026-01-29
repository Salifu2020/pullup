-- Player ratings & reviews
CREATE TABLE IF NOT EXISTS public.player_ratings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  rater_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  rated_user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE NOT NULL,
  overall_rating INTEGER NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  sportsmanship_rating INTEGER CHECK (sportsmanship_rating BETWEEN 1 AND 5),
  skill_rating INTEGER CHECK (skill_rating BETWEEN 1 AND 5),
  punctuality_rating INTEGER CHECK (punctuality_rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE (rater_id, rated_user_id, run_id),
  CHECK (rater_id != rated_user_id)
);

CREATE INDEX IF NOT EXISTS idx_player_ratings_rated_user ON public.player_ratings(rated_user_id);
CREATE INDEX IF NOT EXISTS idx_player_ratings_rater_user ON public.player_ratings(rater_id);
CREATE INDEX IF NOT EXISTS idx_player_ratings_run_id ON public.player_ratings(run_id);

ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;

-- Users can view ratings about them or ratings they've given
CREATE POLICY "Users can view player ratings"
  ON public.player_ratings FOR SELECT
  USING (auth.uid() = rater_id OR auth.uid() = rated_user_id);

-- Users can insert their own ratings
CREATE POLICY "Users can insert player ratings"
  ON public.player_ratings FOR INSERT
  WITH CHECK (auth.uid() = rater_id);

-- Users can update/delete their own ratings
CREATE POLICY "Users can update own player ratings"
  ON public.player_ratings FOR UPDATE
  USING (auth.uid() = rater_id);

CREATE POLICY "Users can delete own player ratings"
  ON public.player_ratings FOR DELETE
  USING (auth.uid() = rater_id);

-- Update updated_at on changes
CREATE OR REPLACE FUNCTION public.update_player_rating_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_player_rating_updated_at
BEFORE UPDATE ON public.player_ratings
FOR EACH ROW EXECUTE FUNCTION public.update_player_rating_updated_at();

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.player_ratings;
