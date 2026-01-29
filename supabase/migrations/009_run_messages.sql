-- Create run_messages table for group chat
CREATE TABLE IF NOT EXISTS public.run_messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_run_messages_run_id ON public.run_messages(run_id);
CREATE INDEX IF NOT EXISTS idx_run_messages_user_id ON public.run_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_run_messages_created_at ON public.run_messages(created_at);

-- Enable RLS
ALTER TABLE public.run_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies for run_messages
-- Users can view messages for runs they've joined
CREATE POLICY "Users can view messages for joined runs"
  ON public.run_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.run_participants
      WHERE run_participants.run_id = run_messages.run_id
      AND run_participants.user_id = auth.uid()
    )
  );

-- Users can send messages to runs they've joined
CREATE POLICY "Users can send messages to joined runs"
  ON public.run_messages FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.run_participants
      WHERE run_participants.run_id = run_messages.run_id
      AND run_participants.user_id = auth.uid()
    )
  );

-- Users can delete their own messages
CREATE POLICY "Users can delete their own messages"
  ON public.run_messages FOR DELETE
  USING (auth.uid() = user_id);
