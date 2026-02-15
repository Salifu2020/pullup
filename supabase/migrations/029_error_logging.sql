-- Migration: Error Logging
-- Description: Free error tracking using Supabase (no Sentry needed)

-- Create error_logs table
CREATE TABLE IF NOT EXISTS public.error_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    error_type VARCHAR(50) NOT NULL CHECK (error_type IN ('crash', 'error', 'warning', 'unhandled_rejection', 'network')),
    message TEXT NOT NULL,
    stack_trace TEXT,
    component_stack TEXT,
    user_id UUID, -- No FK to preserve logs after user deletion
    device_info JSONB NOT NULL DEFAULT '{}',
    app_version VARCHAR(20),
    extra_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for efficient querying
CREATE INDEX idx_error_logs_type ON public.error_logs(error_type);
CREATE INDEX idx_error_logs_user ON public.error_logs(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_error_logs_created ON public.error_logs(created_at DESC);
CREATE INDEX idx_error_logs_version ON public.error_logs(app_version);

-- Enable RLS
ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

-- Anyone can insert errors (needed for anonymous crash reports)
DROP POLICY IF EXISTS "Anyone can log errors" ON public.error_logs;
CREATE POLICY "Anyone can log errors"
    ON public.error_logs FOR INSERT
    WITH CHECK (true);

-- Users can view their own errors
DROP POLICY IF EXISTS "Users can view own errors" ON public.error_logs;
CREATE POLICY "Users can view own errors"
    ON public.error_logs FOR SELECT
    USING (user_id = auth.uid());

-- Admins can view all errors (if admins table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'admins' AND table_schema = 'public') THEN
        DROP POLICY IF EXISTS "Admins can view all errors" ON public.error_logs;
        EXECUTE 'CREATE POLICY "Admins can view all errors" ON public.error_logs FOR SELECT USING (EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()))';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create admin error policy: %', SQLERRM;
END $$;

-- Function to get error summary (for admin dashboard)
CREATE OR REPLACE FUNCTION get_error_summary(days_back INTEGER DEFAULT 7)
RETURNS TABLE (
    error_type VARCHAR(50),
    count BIGINT,
    latest TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        e.error_type,
        COUNT(*)::BIGINT as count,
        MAX(e.created_at) as latest
    FROM public.error_logs e
    WHERE e.created_at > NOW() - (days_back || ' days')::INTERVAL
    GROUP BY e.error_type
    ORDER BY count DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to clean old error logs (call periodically)
CREATE OR REPLACE FUNCTION cleanup_old_error_logs(retention_days INTEGER DEFAULT 30)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.error_logs
    WHERE created_at < NOW() - (retention_days || ' days')::INTERVAL;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON TABLE public.error_logs IS 'Application error tracking - free Sentry alternative';
