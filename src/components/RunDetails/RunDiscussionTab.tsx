import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Run, User } from '../../types';
import { RunCommentWithMeta } from '../../services/runComments';
import { Colors } from '../../styles/typography';

interface RatingValues {
  overall: number;
  sportsmanship: number;
  skill: number;
  punctuality: number;
  comment: string;
}

export interface RunDiscussionTabProps {
  run: Run;
  user: User | null;
  isJoined: boolean;
  comments: RunCommentWithMeta[];
  commentsLoading: boolean;
  newComment: string;
  replyTo: RunCommentWithMeta | null;
  commentSubmitting: boolean;
  ratingValues: Record<string, RatingValues>;
  submittingRatings: Record<string, boolean>;
  onNewCommentChange: (v: string) => void;
  onReplyToChange: (c: RunCommentWithMeta | null) => void;
  onSubmitComment: () => void;
  onToggleLike: (comment: RunCommentWithMeta) => void;
  onDeleteComment: (id: string) => void;
  onReportComment: (comment: RunCommentWithMeta) => void;
  onUpdateRating: (
    userId: string,
    field: 'overall' | 'sportsmanship' | 'skill' | 'punctuality' | 'comment',
    value: number | string
  ) => void;
  onSubmitRating: (userId: string) => void;
}

export function RunDiscussionTab({
  run,
  user,
  isJoined,
  comments,
  commentsLoading,
  newComment,
  replyTo,
  commentSubmitting,
  ratingValues,
  submittingRatings,
  onNewCommentChange,
  onReplyToChange,
  onSubmitComment,
  onToggleLike,
  onDeleteComment,
  onReportComment,
  onUpdateRating,
  onSubmitRating,
}: RunDiscussionTabProps) {
  const canRatePlayers = () => {
    if (!run || !user || !isJoined) return false;
    if (run.status === 'cancelled') return false;
    return new Date(run.start_time) < new Date();
  };

  const renderStarRow = (
    ratedUserId: string,
    label: string,
    field: 'overall' | 'sportsmanship' | 'skill' | 'punctuality'
  ) => {
    const current = ratingValues[ratedUserId]?.[field] || 0;
    return (
      <View style={styles.ratingRow}>
        <Text style={styles.ratingLabel}>{label}</Text>
        <View style={styles.ratingStars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity
              key={star}
              onPress={() => onUpdateRating(ratedUserId, field, star)}
              style={styles.ratingStarButton}
            >
              <Ionicons
                name={star <= current ? 'star' : 'star-outline'}
                size={18}
                color={star <= current ? '#FFD700' : '#ccc'}
              />
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const renderComment = (comment: RunCommentWithMeta, repliesByParent: Map<string, RunCommentWithMeta[]>, isReply = false): React.ReactNode => {
    const isMine = comment.user_id === user?.id;
    const removed = Boolean(comment.removed_at);
    return (
      <View key={comment.id} style={[styles.commentCard, isReply && styles.replyCard]}>
        <View style={styles.commentTopRow}>
          <View style={styles.commentAuthorRow}>
            {comment.user?.avatar_url ? (
              <Image
                source={{ uri: comment.user.avatar_url }}
                style={styles.commentAvatar}
                contentFit="cover"
              />
            ) : (
              <View style={styles.commentAvatarPlaceholder}>
                <Ionicons name="person" size={14} color="#666" />
              </View>
            )}
            <Text style={styles.commentAuthor}>{comment.user?.name || 'Anonymous'}</Text>
          </View>
          {!removed ? (
          <View style={styles.commentActionsRow}>
            <TouchableOpacity
              onPress={() => onToggleLike(comment)}
              style={styles.commentActionBtn}
            >
              <Ionicons
                name={comment.likedByMe ? 'heart' : 'heart-outline'}
                size={16}
                color={comment.likedByMe ? '#FF3B30' : '#999'}
              />
              <Text style={styles.commentActionText}>{comment.likeCount || 0}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onReplyToChange(comment)}
              style={styles.commentActionBtn}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={16} color="#999" />
              <Text style={styles.commentActionText}>Reply</Text>
            </TouchableOpacity>
            {!isMine && (
              <TouchableOpacity
                onPress={() => onReportComment(comment)}
                style={styles.commentActionBtn}
              >
                <Ionicons name="flag-outline" size={16} color="#FF9500" />
              </TouchableOpacity>
            )}
            {isMine && (
              <TouchableOpacity
                onPress={() => onDeleteComment(comment.id)}
                style={styles.commentActionBtn}
              >
                <Ionicons name="trash-outline" size={16} color="#FF3B30" />
              </TouchableOpacity>
            )}
          </View>
          ) : null}
        </View>
        <Text style={[styles.commentContent, removed && styles.commentRemoved]}>
          {removed ? '[Removed by PullUp]' : comment.content}
        </Text>
        {!isReply
          ? (repliesByParent.get(comment.id) || []).map((r) =>
              renderComment(r, repliesByParent, true)
            )
          : null}
      </View>
    );
  };

  return (
    <>
      {/* Comments */}
      <View style={styles.section}>
        <View style={styles.discussionHeader}>
          <Text style={styles.label}>Discussion</Text>
          {comments.length > 0 && (
            <Text style={styles.discussionCount}>{`${comments.length} comments`}</Text>
          )}
        </View>

        {commentsLoading ? (
          <ActivityIndicator color="#5ac8fa" />
        ) : comments.length === 0 ? (
          <Text style={styles.emptyText}>
            No comments yet. Be the first to start the discussion.
          </Text>
        ) : (
          <View style={styles.commentsList}>
            {(() => {
              const parents = comments.filter((c) => !c.parent_id);
              const repliesByParent = new Map<string, RunCommentWithMeta[]>();
              comments
                .filter((c) => c.parent_id)
                .forEach((c) => {
                  const pid = c.parent_id as string;
                  repliesByParent.set(pid, [...(repliesByParent.get(pid) || []), c]);
                });
              return parents.map((p) => renderComment(p, repliesByParent, false));
            })()}
          </View>
        )}

        {!user ? (
          <Text style={styles.hintText}>Sign in to view and post comments.</Text>
        ) : !isJoined ? (
          <Text style={styles.hintText}>Join this run to post comments.</Text>
        ) : null}
      </View>

      {/* Player Ratings */}
      {canRatePlayers() && run.participants && run.participants.length > 1 && (
        <View style={styles.section}>
          <Text style={styles.label}>Rate Players</Text>
          <View style={styles.ratingsList}>
            {run.participants
              .filter((p) => p.user_id !== user?.id)
              .map((participant) => {
                const participantUser = participant.user;
                const ratedUserId = participant.user_id;
                const rating = ratingValues[ratedUserId] || {
                  overall: 0,
                  sportsmanship: 0,
                  skill: 0,
                  punctuality: 0,
                  comment: '',
                };
                return (
                  <View key={participant.id} style={styles.ratingCard}>
                    <View style={styles.ratingHeader}>
                      <Text style={styles.ratingName}>
                        {participantUser?.name || 'Anonymous'}
                      </Text>
                      {rating.overall > 0 && (
                        <View style={styles.ratingSubmittedBadge}>
                          <Ionicons name="checkmark-circle" size={12} color="#34C759" />
                          <Text style={styles.ratingSubmittedText}>Rated</Text>
                        </View>
                      )}
                    </View>
                    {renderStarRow(ratedUserId, 'Overall', 'overall')}
                    {renderStarRow(ratedUserId, 'Sportsmanship', 'sportsmanship')}
                    {renderStarRow(ratedUserId, 'Skill', 'skill')}
                    {renderStarRow(ratedUserId, 'Punctuality', 'punctuality')}
                    <TextInput
                      style={styles.ratingCommentInput}
                      placeholder="Optional comment"
                      placeholderTextColor="#999"
                      value={rating.comment}
                      onChangeText={(t) => onUpdateRating(ratedUserId, 'comment', t)}
                      multiline
                    />
                    <TouchableOpacity
                      style={styles.submitRatingButton}
                      onPress={() => onSubmitRating(ratedUserId)}
                      disabled={submittingRatings[ratedUserId]}
                    >
                      {submittingRatings[ratedUserId] ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <>
                          <Ionicons name="star" size={16} color="#fff" />
                          <Text style={styles.submitRatingText}>Submit Rating</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
          </View>
        </View>
      )}

      {/* Comment Composer — sits inside the scroll so it is naturally at the bottom */}
      <View style={styles.composerContainer}>
        {replyTo && (
          <View style={styles.replyingToRow}>
            <Text style={styles.replyingToText}>
              {`Replying to ${replyTo.user?.name || 'Anonymous'}`}
            </Text>
            <TouchableOpacity
              onPress={() => onReplyToChange(null)}
              style={styles.replyingToClose}
            >
              <Ionicons name="close" size={16} color="#999" />
            </TouchableOpacity>
          </View>
        )}
        {user ? (
          <>
            {!isJoined && (
              <Text style={styles.hintText}>Join this run to post comments.</Text>
            )}
            <View style={styles.commentComposer}>
              <TextInput
                value={newComment}
                onChangeText={onNewCommentChange}
                placeholder={replyTo ? 'Write a reply…' : 'Write a comment…'}
                placeholderTextColor="#999"
                style={styles.commentInput}
                multiline
                editable={isJoined}
              />
              <TouchableOpacity
                onPress={onSubmitComment}
                style={styles.commentSendBtn}
                disabled={commentSubmitting || !newComment.trim() || !isJoined}
              >
                {commentSubmitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Ionicons name="send" size={18} color="#fff" />
                )}
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <Text style={styles.hintText}>Sign in to post comments.</Text>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  label: { fontSize: 14, fontWeight: '700', color: '#667', marginBottom: 4 },
  emptyText: { fontSize: 13, color: '#667' },
  hintText: { fontSize: 12, color: '#667', marginTop: 8 },
  discussionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  discussionCount: { fontSize: 12, color: '#667' },
  commentsList: { gap: 10, marginTop: 8 },
  commentCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  replyCard: {
    marginTop: 10,
    marginLeft: 18,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  commentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  commentAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  commentAvatar: { width: 26, height: 26, borderRadius: 13 },
  commentAvatarPlaceholder: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAuthor: { fontSize: 13, fontWeight: '600', color: Colors.textGreenMid },
  commentActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  commentActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  commentActionText: { fontSize: 12, color: '#667' },
  commentContent: { fontSize: 13, color: Colors.textGreenMuted, lineHeight: 18 },
  commentRemoved: { fontStyle: 'italic', color: 'rgba(255,255,255,0.38)' },
  ratingsList: { marginTop: 8, gap: 12 },
  ratingCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ratingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  ratingName: { fontSize: 14, fontWeight: '600', color: Colors.textLight },
  ratingSubmittedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(52,199,89,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  ratingSubmittedText: { fontSize: 12, color: '#34C759', fontWeight: '600' },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  ratingLabel: { fontSize: 12, color: '#667', width: 110 },
  ratingStars: { flexDirection: 'row', gap: 4 },
  ratingStarButton: { padding: 2 },
  ratingCommentInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 10,
    marginTop: 8,
    minHeight: 40,
    fontSize: 13,
    color: Colors.textLight,
  },
  submitRatingButton: {
    marginTop: 10,
    backgroundColor: '#34C759',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  submitRatingText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  composerContainer: {
    paddingTop: 8,
    paddingBottom: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(52,199,89,0.1)',
  },
  replyingToRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 10,
  },
  replyingToText: { fontSize: 12, color: '#34C759', fontWeight: '600' },
  replyingToClose: { padding: 4 },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  commentInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.textLight,
    minHeight: 42,
    maxHeight: 120,
  },
  commentSendBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
