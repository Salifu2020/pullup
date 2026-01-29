-- Migration: Run Tags
-- Description: Add tags field to runs for categorization

-- Add tags column to runs table (using text array)
ALTER TABLE public.runs 
ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';

-- Add comment for documentation
COMMENT ON COLUMN public.runs.tags IS 'Array of tags describing the run (e.g., casual, competitive, beginners welcome)';

-- Create a GIN index for efficient tag searching/filtering
CREATE INDEX IF NOT EXISTS idx_runs_tags ON public.runs USING GIN(tags);

-- Create a reference table of suggested tags (optional, helps with consistency)
CREATE TABLE IF NOT EXISTS public.run_tag_suggestions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tag_name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    description TEXT,
    icon TEXT, -- Ionicons icon name
    color TEXT DEFAULT '#007AFF', -- Hex color for the tag
    category TEXT DEFAULT 'general', -- Category: intensity, skill, social, equipment
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS on tag suggestions
ALTER TABLE public.run_tag_suggestions ENABLE ROW LEVEL SECURITY;

-- Everyone can view active tag suggestions
CREATE POLICY "Anyone can view active tag suggestions"
    ON public.run_tag_suggestions FOR SELECT
    USING (is_active = true);

-- Insert default tag suggestions
INSERT INTO public.run_tag_suggestions (tag_name, display_name, description, icon, color, category, display_order) VALUES
    -- Intensity tags
    ('casual', 'Casual', 'Relaxed, fun-focused gameplay', 'happy-outline', '#34C759', 'intensity', 1),
    ('competitive', 'Competitive', 'Serious, high-intensity play', 'flame-outline', '#FF3B30', 'intensity', 2),
    ('semi-competitive', 'Semi-Competitive', 'Mix of fun and competitive play', 'trending-up-outline', '#FF9500', 'intensity', 3),
    
    -- Skill level tags
    ('beginners-welcome', 'Beginners Welcome', 'Open to all skill levels', 'hand-left-outline', '#5856D6', 'skill', 10),
    ('intermediate', 'Intermediate+', 'Some experience preferred', 'fitness-outline', '#007AFF', 'skill', 11),
    ('advanced-only', 'Advanced Only', 'Experienced players only', 'trophy-outline', '#FFD700', 'skill', 12),
    
    -- Social tags
    ('new-players', 'New Players Encouraged', 'Great for meeting the group', 'people-outline', '#32ADE6', 'social', 20),
    ('regulars', 'Regulars Group', 'Established group of players', 'home-outline', '#AF52DE', 'social', 21),
    ('coed', 'Co-ed', 'Mixed gender play', 'male-female-outline', '#FF2D55', 'social', 22),
    ('mens', 'Mens', 'Mens only', 'male-outline', '#007AFF', 'social', 23),
    ('womens', 'Womens', 'Womens only', 'female-outline', '#FF2D55', 'social', 24),
    ('21-plus', '21+', 'Age 21 and over', 'wine-outline', '#8E8E93', 'social', 25),
    
    -- Equipment tags
    ('equipment-provided', 'Equipment Provided', 'Balls/equipment available', 'basketball-outline', '#30B0C7', 'equipment', 30),
    ('bring-equipment', 'Bring Your Own', 'Bring your own equipment', 'bag-outline', '#FF9500', 'equipment', 31),
    ('pinnies-provided', 'Pinnies Provided', 'Team jerseys/pinnies available', 'shirt-outline', '#34C759', 'equipment', 32),
    
    -- Special tags
    ('rain-or-shine', 'Rain or Shine', 'Weather will not cancel', 'rainy-outline', '#5AC8FA', 'special', 40),
    ('indoor', 'Indoor', 'Indoor venue', 'home-outline', '#8E8E93', 'special', 41),
    ('outdoor', 'Outdoor', 'Outdoor venue', 'sunny-outline', '#FFCC00', 'special', 42),
    ('late-night', 'Late Night', 'Late evening game', 'moon-outline', '#5856D6', 'special', 43),
    ('early-bird', 'Early Bird', 'Early morning game', 'sunny-outline', '#FF9500', 'special', 44)
ON CONFLICT (tag_name) DO NOTHING;
