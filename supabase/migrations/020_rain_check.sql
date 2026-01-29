-- Migration: Rain Check Alerts
-- Description: Track weather alerts sent to users for upcoming runs

-- Create rain_check_alerts table to track sent alerts
CREATE TABLE IF NOT EXISTS public.rain_check_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES public.runs(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    
    -- Weather conditions at time of alert
    weather_code INTEGER NOT NULL,
    weather_label VARCHAR(50) NOT NULL,
    precipitation_probability INTEGER,
    temperature_f INTEGER,
    
    -- Alert details
    alert_type VARCHAR(20) NOT NULL CHECK (alert_type IN ('rain', 'snow', 'thunderstorm', 'freezing', 'severe')),
    severity VARCHAR(10) NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
    
    -- Tracking
    sent_at TIMESTAMPTZ DEFAULT NOW(),
    dismissed_at TIMESTAMPTZ,
    
    -- Prevent duplicate alerts for same run/user combination within 24 hours
    UNIQUE(run_id, user_id, alert_type)
);

-- Create user preferences for rain check alerts
CREATE TABLE IF NOT EXISTS public.rain_check_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
    
    -- Alert settings
    enabled BOOLEAN DEFAULT true,
    min_precipitation_threshold INTEGER DEFAULT 50, -- Alert when precip % >= this
    alert_hours_before INTEGER DEFAULT 24, -- How many hours before run to start checking
    
    -- What conditions to alert on
    alert_on_rain BOOLEAN DEFAULT true,
    alert_on_snow BOOLEAN DEFAULT true,
    alert_on_thunderstorm BOOLEAN DEFAULT true,
    alert_on_freezing BOOLEAN DEFAULT true,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_rain_check_alerts_run_id ON public.rain_check_alerts(run_id);
CREATE INDEX IF NOT EXISTS idx_rain_check_alerts_user_id ON public.rain_check_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_rain_check_alerts_sent_at ON public.rain_check_alerts(sent_at);
CREATE INDEX IF NOT EXISTS idx_rain_check_preferences_user_id ON public.rain_check_preferences(user_id);

-- Enable RLS
ALTER TABLE public.rain_check_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rain_check_preferences ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own alerts" ON public.rain_check_alerts;
DROP POLICY IF EXISTS "Users can create their own alerts" ON public.rain_check_alerts;
DROP POLICY IF EXISTS "Users can update their own alerts" ON public.rain_check_alerts;
DROP POLICY IF EXISTS "Users can delete their own alerts" ON public.rain_check_alerts;

DROP POLICY IF EXISTS "Users can view their own preferences" ON public.rain_check_preferences;
DROP POLICY IF EXISTS "Users can create their own preferences" ON public.rain_check_preferences;
DROP POLICY IF EXISTS "Users can update their own preferences" ON public.rain_check_preferences;

-- RLS Policies for rain_check_alerts
CREATE POLICY "Users can view their own alerts"
    ON public.rain_check_alerts FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can create their own alerts"
    ON public.rain_check_alerts FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own alerts"
    ON public.rain_check_alerts FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own alerts"
    ON public.rain_check_alerts FOR DELETE
    USING (user_id = auth.uid());

-- RLS Policies for rain_check_preferences
CREATE POLICY "Users can view their own preferences"
    ON public.rain_check_preferences FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can create their own preferences"
    ON public.rain_check_preferences FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own preferences"
    ON public.rain_check_preferences FOR UPDATE
    USING (user_id = auth.uid());

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_rain_check_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_rain_check_preferences_updated_at ON public.rain_check_preferences;
CREATE TRIGGER trigger_rain_check_preferences_updated_at
    BEFORE UPDATE ON public.rain_check_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_rain_check_preferences_updated_at();
