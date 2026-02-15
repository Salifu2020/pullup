-- Achievements / Badges system

CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#FFD700',
  category TEXT NOT NULL DEFAULT 'general', -- general, social, organizer, explorer, streak
  threshold INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, achievement_id)
);

-- Seed default achievements
INSERT INTO public.achievements (key, title, description, icon, color, category, threshold, display_order) VALUES
  ('first_game', 'First Game', 'Join your first pickup game', 'basketball', '#34C759', 'general', 1, 1),
  ('ten_games', 'Regular', 'Join 10 games', 'medal', '#007AFF', 'general', 10, 2),
  ('fifty_games', 'Veteran', 'Join 50 games', 'trophy', '#FFD700', 'general', 50, 3),
  ('hundred_games', 'Legend', 'Join 100 games', 'star', '#AF52DE', 'general', 100, 4),
  ('first_organizer', 'Game Maker', 'Create your first run', 'add-circle', '#34C759', 'organizer', 1, 10),
  ('five_organizer', 'Organizer', 'Create 5 runs', 'calendar', '#007AFF', 'organizer', 5, 11),
  ('twenty_organizer', 'Community Leader', 'Create 20 runs', 'megaphone', '#FF9500', 'organizer', 20, 12),
  ('social_butterfly', 'Social Butterfly', 'Connect with 10 friends', 'people', '#5ac8fa', 'social', 10, 20),
  ('squad_builder', 'Squad Builder', 'Connect with 25 friends', 'people-circle', '#007AFF', 'social', 25, 21),
  ('all_star', 'All-Star', 'Achieve 4.5+ average player rating', 'star', '#FFD700', 'general', 1, 30),
  ('four_week_streak', 'On Fire', 'Maintain a 4-week play streak', 'flame', '#FF9500', 'streak', 4, 40),
  ('eight_week_streak', 'Iron Streak', 'Maintain an 8-week play streak', 'flame', '#FF3B30', 'streak', 8, 41),
  ('explorer', 'Explorer', 'Play at 5 different facilities', 'compass', '#5ac8fa', 'explorer', 5, 50),
  ('globetrotter', 'Globetrotter', 'Play at 10 different facilities', 'globe', '#34C759', 'explorer', 10, 51),
  ('early_bird', 'Early Bird', 'Play a game before 9 AM', 'sunny', '#FFD700', 'general', 1, 60),
  ('night_owl', 'Night Owl', 'Play a game after 9 PM', 'moon', '#AF52DE', 'general', 1, 61),
  ('perfect_attendance', 'Perfect Attendance', 'Check in to 10 consecutive games', 'checkmark-circle', '#34C759', 'general', 10, 70)
ON CONFLICT (key) DO NOTHING;

-- RLS Policies
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Achievements are viewable by everyone" ON public.achievements
  FOR SELECT USING (true);

CREATE POLICY "User achievements are viewable by everyone" ON public.user_achievements
  FOR SELECT USING (true);

CREATE POLICY "Users can earn achievements" ON public.user_achievements
  FOR INSERT WITH CHECK (auth.uid() = user_id);
