-- Migration 030: Facility Features Enhancement (Standalone)
-- This migration is self-contained and creates all necessary tables if they don't exist
-- Adds: nearby facilities function, facility notifications, indexes for performance

-- ============================================================================
-- Enable Required Extensions
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- Ensure Base Tables Exist
-- ============================================================================

-- Create users table if not exists (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  avatar_url TEXT,
  skill_level TEXT CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'pro')),
  reminder_minutes INTEGER[] DEFAULT ARRAY[15, 60],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- Create facilities table if not exists
CREATE TABLE IF NOT EXISTS public.facilities (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  sport_type TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  address TEXT,
  image_url TEXT,
  amenities JSONB DEFAULT '[]'::jsonb,
  operating_hours JSONB DEFAULT '{}'::jsonb,
  average_rating NUMERIC(3, 2) DEFAULT 0,
  total_reviews INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- Create runs table if not exists
CREATE TABLE IF NOT EXISTS public.runs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  format TEXT NOT NULL,
  max_players INTEGER NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'in_progress', 'completed', 'cancelled')),
  skill_level TEXT CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'pro', 'all')),
  duration_minutes INTEGER DEFAULT 90,
  tags TEXT[],
  template_id UUID,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- Add columns to facilities if they don't exist (for older databases)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'facilities' AND column_name = 'image_url') THEN
    ALTER TABLE public.facilities ADD COLUMN image_url TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'facilities' AND column_name = 'amenities') THEN
    ALTER TABLE public.facilities ADD COLUMN amenities JSONB DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'facilities' AND column_name = 'operating_hours') THEN
    ALTER TABLE public.facilities ADD COLUMN operating_hours JSONB DEFAULT '{}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'facilities' AND column_name = 'average_rating') THEN
    ALTER TABLE public.facilities ADD COLUMN average_rating NUMERIC(3, 2) DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'facilities' AND column_name = 'total_reviews') THEN
    ALTER TABLE public.facilities ADD COLUMN total_reviews INTEGER DEFAULT 0;
  END IF;
END $$;

-- ============================================================================
-- Enable RLS on Base Tables (if not already enabled)
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.runs ENABLE ROW LEVEL SECURITY;

-- Base policies (use CREATE POLICY IF NOT EXISTS pattern with DO block)
DO $$
BEGIN
  -- Users policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = 'Users can view all profiles') THEN
    CREATE POLICY "Users can view all profiles" ON public.users FOR SELECT USING (true);
  END IF;
  
  -- Facilities policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facilities' AND policyname = 'Anyone can view facilities') THEN
    CREATE POLICY "Anyone can view facilities" ON public.facilities FOR SELECT USING (true);
  END IF;
  
  -- Runs policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'runs' AND policyname = 'Anyone can view active runs') THEN
    CREATE POLICY "Anyone can view active runs" ON public.runs FOR SELECT USING (true);
  END IF;
END $$;

-- ============================================================================
-- Nearby Facilities Function (Haversine Distance Calculation)
-- ============================================================================

-- Drop existing function to recreate
DROP FUNCTION IF EXISTS get_nearby_facilities(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION);

-- Function to calculate distance using Haversine formula and return nearby facilities
CREATE OR REPLACE FUNCTION get_nearby_facilities(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_miles DOUBLE PRECISION DEFAULT 25
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  sport_type TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  address TEXT,
  image_url TEXT,
  amenities JSONB,
  operating_hours JSONB,
  average_rating NUMERIC(3, 2),
  total_reviews INTEGER,
  created_at TIMESTAMP WITH TIME ZONE,
  distance_miles DOUBLE PRECISION
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    f.id,
    f.name,
    f.sport_type,
    f.latitude,
    f.longitude,
    f.address,
    f.image_url,
    f.amenities,
    f.operating_hours,
    f.average_rating,
    f.total_reviews,
    f.created_at,
    -- Haversine formula for distance in miles
    (3959 * ACOS(
      LEAST(1.0, GREATEST(-1.0,
        COS(RADIANS(user_lat)) * COS(RADIANS(f.latitude)) *
        COS(RADIANS(f.longitude) - RADIANS(user_lng)) +
        SIN(RADIANS(user_lat)) * SIN(RADIANS(f.latitude))
      ))
    )) AS distance_miles
  FROM public.facilities f
  WHERE 
    -- Bounding box filter first (much faster than Haversine for initial filtering)
    f.latitude BETWEEN user_lat - (radius_miles / 69.0) AND user_lat + (radius_miles / 69.0)
    AND f.longitude BETWEEN user_lng - (radius_miles / (69.0 * COS(RADIANS(user_lat)))) 
                        AND user_lng + (radius_miles / (69.0 * COS(RADIANS(user_lat))))
  ORDER BY distance_miles ASC;
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================================================
-- Facility Favorites Table (if not exists)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.facility_favorites (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  UNIQUE(user_id, facility_id)
);

ALTER TABLE public.facility_favorites ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_favorites' AND policyname = 'Users can view their own favorites') THEN
    CREATE POLICY "Users can view their own favorites" ON public.facility_favorites FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_favorites' AND policyname = 'Users can add their own favorites') THEN
    CREATE POLICY "Users can add their own favorites" ON public.facility_favorites FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_favorites' AND policyname = 'Users can delete their own favorites') THEN
    CREATE POLICY "Users can delete their own favorites" ON public.facility_favorites FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

-- ============================================================================
-- Facility Reviews Table (if not exists)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.facility_reviews (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  UNIQUE(facility_id, user_id)
);

ALTER TABLE public.facility_reviews ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_reviews' AND policyname = 'Anyone can view reviews') THEN
    CREATE POLICY "Anyone can view reviews" ON public.facility_reviews FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_reviews' AND policyname = 'Authenticated users can create reviews') THEN
    CREATE POLICY "Authenticated users can create reviews" ON public.facility_reviews FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_reviews' AND policyname = 'Users can update their own reviews') THEN
    CREATE POLICY "Users can update their own reviews" ON public.facility_reviews FOR UPDATE USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'facility_reviews' AND policyname = 'Users can delete their own reviews') THEN
    CREATE POLICY "Users can delete their own reviews" ON public.facility_reviews FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

-- ============================================================================
-- Facility Activity Notifications Tables
-- ============================================================================

-- Drop existing tables if they have wrong schema
DROP TABLE IF EXISTS public.facility_notifications_log CASCADE;
DROP TABLE IF EXISTS public.facility_notification_preferences CASCADE;

-- Table to track facility notification preferences
CREATE TABLE public.facility_notification_preferences (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  notify_new_runs BOOLEAN DEFAULT TRUE,
  notify_run_starting BOOLEAN DEFAULT TRUE,
  notify_spots_available BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  UNIQUE(user_id, facility_id)
);

-- Table to log sent facility notifications (to prevent duplicates)
CREATE TABLE public.facility_notifications_log (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('new_run', 'run_starting', 'spots_available')),
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- Indexes for facility notification tables
CREATE INDEX IF NOT EXISTS idx_facility_notification_prefs_user ON public.facility_notification_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_facility_notification_prefs_facility ON public.facility_notification_preferences(facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_notifications_log_user ON public.facility_notifications_log(user_id);
CREATE INDEX IF NOT EXISTS idx_facility_notifications_log_facility ON public.facility_notifications_log(facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_notifications_log_run ON public.facility_notifications_log(run_id);
CREATE INDEX IF NOT EXISTS idx_facility_notifications_log_type ON public.facility_notifications_log(notification_type);

-- ============================================================================
-- RLS Policies for Notification Tables
-- ============================================================================

ALTER TABLE public.facility_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_notifications_log ENABLE ROW LEVEL SECURITY;

-- Notification preferences policies
CREATE POLICY "Users can view own notification prefs"
  ON public.facility_notification_preferences FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own notification prefs"
  ON public.facility_notification_preferences FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own notification prefs"
  ON public.facility_notification_preferences FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own notification prefs"
  ON public.facility_notification_preferences FOR DELETE
  USING (auth.uid() = user_id);

-- Notification log policies
CREATE POLICY "Users can view own notification log"
  ON public.facility_notifications_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own notification log"
  ON public.facility_notifications_log FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- Helper Function: update_updated_at_column (if not exists)
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = TIMEZONE('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for notification preferences updated_at
DROP TRIGGER IF EXISTS trigger_facility_notification_prefs_updated_at ON public.facility_notification_preferences;
CREATE TRIGGER trigger_facility_notification_prefs_updated_at
  BEFORE UPDATE ON public.facility_notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Trigger for reviews updated_at
DROP TRIGGER IF EXISTS trigger_facility_reviews_updated_at ON public.facility_reviews;
CREATE TRIGGER trigger_facility_reviews_updated_at
  BEFORE UPDATE ON public.facility_reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Function to update facility average rating
-- ============================================================================
CREATE OR REPLACE FUNCTION update_facility_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.facilities
  SET 
    average_rating = (
      SELECT COALESCE(AVG(rating)::NUMERIC(3, 2), 0)
      FROM public.facility_reviews
      WHERE facility_id = COALESCE(NEW.facility_id, OLD.facility_id)
    ),
    total_reviews = (
      SELECT COUNT(*)
      FROM public.facility_reviews
      WHERE facility_id = COALESCE(NEW.facility_id, OLD.facility_id)
    )
  WHERE id = COALESCE(NEW.facility_id, OLD.facility_id);
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Trigger to update rating when reviews change
DROP TRIGGER IF EXISTS trigger_update_facility_rating ON public.facility_reviews;
CREATE TRIGGER trigger_update_facility_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.facility_reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_facility_rating();

-- ============================================================================
-- Function to get users to notify for a new run at a facility
-- ============================================================================
DROP FUNCTION IF EXISTS get_users_to_notify_for_facility_run(UUID, UUID);

CREATE OR REPLACE FUNCTION get_users_to_notify_for_facility_run(
  p_facility_id UUID,
  p_run_id UUID
)
RETURNS TABLE (
  user_id UUID,
  notify_new_runs BOOLEAN,
  notify_run_starting BOOLEAN,
  notify_spots_available BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    fnp.user_id,
    fnp.notify_new_runs,
    fnp.notify_run_starting,
    fnp.notify_spots_available
  FROM public.facility_notification_preferences fnp
  WHERE fnp.facility_id = p_facility_id
    AND fnp.notify_new_runs = TRUE
    -- Exclude users who already received this notification
    AND NOT EXISTS (
      SELECT 1 FROM public.facility_notifications_log fnl
      WHERE fnl.user_id = fnp.user_id
        AND fnl.run_id = p_run_id
        AND fnl.notification_type = 'new_run'
    );
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================================================
-- Performance Indexes
-- ============================================================================

-- Facility indexes
CREATE INDEX IF NOT EXISTS idx_facilities_sport_type ON public.facilities(sport_type);
CREATE INDEX IF NOT EXISTS idx_facilities_rating ON public.facilities(average_rating DESC);
CREATE INDEX IF NOT EXISTS idx_facilities_location_box ON public.facilities(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_facilities_coordinates ON public.facilities(latitude, longitude);

-- Facility favorites indexes
CREATE INDEX IF NOT EXISTS idx_facility_favorites_user_id ON public.facility_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_facility_favorites_facility_id ON public.facility_favorites(facility_id);

-- Facility reviews indexes  
CREATE INDEX IF NOT EXISTS idx_facility_reviews_facility_id ON public.facility_reviews(facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_reviews_user_id ON public.facility_reviews(user_id);

-- Runs indexes
CREATE INDEX IF NOT EXISTS idx_runs_facility_id ON public.runs(facility_id);
CREATE INDEX IF NOT EXISTS idx_runs_status ON public.runs(status);
CREATE INDEX IF NOT EXISTS idx_runs_start_time ON public.runs(start_time);
CREATE INDEX IF NOT EXISTS idx_runs_facility_start ON public.runs(facility_id, start_time);

-- ============================================================================
-- Enable Realtime (ignore errors if already added)
-- ============================================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.facility_notification_preferences;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.facilities;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.runs;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
