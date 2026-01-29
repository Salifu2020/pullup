-- Music Integration - Spotify, Audiomack, Apple Music
-- Allows users to share game day playlists with their runs

-- User music profiles (connected accounts)
CREATE TABLE IF NOT EXISTS public.user_music_profiles (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('spotify', 'audiomack', 'apple_music')),
  username TEXT,
  profile_url TEXT,
  is_connected BOOLEAN DEFAULT false NOT NULL,
  connected_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE(user_id, platform)
);

-- Run playlists (playlists shared for specific runs)
CREATE TABLE IF NOT EXISTS public.run_playlists (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('spotify', 'audiomack', 'apple_music')),
  playlist_id TEXT NOT NULL,
  playlist_url TEXT NOT NULL,
  playlist_name TEXT NOT NULL,
  playlist_image TEXT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE(run_id, playlist_url)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_music_profiles_user_id ON public.user_music_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_music_profiles_platform ON public.user_music_profiles(platform);
CREATE INDEX IF NOT EXISTS idx_run_playlists_run_id ON public.run_playlists(run_id);
CREATE INDEX IF NOT EXISTS idx_run_playlists_user_id ON public.run_playlists(user_id);
CREATE INDEX IF NOT EXISTS idx_run_playlists_platform ON public.run_playlists(platform);

-- Enable RLS
ALTER TABLE public.user_music_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.run_playlists ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_music_profiles

-- Users can view their own music profiles
CREATE POLICY "Users can view own music profiles"
  ON public.user_music_profiles FOR SELECT
  USING (auth.uid() = user_id);

-- Users can create their own music profiles
CREATE POLICY "Users can create own music profiles"
  ON public.user_music_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own music profiles
CREATE POLICY "Users can update own music profiles"
  ON public.user_music_profiles FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can delete their own music profiles
CREATE POLICY "Users can delete own music profiles"
  ON public.user_music_profiles FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for run_playlists

-- Anyone can view run playlists
CREATE POLICY "Anyone can view run playlists"
  ON public.run_playlists FOR SELECT
  USING (true);

-- Authenticated users can add playlists to runs
CREATE POLICY "Authenticated users can add playlists"
  ON public.run_playlists FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own playlists
CREATE POLICY "Users can update own playlists"
  ON public.run_playlists FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can delete their own playlists
CREATE POLICY "Users can delete own playlists"
  ON public.run_playlists FOR DELETE
  USING (auth.uid() = user_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_music_profile_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
CREATE TRIGGER trg_update_music_profile_updated_at
BEFORE UPDATE ON public.user_music_profiles
FOR EACH ROW EXECUTE FUNCTION public.update_music_profile_updated_at();

-- Comments
COMMENT ON TABLE public.user_music_profiles IS 'Stores user connected music platform profiles (Spotify, Audiomack, Apple Music)';
COMMENT ON TABLE public.run_playlists IS 'Stores playlists shared for specific runs/game days';
COMMENT ON COLUMN public.user_music_profiles.platform IS 'Music platform: spotify, audiomack, or apple_music';
COMMENT ON COLUMN public.run_playlists.playlist_id IS 'Platform-specific playlist identifier';
COMMENT ON COLUMN public.run_playlists.playlist_url IS 'Full URL to the playlist';
