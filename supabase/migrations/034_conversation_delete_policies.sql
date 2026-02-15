-- Add DELETE policies for conversations and direct messages

-- Allow users to delete their own conversations
CREATE POLICY "Users can delete their own conversations" ON public.conversations
  FOR DELETE USING (auth.uid() = user_a OR auth.uid() = user_b);

-- Allow users to delete their own sent messages
CREATE POLICY "Users can delete their own messages" ON public.direct_messages
  FOR DELETE USING (auth.uid() = sender_id);
