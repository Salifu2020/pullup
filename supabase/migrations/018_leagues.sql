-- Migration: Leagues Support
-- Description: Add support for ongoing leagues with standings, seasons, and member management

-- Create leagues table
CREATE TABLE IF NOT EXISTS public.leagues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    sport_type VARCHAR(100) NOT NULL,
    image_url TEXT,
    
    -- League settings
    is_private BOOLEAN DEFAULT false,
    max_members INTEGER DEFAULT 50,
    
    -- Scoring settings
    points_per_win INTEGER DEFAULT 3,
    points_per_draw INTEGER DEFAULT 1,
    points_per_loss INTEGER DEFAULT 0,
    points_per_attendance INTEGER DEFAULT 1,
    
    -- Season settings
    season_name VARCHAR(100),
    season_start_date DATE,
    season_end_date DATE,
    
    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived', 'draft')),
    
    -- Ownership
    created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create league members table
CREATE TABLE IF NOT EXISTS public.league_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id UUID NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    
    -- Role in league
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
    
    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'banned', 'pending')),
    
    -- Timestamps
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(league_id, user_id)
);

-- Create league standings table (denormalized for performance)
CREATE TABLE IF NOT EXISTS public.league_standings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id UUID NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    
    -- Stats
    points INTEGER DEFAULT 0,
    wins INTEGER DEFAULT 0,
    draws INTEGER DEFAULT 0,
    losses INTEGER DEFAULT 0,
    games_played INTEGER DEFAULT 0,
    attendance_count INTEGER DEFAULT 0,
    
    -- Calculated fields
    win_rate DECIMAL(5,2) DEFAULT 0,
    
    -- Ranking
    rank INTEGER,
    previous_rank INTEGER,
    
    -- Season tracking
    season_name VARCHAR(100),
    
    -- Timestamps
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(league_id, user_id, season_name)
);

-- Create league runs table (links runs to leagues)
CREATE TABLE IF NOT EXISTS public.league_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id UUID NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
    run_id UUID NOT NULL REFERENCES public.runs(id) ON DELETE CASCADE,
    
    -- Match type
    match_type VARCHAR(20) DEFAULT 'regular' CHECK (match_type IN ('regular', 'playoff', 'final', 'friendly')),
    
    -- Results (optional - for team-based scoring)
    team_a_score INTEGER,
    team_b_score INTEGER,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(league_id, run_id)
);

-- Create league invites table
CREATE TABLE IF NOT EXISTS public.league_invites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id UUID NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
    
    -- Invite can be for a specific user or a code
    invited_user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    invite_code VARCHAR(20),
    
    -- Status
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
    
    -- Metadata
    invited_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(league_id, invited_user_id),
    UNIQUE(invite_code)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_leagues_created_by ON public.leagues(created_by);
CREATE INDEX IF NOT EXISTS idx_leagues_sport_type ON public.leagues(sport_type);
CREATE INDEX IF NOT EXISTS idx_leagues_status ON public.leagues(status);

CREATE INDEX IF NOT EXISTS idx_league_members_league_id ON public.league_members(league_id);
CREATE INDEX IF NOT EXISTS idx_league_members_user_id ON public.league_members(user_id);
CREATE INDEX IF NOT EXISTS idx_league_members_status ON public.league_members(status);

CREATE INDEX IF NOT EXISTS idx_league_standings_league_id ON public.league_standings(league_id);
CREATE INDEX IF NOT EXISTS idx_league_standings_user_id ON public.league_standings(user_id);
CREATE INDEX IF NOT EXISTS idx_league_standings_rank ON public.league_standings(league_id, rank);
CREATE INDEX IF NOT EXISTS idx_league_standings_points ON public.league_standings(league_id, points DESC);

CREATE INDEX IF NOT EXISTS idx_league_runs_league_id ON public.league_runs(league_id);
CREATE INDEX IF NOT EXISTS idx_league_runs_run_id ON public.league_runs(run_id);

CREATE INDEX IF NOT EXISTS idx_league_invites_league_id ON public.league_invites(league_id);
CREATE INDEX IF NOT EXISTS idx_league_invites_invited_user_id ON public.league_invites(invited_user_id);
CREATE INDEX IF NOT EXISTS idx_league_invites_invite_code ON public.league_invites(invite_code);

-- Enable RLS
ALTER TABLE public.leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_standings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_invites ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (for re-running migration)
DROP POLICY IF EXISTS "Public leagues are viewable by everyone" ON public.leagues;
DROP POLICY IF EXISTS "Users can create leagues" ON public.leagues;
DROP POLICY IF EXISTS "League owners and admins can update" ON public.leagues;
DROP POLICY IF EXISTS "League owners can delete" ON public.leagues;

DROP POLICY IF EXISTS "League members are viewable by league members" ON public.league_members;
DROP POLICY IF EXISTS "Users can join public leagues" ON public.league_members;
DROP POLICY IF EXISTS "League admins can manage members" ON public.league_members;
DROP POLICY IF EXISTS "Users can leave leagues" ON public.league_members;

DROP POLICY IF EXISTS "Standings are viewable by league members" ON public.league_standings;
DROP POLICY IF EXISTS "System can manage standings" ON public.league_standings;
DROP POLICY IF EXISTS "League owners can manage standings" ON public.league_standings;
DROP POLICY IF EXISTS "League owners can update standings" ON public.league_standings;
DROP POLICY IF EXISTS "League owners can delete standings" ON public.league_standings;

DROP POLICY IF EXISTS "League runs are viewable by league members" ON public.league_runs;
DROP POLICY IF EXISTS "League admins can manage league runs" ON public.league_runs;
DROP POLICY IF EXISTS "League owners can manage league runs" ON public.league_runs;
DROP POLICY IF EXISTS "League owners can update league runs" ON public.league_runs;
DROP POLICY IF EXISTS "League owners can delete league runs" ON public.league_runs;

DROP POLICY IF EXISTS "Users can view their invites" ON public.league_invites;
DROP POLICY IF EXISTS "League admins can create invites" ON public.league_invites;
DROP POLICY IF EXISTS "League owners can create invites" ON public.league_invites;
DROP POLICY IF EXISTS "Invites can be updated by invitee or admin" ON public.league_invites;
DROP POLICY IF EXISTS "Invites can be updated by invitee or owner" ON public.league_invites;

-- Drop existing functions if they exist
DROP FUNCTION IF EXISTS is_league_admin(UUID, UUID);
DROP FUNCTION IF EXISTS is_league_member_check(UUID, UUID);

-- Helper function to check if user is league admin (avoids RLS recursion)
CREATE OR REPLACE FUNCTION is_league_admin(p_league_id UUID, p_user_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM league_members 
        WHERE league_id = p_league_id 
        AND user_id = p_user_id 
        AND role IN ('owner', 'admin')
        AND status = 'active'
    );
END;
$$ LANGUAGE plpgsql;

-- Helper function to check if user is league member (avoids RLS recursion)
CREATE OR REPLACE FUNCTION is_league_member_check(p_league_id UUID, p_user_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM league_members 
        WHERE league_id = p_league_id 
        AND user_id = p_user_id 
        AND status = 'active'
    );
END;
$$ LANGUAGE plpgsql;

-- RLS Policies for leagues
CREATE POLICY "Public leagues are viewable by everyone"
    ON public.leagues FOR SELECT
    USING (
        is_private = false
        OR created_by = auth.uid()
        OR is_league_member_check(id, auth.uid())
    );

CREATE POLICY "Users can create leagues"
    ON public.leagues FOR INSERT
    WITH CHECK (auth.uid() = created_by);

CREATE POLICY "League owners and admins can update"
    ON public.leagues FOR UPDATE
    USING (
        created_by = auth.uid()
        OR is_league_admin(id, auth.uid())
    );

CREATE POLICY "League owners can delete"
    ON public.leagues FOR DELETE
    USING (created_by = auth.uid());

-- RLS Policies for league_members
CREATE POLICY "League members are viewable by league members"
    ON public.league_members FOR SELECT
    USING (
        -- Public leagues: anyone can view members
        EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND is_private = false)
        -- Private leagues: owner can view
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
        -- User can view their own membership
        OR user_id = auth.uid()
    );

CREATE POLICY "Users can join public leagues"
    ON public.league_members FOR INSERT
    WITH CHECK (user_id = auth.uid() AND 
                (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND is_private = false) OR
                 EXISTS (SELECT 1 FROM public.league_invites WHERE league_id = league_members.league_id AND invited_user_id = auth.uid() AND status = 'pending')));

CREATE POLICY "League admins can manage members"
    ON public.league_members FOR UPDATE
    USING (
        -- User can update their own membership (e.g., leave)
        user_id = auth.uid()
        -- League owner can manage all members
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
    );

CREATE POLICY "Users can leave leagues"
    ON public.league_members FOR DELETE
    USING (
        user_id = auth.uid() 
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
    );

-- RLS Policies for league_standings
CREATE POLICY "Standings are viewable by league members"
    ON public.league_standings FOR SELECT
    USING (
        -- Public leagues: anyone can view standings
        EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND is_private = false)
        -- League owner can view
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
        -- User can view their own standing
        OR user_id = auth.uid()
    );

CREATE POLICY "League owners can manage standings"
    ON public.league_standings FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid()) OR user_id = auth.uid());

CREATE POLICY "League owners can update standings"
    ON public.league_standings FOR UPDATE
    USING (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid()) OR user_id = auth.uid());

CREATE POLICY "League owners can delete standings"
    ON public.league_standings FOR DELETE
    USING (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid()));

-- RLS Policies for league_runs
CREATE POLICY "League runs are viewable by league members"
    ON public.league_runs FOR SELECT
    USING (
        -- Public leagues: anyone can view runs
        EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND is_private = false)
        -- League owner can view
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
    );

CREATE POLICY "League owners can manage league runs"
    ON public.league_runs FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid()));

CREATE POLICY "League owners can update league runs"
    ON public.league_runs FOR UPDATE
    USING (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid()));

CREATE POLICY "League owners can delete league runs"
    ON public.league_runs FOR DELETE
    USING (EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid()));

-- RLS Policies for league_invites
CREATE POLICY "Users can view their invites"
    ON public.league_invites FOR SELECT
    USING (
        invited_user_id = auth.uid() 
        OR invited_by = auth.uid() 
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
    );

CREATE POLICY "League owners can create invites"
    ON public.league_invites FOR INSERT
    WITH CHECK (
        invited_by = auth.uid() AND
        EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
    );

CREATE POLICY "Invites can be updated by invitee or owner"
    ON public.league_invites FOR UPDATE
    USING (
        invited_user_id = auth.uid() 
        OR EXISTS (SELECT 1 FROM public.leagues WHERE id = league_id AND created_by = auth.uid())
    );

-- Function to update league standings after a run
CREATE OR REPLACE FUNCTION update_league_standings_after_run()
RETURNS TRIGGER AS $$
DECLARE
    v_league_id UUID;
    v_league RECORD;
    v_participant RECORD;
BEGIN
    -- Check if this run is part of a league
    SELECT lr.league_id INTO v_league_id
    FROM public.league_runs lr
    WHERE lr.run_id = NEW.run_id;
    
    IF v_league_id IS NULL THEN
        RETURN NEW;
    END IF;
    
    -- Get league settings
    SELECT * INTO v_league FROM public.leagues WHERE id = v_league_id;
    
    -- Update standings for the participant
    INSERT INTO public.league_standings (league_id, user_id, season_name, attendance_count, games_played, points)
    VALUES (v_league_id, NEW.user_id, v_league.season_name, 1, 1, v_league.points_per_attendance)
    ON CONFLICT (league_id, user_id, season_name)
    DO UPDATE SET
        attendance_count = league_standings.attendance_count + 1,
        games_played = league_standings.games_played + 1,
        points = league_standings.points + v_league.points_per_attendance,
        updated_at = NOW();
    
    -- Update rankings
    WITH ranked AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY points DESC, games_played DESC) as new_rank
        FROM public.league_standings
        WHERE league_id = v_league_id AND (season_name = v_league.season_name OR (season_name IS NULL AND v_league.season_name IS NULL))
    )
    UPDATE public.league_standings ls
    SET previous_rank = ls.rank,
        rank = ranked.new_rank
    FROM ranked
    WHERE ls.id = ranked.id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update standings when a participant checks in
DROP TRIGGER IF EXISTS trigger_update_league_standings ON public.run_participants;
CREATE TRIGGER trigger_update_league_standings
    AFTER UPDATE OF checked_in ON public.run_participants
    FOR EACH ROW
    WHEN (NEW.checked_in = true AND OLD.checked_in = false)
    EXECUTE FUNCTION update_league_standings_after_run();

-- Function to generate a unique invite code
CREATE OR REPLACE FUNCTION generate_league_invite_code()
RETURNS VARCHAR(20) AS $$
DECLARE
    chars VARCHAR(36) := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    result VARCHAR(20) := '';
    i INTEGER;
BEGIN
    FOR i IN 1..8 LOOP
        result := result || substr(chars, floor(random() * 36 + 1)::integer, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Add updated_at trigger for leagues
CREATE OR REPLACE FUNCTION update_leagues_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_leagues_updated_at ON public.leagues;
CREATE TRIGGER trigger_leagues_updated_at
    BEFORE UPDATE ON public.leagues
    FOR EACH ROW
    EXECUTE FUNCTION update_leagues_updated_at();
