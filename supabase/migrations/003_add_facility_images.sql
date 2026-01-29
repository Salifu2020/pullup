-- Add image_url column to facilities table
ALTER TABLE public.facilities
ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Add comment
COMMENT ON COLUMN public.facilities.image_url IS 'URL to facility image stored in Supabase Storage';
