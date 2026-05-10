import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../../services/supabase';
import {
  addRunComment,
  deleteRunComment,
  fetchRunComments,
  toggleCommentLike,
  type RunCommentWithMeta,
} from '../../services/runComments';
import { TABLES } from '../../constants/supabaseTables';
import { successHaptic } from '../../utils/haptics';
import { useAppAlert } from '../useAppAlert';

export function useRunComments(
  runId: string | undefined,
  userId: string | undefined,
  isJoined: boolean
) {
  const { showError } = useAppAlert();
  const [comments, setComments] = useState<RunCommentWithMeta[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState<RunCommentWithMeta | null>(null);
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  const fetchComments = useCallback(async () => {
    if (!runId) return;
    try {
      setCommentsLoading(true);
      const list = await fetchRunComments(runId, userId);
      setComments(list);
    } catch (error: unknown) {
      console.error('Error fetching comments:', error);
    } finally {
      setCommentsLoading(false);
    }
  }, [runId, userId]);

  useEffect(() => {
    if (!runId) return;
    fetchComments();

    const commentsSub = supabase
      .channel(`run_${runId}_comments`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: TABLES.runComments, filter: `run_id=eq.${runId}` },
        () => fetchComments()
      )
      .subscribe();

    return () => {
      commentsSub.unsubscribe();
    };
  }, [runId, fetchComments]);

  const handleSubmitComment = useCallback(async () => {
    if (!userId || !runId) return;
    if (!isJoined) {
      Alert.alert('Join required', 'Join this run to post in the discussion.');
      return;
    }
    const trimmed = newComment.trim();
    if (!trimmed) return;

    setCommentSubmitting(true);
    try {
      await addRunComment({
        runId,
        userId,
        content: trimmed,
        parentId: replyTo?.id || null,
      });
      setNewComment('');
      setReplyTo(null);
      successHaptic();
      fetchComments();
    } catch (error: unknown) {
      console.error('Error submitting comment:', error);
      const msg = error instanceof Error ? error.message : undefined;
      showError(msg, 'Failed to post comment');
    } finally {
      setCommentSubmitting(false);
    }
  }, [userId, runId, isJoined, newComment, replyTo, fetchComments, showError]);

  const handleToggleLike = useCallback(
    async (comment: RunCommentWithMeta) => {
      if (!userId) return;
      setComments((prev) =>
        prev.map((c) => {
          if (c.id !== comment.id) return c;
          const nextLiked = !c.likedByMe;
          return {
            ...c,
            likedByMe: nextLiked,
            likeCount: Math.max(0, (c.likeCount || 0) + (nextLiked ? 1 : -1)),
          };
        })
      );

      try {
        await toggleCommentLike({
          commentId: comment.id,
          userId,
          currentlyLiked: comment.likedByMe,
        });
      } catch (error: unknown) {
        console.error('Error toggling like:', error);
        fetchComments();
      }
    },
    [userId, fetchComments]
  );

  const handleDeleteComment = useCallback(
    (commentId: string) => {
      Alert.alert('Delete comment', 'Delete this comment?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteRunComment(commentId);
              successHaptic();
              fetchComments();
            } catch (error: unknown) {
              console.error('Error deleting comment:', error);
              showError(undefined, 'Failed to delete comment');
            }
          },
        },
      ]);
    },
    [fetchComments, showError]
  );

  return {
    comments,
    commentsLoading,
    newComment,
    setNewComment,
    replyTo,
    setReplyTo,
    commentSubmitting,
    fetchComments,
    handleSubmitComment,
    handleToggleLike,
    handleDeleteComment,
  };
}
