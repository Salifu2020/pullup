-- Create run_templates table FIRST (before adding foreign key)
CREATE TABLE IF NOT EXISTS public.run_templates (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  facility_id UUID REFERENCES public.facilities(id) ON DELETE CASCADE NOT NULL,
  format TEXT NOT NULL,
  max_players INTEGER NOT NULL,
  start_time TIME NOT NULL, -- Time of day (e.g., 18:00:00)
  recurrence_type TEXT NOT NULL CHECK (recurrence_type IN ('daily', 'weekly', 'monthly')),
  recurrence_days INTEGER[], -- For weekly: [1,3,5] = Mon, Wed, Fri (0=Sunday, 6=Saturday)
  recurrence_day_of_month INTEGER, -- For monthly: day of month (1-31)
  active BOOLEAN DEFAULT true NOT NULL,
  created_by UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_run_templates_facility_id ON public.run_templates(facility_id);
CREATE INDEX IF NOT EXISTS idx_run_templates_active ON public.run_templates(active);

-- NOW add template_id to runs table to link runs to templates (after table is created)
-- First add the column without the foreign key constraint
ALTER TABLE public.runs
ADD COLUMN IF NOT EXISTS template_id UUID;

-- Then add the foreign key constraint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'runs_template_id_fkey'
  ) THEN
    ALTER TABLE public.runs
    ADD CONSTRAINT runs_template_id_fkey 
    FOREIGN KEY (template_id) 
    REFERENCES public.run_templates(id) 
    ON DELETE SET NULL;
  END IF;
END $$;

-- Create index for template_id
CREATE INDEX IF NOT EXISTS idx_runs_template_id ON public.runs(template_id);

-- Enable RLS
ALTER TABLE public.run_templates ENABLE ROW LEVEL SECURITY;

-- RLS Policies for run_templates
-- Anyone can view active templates
CREATE POLICY "Anyone can view active templates"
  ON public.run_templates FOR SELECT
  USING (true);

-- Only admins can create templates
CREATE POLICY "Admins can create templates"
  ON public.run_templates FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid())
    AND auth.uid() = created_by
  );

-- Only admins can update templates
CREATE POLICY "Admins can update templates"
  ON public.run_templates FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid())
  );

-- Only admins can delete templates
CREATE POLICY "Admins can delete templates"
  ON public.run_templates FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid())
  );

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_run_template_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at
CREATE TRIGGER trg_update_run_template_updated_at
BEFORE UPDATE ON public.run_templates
FOR EACH ROW EXECUTE FUNCTION public.update_run_template_updated_at();

-- Function to generate runs from templates
-- This can be called manually or via a scheduled job
CREATE OR REPLACE FUNCTION public.generate_runs_from_templates()
RETURNS INTEGER AS $$
DECLARE
  template_record RECORD;
  generated_count INTEGER := 0;
  next_date DATE;
  start_datetime TIMESTAMP WITH TIME ZONE;
  days_ahead INTEGER := 30; -- Generate runs for next 30 days
  current_date DATE := CURRENT_DATE;
  target_date DATE;
  day_of_week INTEGER;
  day_of_month INTEGER;
BEGIN
  -- Loop through all active templates
  FOR template_record IN
    SELECT * FROM public.run_templates WHERE active = true
  LOOP
    -- Generate runs for the next N days
    FOR i IN 0..days_ahead LOOP
      target_date := current_date + (i || ' days')::INTERVAL;
      day_of_week := EXTRACT(DOW FROM target_date)::INTEGER;
      day_of_month := EXTRACT(DAY FROM target_date)::INTEGER;
      
      -- Check if this date matches the recurrence pattern
      CASE template_record.recurrence_type
        WHEN 'daily' THEN
          -- Daily: generate for all dates
          next_date := target_date;
        WHEN 'weekly' THEN
          -- Weekly: check if day of week matches
          IF template_record.recurrence_days IS NULL OR 
             day_of_week = ANY(template_record.recurrence_days) THEN
            next_date := target_date;
          ELSE
            next_date := NULL;
          END IF;
        WHEN 'monthly' THEN
          -- Monthly: check if day of month matches
          IF template_record.recurrence_day_of_month = day_of_month THEN
            next_date := target_date;
          ELSE
            next_date := NULL;
          END IF;
        ELSE
          next_date := NULL;
      END CASE;
      
      -- If date matches, create the run
      IF next_date IS NOT NULL THEN
        start_datetime := (next_date::TEXT || ' ' || template_record.start_time::TEXT)::TIMESTAMP WITH TIME ZONE;
        
        -- Check if run already exists for this template and date
        IF NOT EXISTS (
          SELECT 1 FROM public.runs
          WHERE template_id = template_record.id
          AND DATE(start_time) = next_date
        ) THEN
          -- Create the run
          INSERT INTO public.runs (
            facility_id,
            start_time,
            format,
            max_players,
            created_by,
            status,
            template_id
          ) VALUES (
            template_record.facility_id,
            start_datetime,
            template_record.format,
            template_record.max_players,
            template_record.created_by,
            'active',
            template_record.id
          );
          
          generated_count := generated_count + 1;
        END IF;
      END IF;
    END LOOP;
  END LOOP;
  
  RETURN generated_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
