-- Migration: Referral System
-- Description: Enable users to invite friends via referral codes and earn rewards

-- ============================================================================
-- REFERRAL CODES TABLE
-- Each user gets a unique referral code
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.referral_codes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT unique_user_referral_code UNIQUE (user_id)
);

-- Index for fast code lookups
CREATE INDEX IF NOT EXISTS idx_referral_codes_code ON public.referral_codes(code);
CREATE INDEX IF NOT EXISTS idx_referral_codes_user_id ON public.referral_codes(user_id);

-- ============================================================================
-- REFERRALS TABLE
-- Tracks who referred whom
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.referrals (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    referrer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    referred_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    referral_code_id UUID NOT NULL REFERENCES public.referral_codes(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'expired', 'rewarded')),
    completed_at TIMESTAMP WITH TIME ZONE,
    rewarded_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- One person can only be referred once
    CONSTRAINT unique_referred_user UNIQUE (referred_id),
    -- Can't refer yourself
    CONSTRAINT no_self_referral CHECK (referrer_id != referred_id)
);

-- Indexes for referral queries
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON public.referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referred_id ON public.referrals(referred_id);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON public.referrals(status);

-- ============================================================================
-- REFERRAL REWARDS TABLE
-- Track rewards earned through referrals
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.referral_rewards (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    referral_id UUID REFERENCES public.referrals(id) ON DELETE SET NULL,
    reward_type TEXT NOT NULL CHECK (reward_type IN ('referrer_bonus', 'referee_bonus', 'milestone_bonus')),
    reward_value INTEGER NOT NULL DEFAULT 0, -- Points or credits
    description TEXT,
    is_claimed BOOLEAN DEFAULT false,
    claimed_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for reward queries
CREATE INDEX IF NOT EXISTS idx_referral_rewards_user_id ON public.referral_rewards(user_id);
CREATE INDEX IF NOT EXISTS idx_referral_rewards_unclaimed ON public.referral_rewards(user_id, is_claimed) WHERE is_claimed = false;

-- ============================================================================
-- REFERRAL MILESTONES TABLE
-- Define milestone rewards (e.g., 5 referrals = bonus)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.referral_milestones (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    referral_count INTEGER NOT NULL UNIQUE,
    reward_value INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    icon TEXT DEFAULT 'gift-outline',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- USER REFERRAL STATS VIEW
-- Aggregated stats for each user
-- ============================================================================
CREATE OR REPLACE VIEW public.user_referral_stats AS
SELECT 
    rc.user_id,
    rc.code,
    rc.is_active,
    COUNT(r.id) FILTER (WHERE r.status IN ('completed', 'rewarded')) as successful_referrals,
    COUNT(r.id) FILTER (WHERE r.status = 'pending') as pending_referrals,
    COUNT(r.id) as total_referrals,
    COALESCE(SUM(rr.reward_value) FILTER (WHERE rr.is_claimed = false), 0) as unclaimed_rewards,
    COALESCE(SUM(rr.reward_value), 0) as total_rewards_earned
FROM public.referral_codes rc
LEFT JOIN public.referrals r ON r.referral_code_id = rc.id
LEFT JOIN public.referral_rewards rr ON rr.user_id = rc.user_id
GROUP BY rc.user_id, rc.code, rc.is_active;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_milestones ENABLE ROW LEVEL SECURITY;

-- Referral codes policies
CREATE POLICY "Users can view their own referral code"
    ON public.referral_codes FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Anyone can look up a referral code by code value"
    ON public.referral_codes FOR SELECT
    USING (is_active = true);

CREATE POLICY "Users can update their own referral code"
    ON public.referral_codes FOR UPDATE
    USING (user_id = auth.uid());

-- Referrals policies
CREATE POLICY "Users can view referrals they made or received"
    ON public.referrals FOR SELECT
    USING (referrer_id = auth.uid() OR referred_id = auth.uid());

CREATE POLICY "System can create referrals"
    ON public.referrals FOR INSERT
    WITH CHECK (true);

-- Referral rewards policies
CREATE POLICY "Users can view their own rewards"
    ON public.referral_rewards FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can claim their own rewards"
    ON public.referral_rewards FOR UPDATE
    USING (user_id = auth.uid());

-- Milestones are public
CREATE POLICY "Anyone can view active milestones"
    ON public.referral_milestones FOR SELECT
    USING (is_active = true);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to generate a unique referral code
CREATE OR REPLACE FUNCTION generate_referral_code()
RETURNS TEXT AS $$
DECLARE
    chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    result TEXT := '';
    i INTEGER;
BEGIN
    FOR i IN 1..8 LOOP
        result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function to ensure a user has a referral code (creates one if missing)
-- Call this when user accesses referral features
CREATE OR REPLACE FUNCTION ensure_user_referral_code(p_user_id UUID)
RETURNS public.referral_codes AS $$
DECLARE
    existing_code public.referral_codes%ROWTYPE;
    new_code TEXT;
    code_exists BOOLEAN;
BEGIN
    -- Check if user already has a code
    SELECT * INTO existing_code
    FROM public.referral_codes
    WHERE user_id = p_user_id;
    
    IF FOUND THEN
        RETURN existing_code;
    END IF;
    
    -- Generate a unique code
    LOOP
        new_code := generate_referral_code();
        SELECT EXISTS(SELECT 1 FROM public.referral_codes WHERE code = new_code) INTO code_exists;
        EXIT WHEN NOT code_exists;
    END LOOP;
    
    -- Insert and return the new code
    INSERT INTO public.referral_codes (user_id, code)
    VALUES (p_user_id, new_code)
    RETURNING * INTO existing_code;
    
    RETURN existing_code;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to complete a referral when referred user joins first run
CREATE OR REPLACE FUNCTION complete_referral_on_first_run()
RETURNS TRIGGER AS $$
DECLARE
    pending_referral public.referrals%ROWTYPE;
    referrer_reward_value INTEGER := 100; -- Points for referrer
    referee_reward_value INTEGER := 50;   -- Points for new user
BEGIN
    -- Check if this user has a pending referral
    SELECT * INTO pending_referral
    FROM public.referrals
    WHERE referred_id = NEW.user_id
    AND status = 'pending'
    LIMIT 1;
    
    IF FOUND THEN
        -- Mark referral as completed
        UPDATE public.referrals
        SET status = 'completed', completed_at = NOW()
        WHERE id = pending_referral.id;
        
        -- Create reward for referrer
        INSERT INTO public.referral_rewards (user_id, referral_id, reward_type, reward_value, description)
        VALUES (
            pending_referral.referrer_id,
            pending_referral.id,
            'referrer_bonus',
            referrer_reward_value,
            'Referral bonus - Your friend joined their first run!'
        );
        
        -- Create reward for referee
        INSERT INTO public.referral_rewards (user_id, referral_id, reward_type, reward_value, description)
        VALUES (
            pending_referral.referred_id,
            pending_referral.id,
            'referee_bonus',
            referee_reward_value,
            'Welcome bonus - Thanks for joining via referral!'
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to complete referral when user joins their first run
DROP TRIGGER IF EXISTS trigger_complete_referral ON public.run_participants;
CREATE TRIGGER trigger_complete_referral
    AFTER INSERT ON public.run_participants
    FOR EACH ROW
    EXECUTE FUNCTION complete_referral_on_first_run();

-- Function to check and award milestone bonuses
CREATE OR REPLACE FUNCTION check_referral_milestones()
RETURNS TRIGGER AS $$
DECLARE
    referrer_id UUID;
    successful_count INTEGER;
    milestone public.referral_milestones%ROWTYPE;
    already_awarded BOOLEAN;
BEGIN
    -- Only process completed referrals
    IF NEW.status != 'completed' OR OLD.status = 'completed' THEN
        RETURN NEW;
    END IF;
    
    referrer_id := NEW.referrer_id;
    
    -- Count successful referrals
    SELECT COUNT(*) INTO successful_count
    FROM public.referrals
    WHERE referrer_id = NEW.referrer_id
    AND status IN ('completed', 'rewarded');
    
    -- Check for milestone match
    SELECT * INTO milestone
    FROM public.referral_milestones
    WHERE referral_count = successful_count
    AND is_active = true;
    
    IF FOUND THEN
        -- Check if already awarded
        SELECT EXISTS(
            SELECT 1 FROM public.referral_rewards
            WHERE user_id = referrer_id
            AND reward_type = 'milestone_bonus'
            AND description LIKE '%' || milestone.title || '%'
        ) INTO already_awarded;
        
        IF NOT already_awarded THEN
            INSERT INTO public.referral_rewards (user_id, reward_type, reward_value, description)
            VALUES (
                referrer_id,
                'milestone_bonus',
                milestone.reward_value,
                'Milestone: ' || milestone.title || ' - ' || milestone.description
            );
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to check milestones when referral is completed
DROP TRIGGER IF EXISTS trigger_check_milestones ON public.referrals;
CREATE TRIGGER trigger_check_milestones
    AFTER UPDATE ON public.referrals
    FOR EACH ROW
    EXECUTE FUNCTION check_referral_milestones();

-- ============================================================================
-- SEED DATA - Default milestones
-- ============================================================================
INSERT INTO public.referral_milestones (referral_count, reward_value, title, description, icon) VALUES
    (1, 50, 'First Friend', 'Referred your first friend!', 'person-add-outline'),
    (3, 100, 'Social Starter', 'Referred 3 friends', 'people-outline'),
    (5, 200, 'Team Builder', 'Referred 5 friends', 'fitness-outline'),
    (10, 500, 'Community Champion', 'Referred 10 friends', 'trophy-outline'),
    (25, 1000, 'Ambassador', 'Referred 25 friends', 'medal-outline'),
    (50, 2500, 'Legend', 'Referred 50 friends', 'star-outline')
ON CONFLICT (referral_count) DO NOTHING;

-- ============================================================================
-- HELPER FUNCTION: Apply referral code for new user
-- ============================================================================
CREATE OR REPLACE FUNCTION apply_referral_code(p_referred_user_id UUID, p_referral_code TEXT)
RETURNS JSONB AS $$
DECLARE
    referral_code_record public.referral_codes%ROWTYPE;
    result JSONB;
BEGIN
    -- Look up the referral code
    SELECT * INTO referral_code_record
    FROM public.referral_codes
    WHERE code = UPPER(p_referral_code)
    AND is_active = true;
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid referral code');
    END IF;
    
    -- Check if trying to use own code
    IF referral_code_record.user_id = p_referred_user_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot use your own referral code');
    END IF;
    
    -- Check if user already has a referral
    IF EXISTS(SELECT 1 FROM public.referrals WHERE referred_id = p_referred_user_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'You have already used a referral code');
    END IF;
    
    -- Create the referral record
    INSERT INTO public.referrals (referrer_id, referred_id, referral_code_id, status)
    VALUES (referral_code_record.user_id, p_referred_user_id, referral_code_record.id, 'pending');
    
    RETURN jsonb_build_object(
        'success', true, 
        'message', 'Referral code applied! Complete your first run to unlock rewards.',
        'referrer_id', referral_code_record.user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================
DROP TRIGGER IF EXISTS trigger_referral_codes_updated_at ON public.referral_codes;
CREATE TRIGGER trigger_referral_codes_updated_at
    BEFORE UPDATE ON public.referral_codes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
