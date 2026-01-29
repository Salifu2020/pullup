-- Migration: Community Guidelines
-- Description: Add support for versioned community guidelines and user acknowledgments

-- Create community_guidelines table
CREATE TABLE IF NOT EXISTS public.community_guidelines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version VARCHAR(20) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL DEFAULT 'Community Guidelines',
    
    -- Content sections (stored as JSON for flexibility)
    content JSONB NOT NULL,
    
    -- Summary for quick display
    summary TEXT,
    
    -- Versioning
    is_current BOOLEAN DEFAULT false,
    effective_date TIMESTAMPTZ DEFAULT NOW(),
    
    -- Metadata
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create guideline_acknowledgments table
CREATE TABLE IF NOT EXISTS public.guideline_acknowledgments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    guideline_id UUID NOT NULL REFERENCES public.community_guidelines(id) ON DELETE CASCADE,
    guideline_version VARCHAR(20) NOT NULL,
    
    -- Acknowledgment details
    acknowledged_at TIMESTAMPTZ DEFAULT NOW(),
    ip_address VARCHAR(45), -- IPv6 can be up to 45 chars
    user_agent TEXT,
    
    UNIQUE(user_id, guideline_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_guidelines_is_current ON public.community_guidelines(is_current) WHERE is_current = true;
CREATE INDEX IF NOT EXISTS idx_guidelines_version ON public.community_guidelines(version);
CREATE INDEX IF NOT EXISTS idx_acknowledgments_user_id ON public.guideline_acknowledgments(user_id);
CREATE INDEX IF NOT EXISTS idx_acknowledgments_guideline_id ON public.guideline_acknowledgments(guideline_id);

-- Enable RLS
ALTER TABLE public.community_guidelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guideline_acknowledgments ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (for re-running migration)
DROP POLICY IF EXISTS "Anyone can view current guidelines" ON public.community_guidelines;
DROP POLICY IF EXISTS "Admins can manage guidelines" ON public.community_guidelines;
DROP POLICY IF EXISTS "Users can view their own acknowledgments" ON public.guideline_acknowledgments;
DROP POLICY IF EXISTS "Users can create their own acknowledgments" ON public.guideline_acknowledgments;

-- RLS Policies for community_guidelines
CREATE POLICY "Anyone can view current guidelines"
    ON public.community_guidelines FOR SELECT
    USING (true);

CREATE POLICY "Admins can manage guidelines"
    ON public.community_guidelines FOR ALL
    USING (EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()));

-- RLS Policies for guideline_acknowledgments
CREATE POLICY "Users can view their own acknowledgments"
    ON public.guideline_acknowledgments FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can create their own acknowledgments"
    ON public.guideline_acknowledgments FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Function to ensure only one current guideline
CREATE OR REPLACE FUNCTION ensure_single_current_guideline()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_current = true THEN
        UPDATE public.community_guidelines
        SET is_current = false, updated_at = NOW()
        WHERE id != NEW.id AND is_current = true;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to ensure single current guideline
DROP TRIGGER IF EXISTS trigger_single_current_guideline ON public.community_guidelines;
CREATE TRIGGER trigger_single_current_guideline
    BEFORE INSERT OR UPDATE OF is_current ON public.community_guidelines
    FOR EACH ROW
    WHEN (NEW.is_current = true)
    EXECUTE FUNCTION ensure_single_current_guideline();

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_guidelines_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_guidelines_updated_at ON public.community_guidelines;
CREATE TRIGGER trigger_guidelines_updated_at
    BEFORE UPDATE ON public.community_guidelines
    FOR EACH ROW
    EXECUTE FUNCTION update_guidelines_updated_at();

-- Insert initial community guidelines
INSERT INTO public.community_guidelines (version, title, content, summary, is_current, effective_date)
VALUES (
    '1.0.0',
    'PullUp Community Guidelines',
    '[
        {
            "title": "Respect All Players",
            "icon": "people",
            "content": "Treat every player with respect, regardless of skill level, background, or experience. We are all here to enjoy the game together.",
            "items": [
                "Use appropriate language at all times",
                "No harassment, bullying, or discrimination",
                "Be patient with beginners",
                "Celebrate good plays from everyone"
            ]
        },
        {
            "title": "Be Reliable",
            "icon": "checkmark-circle",
            "content": "When you commit to a run, other players are counting on you. Honor your commitments.",
            "items": [
                "Only join runs you can attend",
                "Cancel with as much notice as possible if plans change",
                "Arrive on time or notify the host if running late",
                "Check in when you arrive"
            ]
        },
        {
            "title": "Play Fair",
            "icon": "trophy",
            "content": "Good sportsmanship makes the game enjoyable for everyone. Play competitively but fairly.",
            "items": [
                "Follow the rules of the game",
                "Call your own fouls honestly",
                "Accept referee or majority decisions gracefully",
                "Win with humility, lose with grace"
            ]
        },
        {
            "title": "Keep It Safe",
            "icon": "shield-checkmark",
            "content": "Safety is a shared responsibility. Look out for yourself and others.",
            "items": [
                "Warm up properly before playing",
                "Stop play immediately if someone is injured",
                "Report facility hazards or safety concerns",
                "Stay hydrated and know your limits"
            ]
        },
        {
            "title": "Respect the Facility",
            "icon": "location",
            "content": "Leave the facility in the same or better condition than you found it.",
            "items": [
                "Clean up after yourself",
                "Return any borrowed equipment",
                "Follow facility rules and hours",
                "Report any damage or issues"
            ]
        },
        {
            "title": "Build Community",
            "icon": "heart",
            "content": "Help make PullUp a welcoming place for everyone.",
            "items": [
                "Welcome new players",
                "Share tips and help others improve",
                "Give honest, constructive ratings",
                "Report violations to help keep our community safe"
            ]
        },
        {
            "title": "Zero Tolerance",
            "icon": "warning",
            "content": "Some behaviors result in immediate account suspension or ban.",
            "items": [
                "Physical violence or threats",
                "Hate speech or discrimination",
                "Harassment or stalking",
                "Fraudulent activity or scams",
                "Repeated no-shows without notice"
            ]
        }
    ]'::jsonb,
    'Be respectful, reliable, and play fair. Keep it safe, respect facilities, and help build a welcoming community.',
    true,
    NOW()
)
ON CONFLICT (version) DO UPDATE SET
    content = EXCLUDED.content,
    summary = EXCLUDED.summary,
    is_current = EXCLUDED.is_current,
    updated_at = NOW();
