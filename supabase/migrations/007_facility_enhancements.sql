-- Add amenities, operating hours, and rating fields to facilities table
ALTER TABLE public.facilities
ADD COLUMN IF NOT EXISTS amenities JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS operating_hours JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS average_rating NUMERIC(3, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_reviews INTEGER DEFAULT 0;

-- Create facility_favorites table
CREATE TABLE IF NOT EXISTS public.facility_favorites (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  UNIQUE(user_id, facility_id)
);

-- Create facility_reviews table
CREATE TABLE IF NOT EXISTS public.facility_reviews (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  UNIQUE(facility_id, user_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_facility_favorites_user_id ON public.facility_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_facility_favorites_facility_id ON public.facility_favorites(facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_reviews_facility_id ON public.facility_reviews(facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_reviews_user_id ON public.facility_reviews(user_id);

-- Function to update facility average rating and total reviews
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

-- Trigger to update rating when reviews are inserted, updated, or deleted
CREATE TRIGGER trigger_update_facility_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.facility_reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_facility_rating();

-- RLS Policies for facility_favorites
ALTER TABLE public.facility_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own favorites"
  ON public.facility_favorites FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can add their own favorites"
  ON public.facility_favorites FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own favorites"
  ON public.facility_favorites FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for facility_reviews
ALTER TABLE public.facility_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view reviews"
  ON public.facility_reviews FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create reviews"
  ON public.facility_reviews FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own reviews"
  ON public.facility_reviews FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own reviews"
  ON public.facility_reviews FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = TIMEZONE('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_facility_reviews_updated_at
  BEFORE UPDATE ON public.facility_reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
