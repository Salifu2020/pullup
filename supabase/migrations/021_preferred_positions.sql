-- Migration: Preferred Positions
-- Description: Allow users to set their preferred playing positions for different sports

-- Create sport_positions reference table (predefined positions per sport)
CREATE TABLE IF NOT EXISTS public.sport_positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sport_type VARCHAR(100) NOT NULL,
    position_name VARCHAR(100) NOT NULL,
    position_code VARCHAR(20) NOT NULL,
    display_order INTEGER DEFAULT 0,
    description TEXT,
    
    UNIQUE(sport_type, position_code)
);

-- Create user_positions table (user's preferred positions)
CREATE TABLE IF NOT EXISTS public.user_positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    sport_type VARCHAR(100) NOT NULL,
    position_id UUID NOT NULL REFERENCES public.sport_positions(id) ON DELETE CASCADE,
    preference_level INTEGER DEFAULT 1 CHECK (preference_level BETWEEN 1 AND 3), -- 1 = primary, 2 = secondary, 3 = can play
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(user_id, sport_type, position_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sport_positions_sport_type ON public.sport_positions(sport_type);
CREATE INDEX IF NOT EXISTS idx_user_positions_user_id ON public.user_positions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_positions_sport_type ON public.user_positions(sport_type);

-- Enable RLS
ALTER TABLE public.sport_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_positions ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can view sport positions" ON public.sport_positions;
DROP POLICY IF EXISTS "Admins can manage sport positions" ON public.sport_positions;
DROP POLICY IF EXISTS "Users can view all user positions" ON public.user_positions;
DROP POLICY IF EXISTS "Users can manage their own positions" ON public.user_positions;
DROP POLICY IF EXISTS "Users can update their own positions" ON public.user_positions;
DROP POLICY IF EXISTS "Users can delete their own positions" ON public.user_positions;

-- RLS Policies for sport_positions (read-only for most users)
CREATE POLICY "Anyone can view sport positions"
    ON public.sport_positions FOR SELECT
    USING (true);

CREATE POLICY "Admins can manage sport positions"
    ON public.sport_positions FOR ALL
    USING (EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()));

-- RLS Policies for user_positions
CREATE POLICY "Users can view all user positions"
    ON public.user_positions FOR SELECT
    USING (true);

CREATE POLICY "Users can manage their own positions"
    ON public.user_positions FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own positions"
    ON public.user_positions FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own positions"
    ON public.user_positions FOR DELETE
    USING (user_id = auth.uid());

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_user_positions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_user_positions_updated_at ON public.user_positions;
CREATE TRIGGER trigger_user_positions_updated_at
    BEFORE UPDATE ON public.user_positions
    FOR EACH ROW
    EXECUTE FUNCTION update_user_positions_updated_at();

-- Insert predefined positions for common sports

-- Basketball positions
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Basketball', 'Point Guard', 'PG', 1, 'Primary ball handler, runs the offense'),
('Basketball', 'Shooting Guard', 'SG', 2, 'Primary perimeter scorer'),
('Basketball', 'Small Forward', 'SF', 3, 'Versatile player, both ends'),
('Basketball', 'Power Forward', 'PF', 4, 'Physical inside player'),
('Basketball', 'Center', 'C', 5, 'Tallest player, rim protector')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Soccer/Football positions
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Soccer', 'Goalkeeper', 'GK', 1, 'Defends the goal'),
('Soccer', 'Center Back', 'CB', 2, 'Central defender'),
('Soccer', 'Full Back', 'FB', 3, 'Wide defender (left or right)'),
('Soccer', 'Defensive Midfielder', 'CDM', 4, 'Protects the defense'),
('Soccer', 'Central Midfielder', 'CM', 5, 'Box-to-box player'),
('Soccer', 'Attacking Midfielder', 'CAM', 6, 'Creative playmaker'),
('Soccer', 'Winger', 'W', 7, 'Wide attacker'),
('Soccer', 'Striker', 'ST', 8, 'Central forward, goal scorer')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Football (American) positions
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Football', 'Quarterback', 'QB', 1, 'Leads the offense'),
('Football', 'Running Back', 'RB', 2, 'Ball carrier'),
('Football', 'Wide Receiver', 'WR', 3, 'Pass catcher'),
('Football', 'Tight End', 'TE', 4, 'Blocker and receiver'),
('Football', 'Offensive Line', 'OL', 5, 'Protects quarterback'),
('Football', 'Defensive Line', 'DL', 6, 'Rushes passer'),
('Football', 'Linebacker', 'LB', 7, 'Tackles and covers'),
('Football', 'Cornerback', 'CB', 8, 'Covers receivers'),
('Football', 'Safety', 'S', 9, 'Last line of defense')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Volleyball positions
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Volleyball', 'Setter', 'S', 1, 'Runs the offense, sets the ball'),
('Volleyball', 'Outside Hitter', 'OH', 2, 'Primary attacker'),
('Volleyball', 'Middle Blocker', 'MB', 3, 'Blocks and quick attacks'),
('Volleyball', 'Opposite Hitter', 'OPP', 4, 'Right side attacker'),
('Volleyball', 'Libero', 'L', 5, 'Defensive specialist'),
('Volleyball', 'Defensive Specialist', 'DS', 6, 'Back row defender')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Hockey positions
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Hockey', 'Goaltender', 'G', 1, 'Defends the net'),
('Hockey', 'Defenseman', 'D', 2, 'Defensive player'),
('Hockey', 'Center', 'C', 3, 'Center ice forward'),
('Hockey', 'Left Wing', 'LW', 4, 'Left side forward'),
('Hockey', 'Right Wing', 'RW', 5, 'Right side forward')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Baseball/Softball positions
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Baseball', 'Pitcher', 'P', 1, 'Throws pitches'),
('Baseball', 'Catcher', 'C', 2, 'Receives pitches'),
('Baseball', 'First Base', '1B', 3, 'First baseman'),
('Baseball', 'Second Base', '2B', 4, 'Second baseman'),
('Baseball', 'Shortstop', 'SS', 5, 'Between second and third'),
('Baseball', 'Third Base', '3B', 6, 'Third baseman'),
('Baseball', 'Left Field', 'LF', 7, 'Left outfielder'),
('Baseball', 'Center Field', 'CF', 8, 'Center outfielder'),
('Baseball', 'Right Field', 'RF', 9, 'Right outfielder')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Tennis (for doubles)
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Tennis', 'Baseline Player', 'BL', 1, 'Plays from the baseline'),
('Tennis', 'Net Player', 'NET', 2, 'Plays at the net'),
('Tennis', 'All-Court', 'AC', 3, 'Versatile player')
ON CONFLICT (sport_type, position_code) DO NOTHING;

-- Pickleball
INSERT INTO public.sport_positions (sport_type, position_name, position_code, display_order, description) VALUES
('Pickleball', 'Left Side', 'LS', 1, 'Left side of court'),
('Pickleball', 'Right Side', 'RS', 2, 'Right side of court'),
('Pickleball', 'Flexible', 'FLEX', 3, 'Can play either side')
ON CONFLICT (sport_type, position_code) DO NOTHING;
