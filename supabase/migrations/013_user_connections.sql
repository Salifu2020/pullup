-- Create user_connections table for friend requests and connections
CREATE TABLE IF NOT EXISTS public.user_connections (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  friend_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'blocked')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE(user_id, friend_id),
  CHECK (user_id != friend_id) -- Prevent self-connections
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_user_connections_user_id ON public.user_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_user_connections_friend_id ON public.user_connections(friend_id);
CREATE INDEX IF NOT EXISTS idx_user_connections_status ON public.user_connections(status);
CREATE INDEX IF NOT EXISTS idx_user_connections_user_status ON public.user_connections(user_id, status);
CREATE INDEX IF NOT EXISTS idx_user_connections_friend_status ON public.user_connections(friend_id, status);

-- Enable RLS
ALTER TABLE public.user_connections ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_connections
-- Users can view their own connections (as user or friend)
CREATE POLICY "Users can view their own connections"
  ON public.user_connections FOR SELECT
  USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- Users can create connection requests (as user_id)
CREATE POLICY "Users can create connection requests"
  ON public.user_connections FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update connections where they are the friend (to accept/reject)
-- Users can update their own sent requests (to cancel)
CREATE POLICY "Users can update relevant connections"
  ON public.user_connections FOR UPDATE
  USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- Users can delete connections where they are involved
CREATE POLICY "Users can delete their own connections"
  ON public.user_connections FOR DELETE
  USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_user_connection_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at
CREATE TRIGGER trg_update_user_connection_updated_at
BEFORE UPDATE ON public.user_connections
FOR EACH ROW EXECUTE FUNCTION public.update_user_connection_updated_at();

-- Function to automatically create reverse connection when accepted
-- This ensures bidirectional friendship
CREATE OR REPLACE FUNCTION public.create_reverse_connection()
RETURNS TRIGGER AS $$
BEGIN
  -- When a connection is accepted, check if reverse connection exists
  IF NEW.status = 'accepted' AND OLD.status = 'pending' THEN
    -- Check if reverse connection already exists
    IF NOT EXISTS (
      SELECT 1 FROM public.user_connections
      WHERE user_id = NEW.friend_id
      AND friend_id = NEW.user_id
    ) THEN
      -- Create reverse connection
      INSERT INTO public.user_connections (user_id, friend_id, status)
      VALUES (NEW.friend_id, NEW.user_id, 'accepted')
      ON CONFLICT (user_id, friend_id) DO UPDATE SET status = 'accepted';
    ELSE
      -- Update existing reverse connection to accepted
      UPDATE public.user_connections
      SET status = 'accepted', updated_at = timezone('utc', NOW())
      WHERE user_id = NEW.friend_id
      AND friend_id = NEW.user_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create reverse connection on accept
CREATE TRIGGER trg_create_reverse_connection
AFTER UPDATE ON public.user_connections
FOR EACH ROW
WHEN (NEW.status = 'accepted' AND OLD.status = 'pending')
EXECUTE FUNCTION public.create_reverse_connection();

-- Enable realtime for user_connections
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_connections;
