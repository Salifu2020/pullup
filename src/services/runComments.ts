import { supabase } from './supabase';
import { RunComment, RunCommentLike, User } from '../types';

export interface RunCommentWithMeta extends RunComment {
  user?: User;
  likeCount: number;
  likedByMe: boolean;
}

export async function fetchRunComments(runId: string, currentUserId?: string): Promise<RunCommentWithMeta[]> {
  // Fetch comments with author
  const { data: comments, error } = await supabase
    .from('run_comments')
    .select(
      `
      *,
      user:users!run_comments_user_id_fkey(
        id,
        email,
        name,
        avatar_url,
        skill_level,
        created_at
      )
    `
    )
    .eq('run_id', runId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const commentList = (comments || []) as RunComment[];
  if (commentList.length === 0) return [];

  // Fetch likes for these comments
  const commentIds = commentList.map((c) => c.id);
  const { data: likes, error: likesError } = await supabase
    .from('run_comment_likes')
    .select('*')
    .in('comment_id', commentIds);

  if (likesError) throw likesError;
  const likeList = (likes || []) as RunCommentLike[];

  const likeCountByComment = new Map<string, number>();
  const likedByMeSet = new Set<string>();

  for (const like of likeList) {
    likeCountByComment.set(like.comment_id, (likeCountByComment.get(like.comment_id) || 0) + 1);
    if (currentUserId && like.user_id === currentUserId) {
      likedByMeSet.add(like.comment_id);
    }
  }

  return (comments || []).map((c: any) => ({
    ...(c as RunComment),
    user: c.user as User | undefined,
    likeCount: likeCountByComment.get(c.id) || 0,
    likedByMe: likedByMeSet.has(c.id),
  }));
}

export async function addRunComment(params: {
  runId: string;
  userId: string;
  content: string;
  parentId?: string | null;
}): Promise<RunComment> {
  const trimmed = params.content.trim();
  if (!trimmed) throw new Error('Comment cannot be empty');

  const { data, error } = await supabase
    .from('run_comments')
    .insert({
      run_id: params.runId,
      user_id: params.userId,
      parent_id: params.parentId ?? null,
      content: trimmed,
    })
    .select()
    .single();

  if (error) throw error;
  return data as RunComment;
}

export async function deleteRunComment(commentId: string): Promise<void> {
  const { error } = await supabase.from('run_comments').delete().eq('id', commentId);
  if (error) throw error;
}

export async function toggleCommentLike(params: {
  commentId: string;
  userId: string;
  currentlyLiked: boolean;
}): Promise<void> {
  if (params.currentlyLiked) {
    const { error } = await supabase
      .from('run_comment_likes')
      .delete()
      .eq('comment_id', params.commentId)
      .eq('user_id', params.userId);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from('run_comment_likes').insert({
    comment_id: params.commentId,
    user_id: params.userId,
  });
  if (error) throw error;
}
