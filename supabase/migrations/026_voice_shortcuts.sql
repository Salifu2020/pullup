-- Voice Assistant Shortcuts
-- Stores user preferences for Siri/Google Assistant voice shortcuts

CREATE TABLE IF NOT EXISTS public.user_voice_shortcuts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  shortcut_type TEXT NOT NULL,
  is_enabled BOOLEAN DEFAULT false NOT NULL,
  custom_phrase TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE(user_id, shortcut_type)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_voice_shortcuts_user_id ON public.user_voice_shortcuts(user_id);
CREATE INDEX IF NOT EXISTS idx_user_voice_shortcuts_type ON public.user_voice_shortcuts(shortcut_type);

-- Enable RLS
ALTER TABLE public.user_voice_shortcuts ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view their own shortcuts
CREATE POLICY "Users can view own shortcuts"
  ON public.user_voice_shortcuts FOR SELECT
  USING (auth.uid() = user_id);

-- Users can create their own shortcuts
CREATE POLICY "Users can create own shortcuts"
  ON public.user_voice_shortcuts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own shortcuts
CREATE POLICY "Users can update own shortcuts"
  ON public.user_voice_shortcuts FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can delete their own shortcuts
CREATE POLICY "Users can delete own shortcuts"
  ON public.user_voice_shortcuts FOR DELETE
  USING (auth.uid() = user_id);

-- Function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_voice_shortcuts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER trg_update_voice_shortcuts_updated_at
BEFORE UPDATE ON public.user_voice_shortcuts
FOR EACH ROW EXECUTE FUNCTION public.update_voice_shortcuts_updated_at();

-- Comments
COMMENT ON TABLE public.user_voice_shortcuts IS 'Stores user preferences for Siri/Google Assistant voice shortcuts';
COMMENT ON COLUMN public.user_voice_shortcuts.shortcut_type IS 'Type of shortcut: find_games, upcoming_runs, check_in, create_run, view_facility, view_friends, view_notifications';
COMMENT ON COLUMN public.user_voice_shortcuts.is_enabled IS 'Whether the user has enabled this shortcut';
COMMENT ON COLUMN public.user_voice_shortcuts.custom_phrase IS 'Custom phrase the user wants to use for this shortcut';
