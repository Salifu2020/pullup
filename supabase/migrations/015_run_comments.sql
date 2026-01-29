-- Run Comments / Discussion

-- 1) Extend notifications type check to include comment replies
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check CHECK (type IN (
    'run_starting',
    'participant_joined',
    'run_cancelled',
    'check_in_success',
    'run_full',
    'almost_full',
    'comment_reply'
  ));

-- 2) Comments table (threaded via parent_id)
CREATE TABLE IF NOT EXISTS public.run_comments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  run_id UUID REFERENCES public.runs(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  parent_id UUID REFERENCES public.run_comments(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_run_comments_run_id ON public.run_comments(run_id);
CREATE INDEX IF NOT EXISTS idx_run_comments_user_id ON public.run_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_run_comments_parent_id ON public.run_comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_run_comments_created_at ON public.run_comments(created_at);

ALTER TABLE public.run_comments ENABLE ROW LEVEL SECURITY;

-- Anyone can view comments (runs are public in current app)
CREATE POLICY "Anyone can view run comments"
  ON public.run_comments FOR SELECT
  USING (true);

-- Only participants can create comments
CREATE POLICY "Participants can create run comments"
  ON public.run_comments FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.run_participants rp
      WHERE rp.run_id = run_comments.run_id
      AND rp.user_id = auth.uid()
    )
  );

-- Users can update/delete their own comments
CREATE POLICY "Users can update own run comments"
  ON public.run_comments FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own run comments"
  ON public.run_comments FOR DELETE
  USING (auth.uid() = user_id);

-- 3) Likes table
CREATE TABLE IF NOT EXISTS public.run_comment_likes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  comment_id UUID REFERENCES public.run_comments(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', NOW()) NOT NULL,
  UNIQUE(comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_run_comment_likes_comment_id ON public.run_comment_likes(comment_id);
CREATE INDEX IF NOT EXISTS idx_run_comment_likes_user_id ON public.run_comment_likes(user_id);

ALTER TABLE public.run_comment_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view comment likes"
  ON public.run_comment_likes FOR SELECT
  USING (true);

-- Only participants can like comments
CREATE POLICY "Participants can like comments"
  ON public.run_comment_likes FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.run_comments c
      JOIN public.run_participants rp ON rp.run_id = c.run_id
      WHERE c.id = run_comment_likes.comment_id
      AND rp.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can unlike their own likes"
  ON public.run_comment_likes FOR DELETE
  USING (auth.uid() = user_id);

-- 4) updated_at trigger for comments
CREATE OR REPLACE FUNCTION public.update_run_comment_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc', NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_run_comment_updated_at ON public.run_comments;
CREATE TRIGGER trg_update_run_comment_updated_at
BEFORE UPDATE ON public.run_comments
FOR EACH ROW EXECUTE FUNCTION public.update_run_comment_updated_at();

-- 5) Notify on reply
CREATE OR REPLACE FUNCTION public.notify_on_comment_reply()
RETURNS TRIGGER AS $$
DECLARE
  parent_comment RECORD;
  run_record RECORD;
  replier RECORD;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO parent_comment
  FROM public.run_comments
  WHERE id = NEW.parent_id;

  IF parent_comment IS NULL THEN
    RETURN NEW;
  END IF;

  -- Don't notify yourself
  IF parent_comment.user_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT r.*, f.name AS facility_name
  INTO run_record
  FROM public.runs r
  LEFT JOIN public.facilities f ON f.id = r.facility_id
  WHERE r.id = NEW.run_id;

  SELECT name INTO replier
  FROM public.users
  WHERE id = NEW.user_id;

  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    parent_comment.user_id,
    'comment_reply',
    'New Reply',
    COALESCE(replier.name, 'A player') || ' replied on ' || COALESCE(run_record.facility_name, 'a run'),
    jsonb_build_object(
      'run_id', NEW.run_id,
      'comment_id', NEW.id,
      'parent_comment_id', NEW.parent_id
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_notify_on_comment_reply ON public.run_comments;
CREATE TRIGGER trg_notify_on_comment_reply
AFTER INSERT ON public.run_comments
FOR EACH ROW
EXECUTE FUNCTION public.notify_on_comment_reply();

-- 6) Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.run_comments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.run_comment_likes;

