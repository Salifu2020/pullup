import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Linking,
  Dimensions,
  Modal,
} from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import {
  getMessages,
  sendMessage,
  markMessagesAsRead,
  unsendMessage,
  updateMessage,
  toggleReaction,
  DirectMessage,
  LocalMessage,
  getDeliveryStatus,
} from '../../src/services/directMessages';
import { supabase } from '../../src/services/supabase';
import {
  fetchLinkPreview,
  extractFirstUrl,
  LinkPreviewData,
} from '../../src/services/linkPreview';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';
import { uploadImageToStorage } from '../../src/services/imageUpload';
import { uploadAudioToStorage } from '../../src/services/audioUpload';
import {
  useAudioRecorder,
  useAudioPlayer,
  useAudioPlayerStatus,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
} from 'expo-audio';
import { Colors, T } from '../../src/styles/typography';
import { ReportContentModal } from '../../src/components/ReportContentModal';
import { ChatPitchBackground, CHAT_PITCH_BASE } from '../../src/components/ChatPitchBackground';
import { getConnectionStatus } from '../../src/services/userConnections';
import {
  extractRunIdFromShareContent,
  getRunShareWebUrl,
  isRunShareContent,
} from '../../src/utils/shareLinks';
import { getUserReferralCode } from '../../src/services/referrals';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IMAGE_PATTERN = /^__IMG__\|(.+)$/;
const VOICE_PATTERN = /^__VOICE__\|(.+)$/;
const VIDEO_PATTERN = /^__VIDEO__\|(.+)$/;

const QUICK_REACTIONS = ['👍', '❤️', '⚽', '😂', '🔥', '💪'] as const;

// ────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────

function formatMessageTime(dateString: string) {
  return new Date(dateString).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDateSeparator(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === now.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

function isSameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function isConsecutive(prev: DirectMessage | null, curr: DirectMessage) {
  if (!prev) return false;
  if (prev.sender_id !== curr.sender_id) return false;
  const diff = new Date(curr.created_at).getTime() - new Date(prev.created_at).getTime();
  return diff < 120000; // 2 minutes
}

// ────────────────────────────────────────────────────────────
// Run Preview Card (inline)
// ────────────────────────────────────────────────────────────

function RunPreviewCard({ runId, onPress }: { runId: string; onPress: () => void }) {
  const [run, setRun] = useState<any>(null);

  useEffect(() => {
    supabase
      .from('runs')
      .select('id, format, start_time, max_players, status, facility:facilities(name, sport_type)')
      .eq('id', runId)
      .single()
      .then(({ data }) => setRun(data))
      .catch(() => {});
  }, [runId]);

  if (!run) {
    return (
      <TouchableOpacity style={styles.runPreviewCard} onPress={onPress}>
        <View style={styles.runPreviewLoading}>
          <ActivityIndicator size="small" color="#34C759" />
          <Text style={styles.runPreviewLoadingText}>Loading run...</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const facilityName = run.facility?.name || 'Unknown Facility';
  const dateStr = new Date(run.start_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = new Date(run.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return (
    <TouchableOpacity style={styles.runPreviewCard} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.runPreviewIconWrap}>
        <Ionicons name="basketball" size={20} color="#34C759" />
      </View>
      <View style={styles.runPreviewInfo}>
        <Text style={styles.runPreviewFacility} numberOfLines={1}>{facilityName}</Text>
        <Text style={styles.runPreviewMeta}>{run.format} · {dateStr} at {timeStr}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={Colors.textIconMuted} />
    </TouchableOpacity>
  );
}

// ────────────────────────────────────────────────────────────
// Link Preview Card
// ────────────────────────────────────────────────────────────

function LinkPreviewCard({
  url,
  onPress,
}: {
  url: string;
  onPress: () => void;
}) {
  const [preview, setPreview] = useState<LinkPreviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchLinkPreview(url).then((data) => {
      if (!cancelled && data) setPreview(data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (loading) {
    return (
      <TouchableOpacity style={styles.linkPreviewCard} onPress={onPress}>
        <View style={styles.linkPreviewLoading}>
          <ActivityIndicator size="small" color="#34C759" />
          <Text style={styles.linkPreviewLoadingText}>Loading preview...</Text>
        </View>
      </TouchableOpacity>
    );
  }

  if (!preview) {
    return (
      <TouchableOpacity style={styles.linkPreviewCard} onPress={onPress} activeOpacity={0.8}>
        <Ionicons name="link" size={18} color="#34C759" />
        <Text style={styles.linkPreviewUrl} numberOfLines={1}>{url}</Text>
        <Ionicons name="open-outline" size={14} color={Colors.textIconMuted} />
      </TouchableOpacity>
    );
  }

  const hasImage = !!preview.image;
  const hostname = (() => {
    try { return new URL(url).hostname; } catch { return url; }
  })();
  return (
    <TouchableOpacity style={styles.linkPreviewCard} onPress={onPress} activeOpacity={0.8}>
      {hasImage && (
        <Image
          source={{ uri: preview.image! }}
          style={styles.linkPreviewImage}
          contentFit="cover"
        />
      )}
      <View style={styles.linkPreviewContent}>
        <Text style={styles.linkPreviewTitle} numberOfLines={2}>
          {preview.title || hostname}
        </Text>
        {preview.description ? (
          <Text style={styles.linkPreviewDesc} numberOfLines={2}>
            {preview.description}
          </Text>
        ) : null}
        <Text style={styles.linkPreviewUrl} numberOfLines={1}>
          {hostname}
        </Text>
      </View>
      <Ionicons name="open-outline" size={16} color={Colors.textIconMuted} />
    </TouchableOpacity>
  );
}

// ────────────────────────────────────────────────────────────
// Voice Message Player
// ────────────────────────────────────────────────────────────

function VoiceMessagePlayer({
  uri,
  isMe,
}: {
  uri: string;
  isMe: boolean;
}) {
  const player = useAudioPlayer(uri, { shouldPlay: false });
  const status = useAudioPlayerStatus(player);

  const togglePlay = useCallback(() => {
    if (status.playing) {
      player.pause();
    } else {
      if (status.duration != null && status.currentTime >= status.duration - 0.1) {
        player.seekTo(0);
      }
      player.play();
    }
  }, [player, status.playing, status.currentTime, status.duration]);

  const durationStr = status.duration != null ? `${Math.round(status.duration)}s` : '';

  return (
    <TouchableOpacity
      style={[styles.voiceMessageRow, isMe && styles.voiceMessageRowMe]}
      onPress={togglePlay}
      activeOpacity={0.8}
    >
      <View style={[styles.voicePlayButton, isMe && styles.voicePlayButtonMe]}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={18} color={isMe ? '#0a1a10' : '#34C759'} />
      </View>
      <Text style={[styles.voiceDuration, isMe && styles.voiceDurationMe]}>
        {status.playing ? 'Playing…' : durationStr || 'Voice message'}
      </Text>
    </TouchableOpacity>
  );
}

// ────────────────────────────────────────────────────────────
// Main Component
// ────────────────────────────────────────────────────────────

export default function ConversationScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { conversationId, friendName, friendAvatar, friendId } = useLocalSearchParams<{
    conversationId: string;
    friendName: string;
    friendAvatar: string;
    friendId: string;
  }>();

  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<DirectMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<DirectMessage | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const [showShareRunModal, setShowShareRunModal] = useState(false);
  const [shareRunRuns, setShareRunRuns] = useState<any[]>([]);
  const [shareRunLoading, setShareRunLoading] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [reportMessage, setReportMessage] = useState<DirectMessage | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const flatListRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<any>(null);
  const hasScrolledToBottomRef = useRef(false);
  const loadMoreInProgressRef = useRef(false);
  const skipScrollToEndRef = useRef(false);

  const MESSAGE_PAGE_SIZE = 50;
  const LOAD_MORE_THRESHOLD = 80;

  const otherUserId = useMemo(() => {
    if (friendId) return friendId;
    if (!conversationId || !user?.id) return null;
    const parts = conversationId.split('_');
    if (parts.length !== 2) return null;
    const [a, b] = parts;
    if (a === user.id) return b;
    if (b === user.id) return a;
    return null;
  }, [friendId, conversationId, user?.id]);

  useEffect(() => {
    if (!user?.id || !otherUserId) {
      setIsBlocked(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const c = await getConnectionStatus(user.id, otherUserId);
        if (!cancelled) setIsBlocked(c?.status === 'blocked');
      } catch {
        if (!cancelled) setIsBlocked(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, otherUserId]);

  // ── Data fetching ──────────────────────────────────────────

  const fetchMessages = useCallback(async () => {
    if (!conversationId) return;
    try {
      const data = await getMessages(conversationId, MESSAGE_PAGE_SIZE);
      setMessages(data);
      setHasMore(data.length >= MESSAGE_PAGE_SIZE);
      if (user) {
        await markMessagesAsRead(conversationId, user.id);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setLoading(false);
    }
  }, [conversationId, user]);

  const fetchMoreMessages = useCallback(async () => {
    if (!conversationId || !hasMore || loadingMore || messages.length === 0 || loadMoreInProgressRef.current) return;
    const oldestCreatedAt = messages[0].created_at;
    loadMoreInProgressRef.current = true;
    setLoadingMore(true);
    try {
      const older = await getMessages(conversationId, MESSAGE_PAGE_SIZE, oldestCreatedAt);
      if (older.length < MESSAGE_PAGE_SIZE) setHasMore(false);
      if (older.length > 0) {
        skipScrollToEndRef.current = true;
        setMessages((prev) => [...older, ...prev]);
      }
    } catch (error) {
      console.error('Error loading more messages:', error);
    } finally {
      setLoadingMore(false);
      loadMoreInProgressRef.current = false;
    }
  }, [conversationId, hasMore, loadingMore, messages]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleScroll = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number }; contentSize: { height: number }; layoutMeasurement: { height: number } } }) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      if (contentOffset.y + layoutMeasurement.height > contentSize.height - LOAD_MORE_THRESHOLD) {
        hasScrolledToBottomRef.current = true;
      }
      if (
        hasScrolledToBottomRef.current &&
        contentOffset.y < LOAD_MORE_THRESHOLD &&
        hasMore &&
        !loadingMore &&
        messages.length > 0
      ) {
        fetchMoreMessages();
      }
    },
    [hasMore, loadingMore, messages.length, fetchMoreMessages]
  );

  // ── Realtime messages ──────────────────────────────────────
  // Uses notifications table (where DMs are stored); filters client-side by conversation_key
  useEffect(() => {
    if (!conversationId || !user) return;

    const subscription = supabase
      .channel(`dm-${conversationId}-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          const row = payload.new;
          if (row.type !== 'direct_message' || row.data?.conversation_key !== conversationId) return;

          const isFromMe = row.data?.sender_id === user.id;
          const readAt = isFromMe
            ? (row.data?.read_by_recipient_at || null)
            : (row.read ? row.created_at : null);
          const deliveredAt = isFromMe ? (row.data?.delivered_at || null) : null;
          const msg: DirectMessage = {
            id: row.id,
            conversation_id: conversationId,
            sender_id: row.data?.sender_id || '',
            content: row.message || '',
            read_at: readAt,
            delivered_at: deliveredAt,
            created_at: row.created_at,
            sender: !isFromMe && friendId ? { id: friendId, name: friendName as string, avatar_url: friendAvatar as string } as import('../../src/types').User : undefined,
          };
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          if (row.data?.sender_id !== user.id) {
            markMessagesAsRead(conversationId, user.id);
            setOtherTyping(false);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          const row = payload.new;
          if (row.type !== 'direct_message' || row.data?.conversation_key !== conversationId) return;
          const readByRecipientAt = row.data?.read_by_recipient_at;
          const deliveredAt = row.data?.delivered_at;
          const editedAt = row.data?.edited_at;
          const reactions = row.data?.reactions;
          const isMyMessage = row.data?.sender_id === user.id;
          if (isMyMessage && (readByRecipientAt || deliveredAt)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === row.id
                  ? {
                      ...m,
                      read_at: readByRecipientAt ?? m.read_at,
                      delivered_at: deliveredAt ?? m.delivered_at,
                    }
                  : m
              )
            );
          }
          if (editedAt && row.message) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === row.id
                  ? { ...m, content: row.message, edited_at: editedAt }
                  : m
              )
            );
          }
          if (reactions) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === row.id
                  ? { ...m, reactions: reactions as Record<string, string[]> }
                  : m
              )
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          const old = payload.old;
          if (old?.data?.conversation_key !== conversationId) return;
          const deletedId = old?.id;
          if (deletedId) {
            setMessages((prev) => prev.filter((m) => m.id !== deletedId));
          }
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [conversationId, user, friendId, friendName, friendAvatar]);

  // ── Presence / typing indicator ────────────────────────────

  useEffect(() => {
    if (!conversationId || !user) return;

    const presenceChannel = supabase.channel(`typing-${conversationId}`, {
      config: { presence: { key: user.id } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        const otherUserTyping = Object.entries(state).some(
          ([key, presences]: [string, any]) =>
            key !== user.id && presences.some((p: any) => p.typing)
        );
        setOtherTyping(otherUserTyping);
      })
      .subscribe(async (status: string) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({ typing: false });
        }
      });

    channelRef.current = presenceChannel;

    return () => {
      presenceChannel.unsubscribe();
      channelRef.current = null;
    };
  }, [conversationId, user]);

  const broadcastTyping = useCallback(
    (typing: boolean) => {
      if (!channelRef.current) return;
      channelRef.current.track({ typing });
    },
    []
  );

  const handleInputChange = useCallback(
    (text: string) => {
      setInputText(text);

      if (!isTyping && text.length > 0) {
        setIsTyping(true);
        broadcastTyping(true);
      }

      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        setIsTyping(false);
        broadcastTyping(false);
      }, 2000);
    },
    [isTyping, broadcastTyping]
  );

  // ── Send message (with optimistic update & retry) ────────────

  const createOptimisticMessage = useCallback(
    (content: string): LocalMessage => ({
      id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      conversation_id: conversationId!,
      sender_id: user!.id,
      content,
      read_at: null,
      delivered_at: null,
      created_at: new Date().toISOString(),
      _localStatus: 'sending',
    }),
    [conversationId, user]
  );

  const handleRetryMessage = useCallback(
    async (failedMessage: LocalMessage) => {
      if (!user || !conversationId || failedMessage._localStatus !== 'failed') return;
      if (isBlocked) {
        Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
        return;
      }
      const content = failedMessage.content;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === failedMessage.id ? { ...m, _localStatus: 'sending' as const } : m
        )
      );
      mediumHaptic();
      try {
        const msg = await sendMessage(conversationId, user.id, content);
        setMessages((prev) =>
          prev.map((m) => (m.id === failedMessage.id ? { ...msg } : m))
        );
      } catch (error: any) {
        console.error('Error retrying message:', error);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === failedMessage.id ? { ...m, _localStatus: 'failed' as const } : m
          )
        );
      }
    },
    [conversationId, user, isBlocked]
  );

  const handleSend = async () => {
    if (!inputText.trim() || !user || !conversationId) return;
    if (isBlocked) {
      Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
      return;
    }

    let text = inputText.trim();
    if (replyTo && !editingMessage) {
      const replySnippet = replyTo.content.length > 50
        ? replyTo.content.substring(0, 50) + '…'
        : replyTo.content;
      text = `> ${replySnippet}\n\n${text}`;
    }

    if (editingMessage) {
      setSending(true);
      mediumHaptic();
      try {
        await updateMessage(editingMessage.id, user.id, text);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMessage.id ? { ...m, content: text, edited_at: new Date().toISOString() } : m
          )
        );
        setEditingMessage(null);
        setInputText('');
        successHaptic();
      } catch (error: any) {
        Alert.alert('Error', error.message || 'Failed to edit message');
      } finally {
        setSending(false);
      }
      return;
    }

    const tempMsg = createOptimisticMessage(text);
    setInputText('');
    setReplyTo(null);
    setMessages((prev) => [...prev, tempMsg]);
    setSending(true);
    setIsTyping(false);
    broadcastTyping(false);
    mediumHaptic();

    try {
      const msg = await sendMessage(conversationId, user.id, text);
      setMessages((prev) => {
        const withoutPending = prev.filter((m) => m.id !== tempMsg.id);
        const hasExisting = withoutPending.some((m) => m.id === msg.id);
        if (hasExisting) {
          return withoutPending.map((m) => (m.id === msg.id ? { ...m, ...msg } : m));
        }
        return [...withoutPending, msg];
      });
    } catch (error: any) {
      console.error('Error sending message:', error);
      setInputText(text);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempMsg.id ? { ...m, _localStatus: 'failed' as const } : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  // ── Voice message recording ────────────────────────────────

  const handleStartRecording = useCallback(async () => {
    if (!user || !conversationId || !audioRecorder) return;
    try {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!granted) {
        Alert.alert('Permission needed', 'Microphone access is required for voice messages.');
        return;
      }
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      mediumHaptic();
    } catch (err: any) {
      console.error('Start recording:', err);
      const msg = err?.message || err?.toString?.() || 'Could not start recording.';
      Alert.alert('Recording Failed', msg);
    }
  }, [user, conversationId, audioRecorder]);

  const handleStopRecording = useCallback(async () => {
    if (!audioRecorder?.isRecording || !user || !conversationId) return;
    const status = audioRecorder.getStatus();
    if (status.durationMillis < 500) {
      Alert.alert('Too Short', 'Please record for at least half a second.');
      return;
    }
    if (isBlocked) {
      Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
      return;
    }
    try {
      await audioRecorder.stop();
      const uri = audioRecorder.uri ?? audioRecorder.getStatus()?.url ?? null;
      if (!uri) {
        Alert.alert('Recording Failed', 'Could not access the recording file.');
        return;
      }
      setVoiceUploading(true);
      const filePath = `facilities/chat/${conversationId}/${Date.now()}`;
      const uploaded = await uploadAudioToStorage(uri, filePath);
      if (uploaded) {
        const voiceContent = `__VOICE__|${uploaded}`;
        const msg = await sendMessage(conversationId, user.id, voiceContent);
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        successHaptic();
        setAttachOpen(false);
      }
    } catch (err: any) {
      console.error('Voice send error:', err);
      Alert.alert('Error', 'Failed to send voice message.');
    } finally {
      setVoiceUploading(false);
    }
  }, [audioRecorder, user, conversationId, isBlocked]);

  // ── Image sending ──────────────────────────────────────────

  const sendImageFromUri = useCallback(
    async (imageUri: string) => {
      if (!user || !conversationId) return;
      if (isBlocked) {
        Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
        return;
      }
      setImageUploading(true);
      mediumHaptic();

      try {
        const fileName = `chat/${conversationId}/${Date.now()}.jpg`;
        const uploaded = await uploadImageToStorage(imageUri, fileName);

        if (uploaded) {
          const imageContent = `__IMG__|${uploaded}`;
          const msg = await sendMessage(conversationId, user.id, imageContent);
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          successHaptic();
        } else {
          Alert.alert('Error', 'Failed to upload image');
        }
      } catch (error: any) {
        console.error('Error sending image:', error);
        Alert.alert('Error', 'Failed to send image');
      } finally {
        setImageUploading(false);
      }
    },
    [user, conversationId, isBlocked]
  );

  const sendMultipleImages = useCallback(
    async (uris: string[]) => {
      if (!user || !conversationId || uris.length === 0) return;
      if (isBlocked) {
        Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
        return;
      }
      setImageUploading(true);
      mediumHaptic();

      try {
        let successCount = 0;
        for (const uri of uris) {
          const fileName = `chat/${conversationId}/${Date.now()}-${successCount}.jpg`;
          const uploaded = await uploadImageToStorage(uri, fileName);
          if (uploaded) {
            const imageContent = `__IMG__|${uploaded}`;
            const msg = await sendMessage(conversationId, user.id, imageContent);
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
            successCount++;
          }
        }
        if (successCount > 0) successHaptic();
        if (successCount < uris.length) {
          Alert.alert('Partial upload', `${successCount} of ${uris.length} images sent.`);
        }
      } catch (error: any) {
        console.error('Error sending images:', error);
        Alert.alert('Error', 'Failed to send images');
      } finally {
        setImageUploading(false);
      }
    },
    [user, conversationId, isBlocked]
  );

  const sendVideoFromUri = useCallback(
    async (videoUri: string) => {
      if (!user || !conversationId) return;
      if (isBlocked) {
        Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
        return;
      }
      setVideoUploading(true);
      mediumHaptic();
      try {
        const filePath = `facilities/chat/${conversationId}/${Date.now()}`;
        const uploaded = await uploadVideoToStorage(videoUri, filePath);
        if (uploaded) {
          const videoContent = `__VIDEO__|${uploaded}`;
          const msg = await sendMessage(conversationId, user.id, videoContent);
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          successHaptic();
        } else {
          Alert.alert('Error', 'Failed to upload video');
        }
      } catch (error: any) {
        console.error('Error sending video:', error);
        Alert.alert('Error', 'Failed to send video');
      } finally {
        setVideoUploading(false);
      }
    },
    [user, conversationId, isBlocked]
  );

  const handlePickVideo = () => {
    if (!user || !conversationId) return;
    Alert.alert(
      'Send Video',
      'Short clips up to 30 seconds',
      [
        {
          text: 'Record video',
          onPress: async () => {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permission needed', 'Please allow access to your camera.');
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: ['videos'],
              videoMaxDuration: 30,
            });
            if (!result.canceled && result.assets[0]) {
              await sendVideoFromUri(result.assets[0].uri);
            }
          },
        },
        {
          text: 'Choose from library',
          onPress: async () => {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permission needed', 'Please allow access to your media library.');
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['videos'],
              videoMaxDuration: 30,
            });
            if (!result.canceled && result.assets[0]) {
              const asset = result.assets[0];
              if (asset.duration != null && asset.duration > 30000) {
                Alert.alert('Video too long', 'Please select a video under 30 seconds.');
                return;
              }
              await sendVideoFromUri(asset.uri);
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handlePickImage = () => {
    if (!user || !conversationId) return;
    setAttachOpen(false);

    Alert.alert(
      'Add Media',
      undefined,
      [
        {
          text: 'Photo',
          onPress: () => {
            Alert.alert(
              'Add Photo',
              undefined,
              [
                {
                  text: 'Take photo',
                  onPress: async () => {
                    const { status } = await ImagePicker.requestCameraPermissionsAsync();
                    if (status !== 'granted') {
                      Alert.alert('Permission needed', 'Please allow access to your camera.');
                      return;
                    }
                    const result = await ImagePicker.launchCameraAsync({
                      mediaTypes: ['images'],
                      allowsEditing: true,
                      quality: 0.7,
                    });
                    if (!result.canceled && result.assets[0]) {
                      await sendImageFromUri(result.assets[0].uri);
                    }
                  },
                },
                {
                  text: 'Choose from library',
                  onPress: async () => {
                    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (status !== 'granted') {
                      Alert.alert('Permission needed', 'Please allow access to your photo library.');
                      return;
                    }
                    const result = await ImagePicker.launchImageLibraryAsync({
                      mediaTypes: ['images'],
                      allowsEditing: false,
                      quality: 0.7,
                      allowsMultipleSelection: true,
                    });
                    if (!result.canceled && result.assets.length > 0) {
                      const uris = result.assets.map((a) => a.uri).filter(Boolean);
                      if (uris.length === 1) {
                        await sendImageFromUri(uris[0]);
                      } else {
                        await sendMultipleImages(uris);
                      }
                    }
                  },
                },
                { text: 'Cancel', style: 'cancel' },
              ]
            );
          },
        },
        {
          text: 'Video (up to 30 sec)',
          onPress: handlePickVideo,
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  // ── Share run in one tap ───────────────────────────────────

  const fetchShareRuns = useCallback(async () => {
    if (!user) return;
    setShareRunLoading(true);
    try {
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from('run_participants')
        .select(
          `
          run:runs(
            id,
            start_time,
            format,
            max_players,
            status,
            facility:facilities(name, sport_type)
          )
        `
        )
        .eq('user_id', user.id);

      if (error) throw error;

      const runs = (data || [])
        .map((item: any) => item.run)
        .filter(
          (r: any) =>
            r &&
            r.start_time >= now &&
            r.status !== 'cancelled'
        )
        .sort((a: any, b: any) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
        .slice(0, 20);

      setShareRunRuns(runs);
    } catch (e) {
      console.error('Error fetching runs for share:', e);
    } finally {
      setShareRunLoading(false);
    }
  }, [user]);

  const openShareRunModal = useCallback(() => {
    mediumHaptic();
    setAttachOpen(false);
    setShowShareRunModal(true);
    fetchShareRuns();
  }, [fetchShareRuns]);

  const sendRunLink = useCallback(
    async (runId: string) => {
      if (!user || !conversationId) return;
      if (isBlocked) {
        Alert.alert('Cannot send', 'Messaging is blocked for this conversation.');
        return;
      }
      let content = getRunShareWebUrl(runId);
      try {
        const ref = await getUserReferralCode(user.id);
        if (ref?.code) content = getRunShareWebUrl(runId, ref.code);
      } catch {
        /* use link without ref */
      }
      setShowShareRunModal(false);
      mediumHaptic();
      try {
        const msg = await sendMessage(conversationId, user.id, content);
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        successHaptic();
      } catch (e: any) {
        Alert.alert('Error', e?.message || 'Failed to share run');
      }
    },
    [user, conversationId, isBlocked]
  );

  // ── Long-press actions ─────────────────────────────────────

  const handleLongPress = (message: LocalMessage) => {
    mediumHaptic();
    const isMe = message.sender_id === user?.id;
    const isImage = IMAGE_PATTERN.test(message.content);
    const isVideo = VIDEO_PATTERN.test(message.content);
    const isVoice = VOICE_PATTERN.test(message.content);
    const isFailed = message._localStatus === 'failed';

    const actions: any[] = [];

    if (isFailed) {
      actions.push({
        text: 'Retry',
        onPress: () => handleRetryMessage(message),
      });
      actions.push({
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setMessages((prev) => prev.filter((m) => m.id !== message.id));
          successHaptic();
        },
      });
    } else {
      actions.push({
        text: 'React',
        onPress: () => {
          const reactionActions: any[] = QUICK_REACTIONS.map((emoji) => ({
            text: emoji,
            onPress: async () => {
              if (!user) return;
              // optimistic toggle (realtime UPDATE will reconcile too)
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== message.id) return m;
                  const reactions = { ...(m.reactions || {}) } as Record<string, string[]>;
                  const current = reactions[emoji] ? [...reactions[emoji]] : [];
                  const idx = current.indexOf(user.id);
                  if (idx >= 0) current.splice(idx, 1);
                  else current.push(user.id);
                  if (current.length === 0) delete reactions[emoji];
                  else reactions[emoji] = current;
                  return { ...m, reactions };
                })
              );
              try {
                await toggleReaction(message.id, emoji);
                successHaptic();
              } catch (e: any) {
                // revert on error
                setMessages((prev) =>
                  prev.map((m) => {
                    if (m.id !== message.id) return m;
                    const reactions = { ...(m.reactions || {}) } as Record<string, string[]>;
                    const current = reactions[emoji] ? [...reactions[emoji]] : [];
                    const idx = current.indexOf(user.id);
                    if (idx >= 0) current.splice(idx, 1);
                    else current.push(user.id);
                    if (current.length === 0) delete reactions[emoji];
                    else reactions[emoji] = current;
                    return { ...m, reactions };
                  })
                );
                Alert.alert('Error', e?.message || 'Failed to react');
              }
            },
          }));
          reactionActions.push({ text: 'Cancel', style: 'cancel' });
          Alert.alert('React', undefined, reactionActions);
        },
      });
      if (!isImage && !isVoice && !isVideo) {
        actions.push({
          text: 'Copy',
          onPress: async () => {
            await Clipboard.setStringAsync(message.content);
            successHaptic();
          },
        });
      }
      actions.push({
        text: 'Reply',
        onPress: () => {
          setReplyTo(message);
          setEditingMessage(null);
          successHaptic();
        },
      });
      if (!isMe) {
        actions.push({
          text: 'Report',
          style: 'destructive',
          onPress: () => {
            setReportMessage(message);
          },
        });
      }
      if (isMe && !message._localStatus) {
        if (!isImage && !isVoice) {
          actions.push({
            text: 'Edit',
            onPress: () => {
              setEditingMessage(message);
              setInputText(message.content);
              setReplyTo(null);
              successHaptic();
            },
          });
        }
        actions.push({
          text: 'Unsend',
          style: 'destructive',
          onPress: async () => {
            try {
              await unsendMessage(message.id, user!.id);
              setMessages((prev) => prev.filter((m) => m.id !== message.id));
              successHaptic();
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Failed to unsend message');
            }
          },
        });
      }
    }

    actions.push({ text: 'Cancel', style: 'cancel' });

    Alert.alert(undefined, undefined, actions);
  };

  // ── Delivery state (Sent → Delivered → Seen) ────────────────
  // Only consider successfully sent messages (exclude sending/failed)
  const lastSentMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.sender_id === user?.id && !m._localStatus) return m;
    }
    return null;
  }, [messages, user]);

  const lastSentDeliveryStatus = lastSentMessage ? getDeliveryStatus(lastSentMessage) : null;

  // ── Render message ─────────────────────────────────────────

  const renderMessage = useCallback(
    ({ item, index }: { item: LocalMessage; index: number }) => {
      const isMe = item.sender_id === user?.id;
      const prevMsg = index > 0 ? messages[index - 1] : null;
      const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;
      const grouped = isConsecutive(prevMsg, item);
      const isLastInGroup = !nextMsg || !isConsecutive(item, nextMsg) || nextMsg.sender_id !== item.sender_id;
      const showDate = !prevMsg || !isSameDay(prevMsg.created_at, item.created_at);
      const isImage = IMAGE_PATTERN.test(item.content);
      const imageMatch = isImage ? item.content.match(IMAGE_PATTERN) : null;
      const imageUrl = imageMatch ? imageMatch[1] : null;
      const isVideo = VIDEO_PATTERN.test(item.content);
      const videoMatch = isVideo ? item.content.match(VIDEO_PATTERN) : null;
      const videoUrl = videoMatch ? videoMatch[1] : null;
      const isVoice = VOICE_PATTERN.test(item.content);
      const voiceMatch = isVoice ? item.content.match(VOICE_PATTERN) : null;
      const voiceUrl = voiceMatch ? voiceMatch[1] : null;

      // Check for run links (legacy path, https run-details, or share-preview URL)
      const runId =
        !isImage && !isVoice && !isVideo ? extractRunIdFromShareContent(item.content) : null;
      const genericUrl = !isImage && !isVoice && !isVideo && !runId ? extractFirstUrl(item.content) : null;

      // Reply quote detection
      const isReply = !isImage && !isVoice && !isVideo && item.content.startsWith('> ');
      let replyQuote = '';
      let mainContent = item.content;
      if (isReply) {
        const parts = item.content.split('\n\n');
        replyQuote = parts[0].replace(/^> /, '');
        mainContent = parts.slice(1).join('\n\n');
      }

      const showDeliveryStatus = isMe && item.id === lastSentMessage?.id && lastSentDeliveryStatus;
      const isSending = isMe && item._localStatus === 'sending';
      const isFailed = isMe && item._localStatus === 'failed';
      const reactionEntries = Object.entries(item.reactions || {}).filter(([, ids]) => (ids || []).length > 0);

      return (
        <View>
          {showDate && (
            <View style={styles.dateSeparator}>
              <View style={styles.dateSeparatorLine} />
              <Text style={styles.dateSeparatorText}>{formatDateSeparator(item.created_at)}</Text>
              <View style={styles.dateSeparatorLine} />
            </View>
          )}

          <TouchableOpacity
            activeOpacity={0.7}
            onLongPress={() => handleLongPress(item)}
            delayLongPress={300}
            style={[
              styles.messageRow,
              isMe && styles.messageRowMe,
              grouped && styles.messageRowGrouped,
            ]}
          >
            <View
              style={[
                styles.messageBubble,
                isMe ? styles.messageBubbleMe : styles.messageBubbleOther,
                isLastInGroup && isMe && styles.messageBubbleMeTail,
                isLastInGroup && !isMe && styles.messageBubbleOtherTail,
                (isImage || isVoice) && styles.messageBubbleImage,
              ]}
            >
              {/* Reply quote */}
              {isReply && replyQuote ? (
                <View style={styles.replyQuoteBubble}>
                  <View style={styles.replyQuoteBar} />
                  <Text style={styles.replyQuoteText} numberOfLines={2}>{replyQuote}</Text>
                </View>
              ) : null}

              {/* Image message */}
              {isImage && imageUrl ? (
                <TouchableOpacity activeOpacity={0.9}>
                  <Image source={{ uri: imageUrl }} style={styles.chatImage} contentFit="cover" transition={200} />
                </TouchableOpacity>
              ) : isVideo && videoUrl ? (
                <TouchableOpacity
                  style={styles.videoMessageCard}
                  onPress={() => Linking.openURL(videoUrl)}
                  activeOpacity={0.9}
                >
                  <View style={styles.videoPlayOverlay}>
                    <Ionicons name="play-circle" size={48} color="rgba(255,255,255,0.95)" />
                  </View>
                  <Text style={styles.videoMessageLabel}>Video message</Text>
                  <Text style={styles.videoMessageTap}>Tap to play</Text>
                </TouchableOpacity>
              ) : isVoice && voiceUrl ? (
                <VoiceMessagePlayer uri={voiceUrl} isMe={isMe} />
              ) : runId ? (
                <>
                  <RunPreviewCard
                    runId={runId}
                    onPress={() => router.push(`/run-details?runId=${runId}`)}
                  />
                </>
              ) : (
                <>
                  <Text style={[styles.messageText, isMe && styles.messageTextMe]}>
                    {isReply ? mainContent : item.content}
                  </Text>
                  {genericUrl && (
                    <LinkPreviewCard
                      url={genericUrl}
                      onPress={() => Linking.openURL(genericUrl)}
                    />
                  )}
                </>
              )}

              {isLastInGroup && (
                <View style={styles.messageTimeRow}>
                  {item.edited_at ? (
                    <Text style={[styles.messageTime, isMe && styles.messageTimeMe, styles.editedLabel]}>Edited</Text>
                  ) : null}
                  <Text style={[styles.messageTime, isMe && styles.messageTimeMe]}>
                    {formatMessageTime(item.created_at)}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>

          {/* Reactions */}
          {reactionEntries.length > 0 ? (
            <View style={[styles.reactionsRow, isMe && styles.reactionsRowMe]}>
              {reactionEntries.map(([emoji, ids]) => {
                const count = (ids || []).length;
                const mine = !!user?.id && (ids || []).includes(user.id);
                return (
                  <TouchableOpacity
                    key={`${item.id}-rx-${emoji}`}
                    style={[styles.reactionPill, mine && styles.reactionPillMine]}
                    activeOpacity={0.8}
                    onPress={async () => {
                      if (!user) return;
                      // optimistic toggle (realtime UPDATE will reconcile too)
                      setMessages((prev) =>
                        prev.map((m) => {
                          if (m.id !== item.id) return m;
                          const reactions = { ...(m.reactions || {}) } as Record<string, string[]>;
                          const current = reactions[emoji] ? [...reactions[emoji]] : [];
                          const idx = current.indexOf(user.id);
                          if (idx >= 0) current.splice(idx, 1);
                          else current.push(user.id);
                          if (current.length === 0) delete reactions[emoji];
                          else reactions[emoji] = current;
                          return { ...m, reactions };
                        })
                      );
                      try {
                        await toggleReaction(item.id, emoji);
                        successHaptic();
                      } catch (e: any) {
                        // revert on error
                        setMessages((prev) =>
                          prev.map((m) => {
                            if (m.id !== item.id) return m;
                            const reactions = { ...(m.reactions || {}) } as Record<string, string[]>;
                            const current = reactions[emoji] ? [...reactions[emoji]] : [];
                            const idx = current.indexOf(user.id);
                            if (idx >= 0) current.splice(idx, 1);
                            else current.push(user.id);
                            if (current.length === 0) delete reactions[emoji];
                            else reactions[emoji] = current;
                            return { ...m, reactions };
                          })
                        );
                        Alert.alert('Error', e?.message || 'Failed to react');
                      }
                    }}
                  >
                    <Text style={styles.reactionEmoji}>{emoji}</Text>
                    <Text style={styles.reactionCount}>{count}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {/* Local status: Sending | Failed | Delivery status */}
          {isSending && (
            <View style={styles.seenRow}>
              <ActivityIndicator size="small" color="rgba(255,255,255,0.5)" />
              <Text style={[styles.seenText, { color: 'rgba(255,255,255,0.5)' }]}>Sending...</Text>
            </View>
          )}
          {isFailed && (
            <TouchableOpacity
              style={styles.retryRow}
              onPress={() => handleRetryMessage(item)}
              activeOpacity={0.7}
            >
              <Ionicons name="alert-circle" size={14} color="#FF3B30" />
              <Text style={styles.retryText}>Failed to send. Tap to retry</Text>
            </TouchableOpacity>
          )}
          {showDeliveryStatus && !isSending && !isFailed && (
            <View style={styles.seenRow}>
              {lastSentDeliveryStatus === 'seen' ? (
                <>
                  <Ionicons name="checkmark-done" size={14} color="#34C759" />
                  <Text style={styles.seenText}>Seen</Text>
                </>
              ) : lastSentDeliveryStatus === 'delivered' ? (
                <>
                  <Ionicons name="checkmark-done" size={14} color="rgba(255,255,255,0.5)" />
                  <Text style={[styles.seenText, { color: 'rgba(255,255,255,0.6)' }]}>Delivered</Text>
                </>
              ) : (
                <>
                  <Ionicons name="checkmark" size={14} color="rgba(255,255,255,0.4)" />
                  <Text style={[styles.seenText, { color: 'rgba(255,255,255,0.5)' }]}>Sent</Text>
                </>
              )}
            </View>
          )}
        </View>
      );
    },
    [messages, user, lastSentMessage, lastSentDeliveryStatus, handleRetryMessage]
  );

  // ── Main render ────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ChatPitchBackground />
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ChatPitchBackground />
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerCenter}
          onPress={() => friendId ? router.push(`/player/${friendId}`) : null}
          activeOpacity={friendId ? 0.7 : 1}
        >
          {friendAvatar ? (
            <Image source={{ uri: friendAvatar }} style={styles.headerAvatar} contentFit="cover" />
          ) : (
            <View style={styles.headerAvatarPlaceholder}>
              <Text style={styles.headerAvatarInitial}>
                {(friendName || '?')[0].toUpperCase()}
              </Text>
            </View>
          )}
          <View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {friendName || 'Chat'}
            </Text>
            {otherTyping && (
              <Text style={styles.headerTyping}>typing...</Text>
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerActionBtn}
          onPress={() => friendId ? router.push(`/player/${friendId}`) : null}
        >
          <Ionicons name="person-circle-outline" size={22} color="rgba(255,255,255,0.5)" />
        </TouchableOpacity>
      </View>

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        style={styles.messagesScroll}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messagesList}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onContentSizeChange={() => {
          if (skipScrollToEndRef.current) {
            skipScrollToEndRef.current = false;
            return;
          }
          hasScrolledToBottomRef.current = true;
          flatListRef.current?.scrollToEnd({ animated: false });
        }}
        maintainVisibleContentPosition={{
          minIndexForVisible: 0,
        }}
        ListHeaderComponent={
          loadingMore ? (
            <View style={styles.loadMoreRow}>
              <ActivityIndicator size="small" color="#34C759" />
              <Text style={styles.loadMoreText}>Loading older messages...</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyMessages}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="chatbubbles-outline" size={40} color="rgba(52,199,89,0.3)" />
            </View>
            <Text style={styles.emptyMessagesTitle}>No messages yet</Text>
            <Text style={styles.emptyMessagesText}>
              Say hello! Start the conversation.
            </Text>
          </View>
        }
      />

      {/* Typing Indicator */}
      {otherTyping && (
        <View style={styles.typingIndicatorRow}>
          <View style={styles.typingBubble}>
            <View style={styles.typingDot} />
            <View style={[styles.typingDot, styles.typingDotMiddle]} />
            <View style={[styles.typingDot, styles.typingDotLast]} />
          </View>
        </View>
      )}

      {/* Reply-to banner */}
      {replyTo && !editingMessage && (
        <View style={styles.replyBanner}>
          <View style={styles.replyBannerLeft}>
            <View style={styles.replyBannerBar} />
            <View style={styles.replyBannerContent}>
              <Text style={styles.replyBannerLabel}>
                Replying to {replyTo.sender_id === user?.id ? 'yourself' : (friendName || 'them')}
              </Text>
              <Text style={styles.replyBannerText} numberOfLines={1}>
                {IMAGE_PATTERN.test(replyTo.content) ? 'Photo' : VIDEO_PATTERN.test(replyTo.content) ? 'Video' : VOICE_PATTERN.test(replyTo.content) ? 'Voice message' : isRunShareContent(replyTo.content) ? 'Run' : replyTo.content}
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => setReplyTo(null)} style={styles.replyBannerClose}>
            <Ionicons name="close" size={18} color={Colors.textIconMuted} />
          </TouchableOpacity>
        </View>
      )}

      {/* Editing banner */}
      {editingMessage && (
        <View style={styles.replyBanner}>
          <View style={styles.replyBannerLeft}>
            <View style={[styles.replyBannerBar, { backgroundColor: '#34C759' }]} />
            <View style={styles.replyBannerContent}>
              <Text style={styles.replyBannerLabel}>Editing message</Text>
              <Text style={styles.replyBannerText} numberOfLines={1}>
                {editingMessage.content}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => {
              setEditingMessage(null);
              setInputText('');
            }}
            style={styles.replyBannerClose}
          >
            <Ionicons name="close" size={18} color={Colors.textIconMuted} />
          </TouchableOpacity>
        </View>
      )}

      {reportMessage ? (
        <ReportContentModal
          visible={Boolean(reportMessage)}
          onClose={() => setReportMessage(null)}
          title="Report message"
          subtitle="Report harassment, scams, or other policy violations in this chat."
          targetType="direct_message"
          targetId={reportMessage.id}
          subjectUserId={reportMessage.sender_id}
          onSubmitted={() => {
            Alert.alert('Thanks', 'Your report was submitted for moderation.');
          }}
        />
      ) : null}

      {/* Share Run Modal */}
      <Modal
        visible={showShareRunModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowShareRunModal(false)}
      >
        <TouchableOpacity
          style={styles.shareRunModalOverlay}
          activeOpacity={1}
          onPress={() => setShowShareRunModal(false)}
        >
          <View style={styles.shareRunModalContent} onStartShouldSetResponder={() => true}>
            <View style={styles.shareRunModalHandle} />
            <Text style={styles.shareRunModalTitle}>Share run</Text>
            <Text style={styles.shareRunModalSubtitle}>Tap a run to send it in chat</Text>
            {shareRunLoading ? (
              <View style={styles.shareRunModalLoading}>
                <ActivityIndicator size="large" color="#34C759" />
              </View>
            ) : shareRunRuns.length === 0 ? (
              <View style={styles.shareRunModalEmpty}>
                <Ionicons name="basketball-outline" size={40} color="rgba(52,199,89,0.4)" />
                <Text style={styles.shareRunModalEmptyText}>No upcoming runs</Text>
                <Text style={styles.shareRunModalEmptyHint}>Join a run to share it with friends</Text>
                <TouchableOpacity
                  style={styles.shareRunBrowseBtn}
                  onPress={() => {
                    setShowShareRunModal(false);
                    router.push('/(tabs)');
                  }}
                >
                  <Text style={styles.shareRunBrowseBtnText}>Browse runs</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                data={shareRunRuns}
                keyExtractor={(item) => item.id}
                style={styles.shareRunList}
                renderItem={({ item }) => {
                  const facilityName = item.facility?.name || 'Unknown';
                  const dateStr = new Date(item.start_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                  const timeStr = new Date(item.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
                  return (
                    <TouchableOpacity
                      style={styles.shareRunItem}
                      onPress={() => sendRunLink(item.id)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.shareRunItemIcon}>
                        <Ionicons name="basketball" size={20} color="#34C759" />
                      </View>
                      <View style={styles.shareRunItemInfo}>
                        <Text style={styles.shareRunItemName} numberOfLines={1}>{facilityName}</Text>
                        <Text style={styles.shareRunItemMeta}>
                          {item.format} · {dateStr} at {timeStr}
                        </Text>
                      </View>
                      <Ionicons name="send" size={18} color="#34C759" />
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Input */}
      {isBlocked ? (
        <View style={styles.blockedBanner}>
          <Ionicons name="ban-outline" size={18} color="#FF9500" />
          <Text style={styles.blockedBannerText}>
            You cannot send messages in this conversation.
          </Text>
        </View>
      ) : null}

      {!isBlocked && attachOpen ? (
        <View style={styles.attachTray}>
          <TouchableOpacity
            style={styles.attachChip}
            onPress={handlePickImage}
            disabled={imageUploading || videoUploading}
            accessibilityLabel="Add photo or video"
          >
            {(imageUploading || videoUploading) ? (
              <ActivityIndicator size="small" color="#34C759" />
            ) : (
              <Ionicons name="image-outline" size={20} color="#34C759" />
            )}
            <Text style={styles.attachChipLabel}>Photo</Text>
          </TouchableOpacity>

          <View style={styles.attachChip} collapsable={false}>
            <TouchableOpacity
              style={[
                styles.attachMicHit,
                audioRecorder?.isRecording && styles.attachMicHitRecording,
              ]}
              onLongPress={handleStartRecording}
              onPressOut={() => {
                if (audioRecorder?.isRecording) handleStopRecording();
              }}
              disabled={voiceUploading}
              delayLongPress={300}
              accessibilityLabel="Hold to record voice message"
            >
              {voiceUploading ? (
                <ActivityIndicator size="small" color="#34C759" />
              ) : (
                <Ionicons
                  name="mic"
                  size={20}
                  color={audioRecorder?.isRecording ? '#FF3B30' : '#34C759'}
                />
              )}
            </TouchableOpacity>
            <Text style={styles.attachChipLabel}>
              {audioRecorder?.isRecording ? 'Release' : 'Hold'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.attachChip}
            onPress={openShareRunModal}
            accessibilityLabel="Share run"
          >
            <Ionicons name="basketball-outline" size={20} color="#34C759" />
            <Text style={styles.attachChipLabel}>Run</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={[styles.inputContainer, isBlocked && styles.inputContainerDisabled]}>
        <TouchableOpacity
          style={[styles.inputActionBtn, attachOpen && styles.inputActionBtnActive]}
          onPress={() => {
            if (isBlocked) return;
            mediumHaptic();
            setAttachOpen((open) => !open);
          }}
          disabled={isBlocked}
          accessibilityRole="button"
          accessibilityLabel={attachOpen ? 'Close attachments' : 'Add photo, voice, or run'}
        >
          <Ionicons
            name={attachOpen ? 'close' : 'add'}
            size={24}
            color={attachOpen ? '#fff' : '#34C759'}
          />
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder={editingMessage ? 'Edit message...' : 'Message'}
          placeholderTextColor="rgba(255,255,255,0.35)"
          value={inputText}
          onChangeText={handleInputChange}
          multiline
          maxLength={1000}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          blurOnSubmit={false}
          editable={!isBlocked}
          onFocus={() => {
            if (attachOpen && !audioRecorder?.isRecording) setAttachOpen(false);
          }}
        />

        <TouchableOpacity
          style={[styles.sendButton, (!inputText.trim() || sending || isBlocked) && styles.sendButtonDisabled]}
          onPress={handleSend}
          disabled={!inputText.trim() || sending || isBlocked}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="send" size={18} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// Styles
// ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: CHAT_PITCH_BASE,
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: CHAT_PITCH_BASE,
  },
  messagesScroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingTop: 56,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceCardBorder,
    backgroundColor: Colors.surfaceCard,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.25)',
  },
  headerAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.25)',
  },
  headerAvatarInitial: {
    fontSize: 14,
    fontWeight: '800',
    color: '#34C759',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textLight,
  },
  headerTyping: {
    fontSize: 11,
    fontWeight: '600',
    color: '#34C759',
    marginTop: 1,
  },
  headerActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Messages list
  messagesList: {
    padding: 12,
    paddingBottom: 8,
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  // Date separator
  dateSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  dateSeparatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  dateSeparatorText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textIconMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // Message rows
  messageRow: {
    flexDirection: 'row',
    marginBottom: 4,
    justifyContent: 'flex-start',
    paddingHorizontal: 4,
  },
  messageRowMe: {
    justifyContent: 'flex-end',
  },
  messageRowGrouped: {
    marginBottom: 2,
  },
  // Bubbles
  messageBubble: {
    maxWidth: '78%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 22,
  },
  messageBubbleMe: {
    backgroundColor: '#34C759',
    borderRadius: 22,
  },
  messageBubbleOther: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 22,
  },
  messageBubbleMeTail: {
    borderBottomRightRadius: 4,
  },
  messageBubbleOtherTail: {
    borderBottomLeftRadius: 4,
  },
  messageBubbleImage: {
    padding: 4,
    backgroundColor: 'transparent',
  },
  // Message content
  messageText: {
    color: Colors.textPrimary,
    ...T.body,
  },
  messageTextMe: {
    color: '#fff',
  },
  messageTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  messageTime: {
    color: 'rgba(255,255,255,0.3)',
    fontSize: 10,
  },
  messageTimeMe: {
    color: 'rgba(255,255,255,0.5)',
  },
  editedLabel: {
    fontStyle: 'italic',
    color: 'rgba(255,255,255,0.4)',
  },
  // Reactions
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
    marginBottom: 2,
    marginLeft: 10,
    alignSelf: 'flex-start',
  },
  reactionsRowMe: {
    alignSelf: 'flex-end',
    marginRight: 10,
    marginLeft: 0,
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  reactionPillMine: {
    backgroundColor: 'rgba(52,199,89,0.16)',
    borderColor: 'rgba(52,199,89,0.25)',
  },
  reactionEmoji: {
    fontSize: 13,
  },
  reactionCount: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.75)',
  },
  // Chat images
  chatImage: {
    width: SCREEN_WIDTH * 0.55,
    height: SCREEN_WIDTH * 0.55,
    borderRadius: 16,
  },
  videoMessageCard: {
    width: SCREEN_WIDTH * 0.55,
    minHeight: 100,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  videoPlayOverlay: {
    marginBottom: 8,
  },
  videoMessageLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  videoMessageTap: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    marginTop: 4,
  },
  voiceMessageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  voiceMessageRowMe: {},
  voicePlayButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voicePlayButtonMe: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  voiceDuration: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
  },
  voiceDurationMe: {
    color: 'rgba(255,255,255,0.9)',
  },
  // Reply quote inside bubble
  replyQuoteBubble: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 6,
    gap: 6,
  },
  replyQuoteBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: '#34C759',
  },
  replyQuoteText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
    fontStyle: 'italic',
  },
  // Run preview card
  runPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 14,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
    marginVertical: 2,
  },
  runPreviewLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  runPreviewLoadingText: {
    fontSize: 13,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
  runPreviewIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  runPreviewInfo: {
    flex: 1,
  },
  runPreviewFacility: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textLight,
  },
  runPreviewMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textIconMuted,
    marginTop: 2,
  },
  // Link preview card
  linkPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52,199,89,0.08)',
    borderRadius: 12,
    padding: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.15)',
    marginTop: 8,
    overflow: 'hidden',
  },
  linkPreviewLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkPreviewLoadingText: {
    fontSize: 13,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
  linkPreviewImage: {
    width: 56,
    height: 56,
    borderRadius: 8,
  },
  linkPreviewContent: {
    flex: 1,
    minWidth: 0,
  },
  linkPreviewTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textLight,
  },
  linkPreviewDesc: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 2,
  },
  linkPreviewUrl: {
    fontSize: 11,
    color: Colors.textIconMuted,
    marginTop: 2,
  },
  // Seen receipt
  seenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    paddingRight: 8,
    marginBottom: 4,
    marginTop: 1,
  },
  seenText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#34C759',
  },
  loadMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  loadMoreText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  retryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingRight: 8,
    marginBottom: 4,
    marginTop: 1,
  },
  retryText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FF3B30',
  },
  // Typing indicator
  typingIndicatorRow: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderBottomLeftRadius: 6,
  },
  typingDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  typingDotMiddle: {
    opacity: 0.6,
  },
  typingDotLast: {
    opacity: 0.35,
  },
  // Empty state
  emptyMessages: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    gap: 10,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(52,199,89,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyMessagesTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textGreenMid,
  },
  emptyMessagesText: {
    color: Colors.textIconMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  // Reply banner
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(52,199,89,0.06)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(52,199,89,0.1)',
  },
  replyBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  replyBannerBar: {
    width: 3,
    height: 32,
    borderRadius: 2,
    backgroundColor: '#34C759',
  },
  replyBannerContent: {
    flex: 1,
  },
  replyBannerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#34C759',
    marginBottom: 2,
  },
  replyBannerText: {
    fontSize: 13,
    color: Colors.textIconMuted,
    fontWeight: '600',
  },
  replyBannerClose: {
    padding: 6,
  },
  blockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255,149,0,0.12)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,149,0,0.25)',
  },
  blockedBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,224,180,0.95)',
  },
  // Input area
  inputContainer: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'flex-end',
    padding: 12,
    paddingBottom: 34,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceCardBorder,
    gap: 10,
    backgroundColor: Colors.surfaceCard,
  },
  inputContainerDisabled: {
    opacity: 0.45,
  },
  inputActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  inputActionBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  attachTray: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 8,
    backgroundColor: Colors.surfaceCard,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceCardBorder,
  },
  attachChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  attachChipLabel: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 11,
    fontWeight: '600',
  },
  attachMicHit: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  attachMicHitRecording: {
    backgroundColor: 'rgba(255,59,48,0.2)',
  },
  input: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 10,
    paddingBottom: Platform.OS === 'ios' ? 12 : 10,
    ...T.body,
    color: Colors.textLight,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sendButtonDisabled: {
    opacity: 0.35,
  },
  // Share run modal
  shareRunModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  shareRunModalContent: {
    backgroundColor: Colors.surfaceCard,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingBottom: 40,
    maxHeight: '70%',
    borderTopWidth: 1,
    borderColor: Colors.surfaceCardBorder,
  },
  shareRunModalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  shareRunModalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  shareRunModalSubtitle: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 14,
    marginBottom: 16,
  },
  shareRunModalLoading: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  shareRunModalEmpty: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  shareRunModalEmptyText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
  shareRunModalEmptyHint: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
    marginTop: 4,
    marginBottom: 16,
  },
  shareRunBrowseBtn: {
    backgroundColor: '#34C759',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
  },
  shareRunBrowseBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  shareRunList: {
    maxHeight: 280,
  },
  shareRunItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  shareRunItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  shareRunItemInfo: {
    flex: 1,
  },
  shareRunItemName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  shareRunItemMeta: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    marginTop: 2,
  },
});
