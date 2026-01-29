-- Add skill_level column to users table
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS skill_level TEXT CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'pro'));

-- Add skill_level column to runs table (optional, for skill-based runs)
ALTER TABLE public.runs
ADD COLUMN IF NOT EXISTS skill_level TEXT CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'pro', 'all'));

-- Create index for skill level queries
CREATE INDEX IF NOT EXISTS idx_users_skill_level ON public.users(skill_level);
CREATE INDEX IF NOT EXISTS idx_runs_skill_level ON public.runs(skill_level);

-- Update existing users to have a default skill level (optional - can be null)
-- Uncomment if you want to set a default for existing users:
-- UPDATE public.users SET skill_level = 'intermediate' WHERE skill_level IS NULL;
