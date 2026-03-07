import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import { LocationProvider, useLocation } from '../src/contexts/LocationContext';
import { Run } from '../src/types';
import { supabase } from '../src/services/supabase';
import { calculateDistance } from '../src/utils/distance';
import {
  getRunStatus,
  getRunStatusInfo,
  getSpotsLeftMessage,
  formatCountdown,
  getTimeUntilStart,
} from '../src/utils/runStatus';
import { useCountdown } from '../src/hooks/useCountdown';
import { cancelAllRunNotifications } from '../src/contexts/NotificationContext';
import { getUserReminderMinutes } from '../src/services/runReminders';
import { scheduleRunReminderNotifications } from '../src/services/notifications';
import { 
  isUserOnWaitlist, 
  joinWaitlist, 
  leaveWaitlist, 
  getRunWaitlist,
  subscribeToWaitlistChanges 
} from '../src/services/runWaitlist';
import { WaitlistParticipant } from '../src/types';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';
import { getFriendsGoingToRun, getFriends } from '../src/services/userConnections';
import { User } from '../src/types';
import { getRatingsByRaterForRun, submitPlayerRating } from '../src/services/playerRatings';
import { getRunShareContent } from '../src/utils/shareRun';
import { ShareSheet } from '../src/components/ShareSheet';
import { ShareContent } from '../src/services/socialShare';
import { getSkillLevelColor, getSkillLevelIcon, getSkillLevelLabel } from '../src/services/skillLevel';
import { ScrollToTopButton } from '../src/components/ScrollToTopButton';
import { WeatherBadge } from '../src/components/WeatherBadge';
import { RainCheckAlertCard } from '../src/components/RainCheckBadge';
import { checkRunWeather, WeatherAlert, WeatherAtTime } from '../src/services/weather';
import { ConflictWarningModal } from '../src/components/ConflictWarningModal';
import { checkForConflicts, RunConflict } from '../src/services/conflictDetection';
import { getTagsByNames, DEFAULT_TAG_SUGGESTIONS } from '../src/services/runTags';
import { RunTagSuggestion } from '../src/types';
import { openDirections } from '../src/utils/directions';
import {
  addRunComment,
  deleteRunComment,
  fetchRunComments,
  toggleCommentLike,
  type RunCommentWithMeta,
} from '../src/services/runComments';
import { addRunToCalendar, getSavedCalendarEventId, removeRunFromCalendar } from '../src/services/calendar';
import { getRunReminderMinutes, updateRunReminderOverride } from '../src/services/runReminders';
import { getRunPlaylists, removePlaylistFromRun, RunPlaylist } from '../src/services/musicIntegration';
import { MusicPlaylistCard } from '../src/components/MusicPlaylistCard';
import { AddPlaylistModal } from '../src/components/AddPlaylistModal';
import { PayToJoinModal } from '../src/components/PayToJoinModal';
import { CarpoolSection } from '../src/components/CarpoolSection';
import { FillProbabilityBadge } from '../src/components/FillProbabilityBadge';

function RunDetailsScreenContent() {
  const { runId, showPayment } = useLocalSearchParams<{ runId: string; showPayment?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { location, refreshLocation } = useLocation();
  const [run, setRun] = useState<Run | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);
  const [joining, setJoining] = useState(false);
  const [isJoined, setIsJoined] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [waitlistStatus, setWaitlistStatus] = useState<WaitlistParticipant | null>(null);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistList, setWaitlistList] = useState<WaitlistParticipant[]>([]);
  const [friendsGoing, setFriendsGoing] = useState<User[]>([]);
  const [allFriends, setAllFriends] = useState<User[]>([]);
  const [ratingValues, setRatingValues] = useState<Record<string, {
    overall: number;
    sportsmanship: number;
    skill: number;
    punctuality: number;
    comment: string;
  }>>({});
  const [submittingRatings, setSubmittingRatings] = useState<Record<string, boolean>>({});

  const [comments, setComments] = useState<RunCommentWithMeta[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState<RunCommentWithMeta | null>(null);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const scrollRef = useRef<ScrollView | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [calendarEventId, setCalendarEventId] = useState<string | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [runReminderMinutes, setRunReminderMinutes] = useState<number[]>([]);
  const [savingRunReminders, setSavingRunReminders] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'people' | 'discussion'>('details');
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [shareContent, setShareContent] = useState<ShareContent | null>(null);
  const [weatherAlert, setWeatherAlert] = useState<WeatherAlert | null>(null);
  const [weatherData, setWeatherData] = useState<WeatherAtTime | null>(null);
  const [weatherAlertDismissed, setWeatherAlertDismissed] = useState(false);
  const [conflictWarningVisible, setConflictWarningVisible] = useState(false);
  const [conflicts, setConflicts] = useState<RunConflict[]>([]);
  const [checkingConflicts, setCheckingConflicts] = useState(false);
  const [tagDetails, setTagDetails] = useState<RunTagSuggestion[]>([]);
  const [playlists, setPlaylists] = useState<RunPlaylist[]>([]);
  const [showAddPlaylistModal, setShowAddPlaylistModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Auto-open payment modal when arriving with showPayment=1 (from Join on paid run)
  useEffect(() => {
    if (!run || !user || isJoined || loading) return;
    const priceCents = run.price_cents ?? 500;
    const isCreator = run.created_by === user.id;
    if (showPayment === '1' && priceCents > 0 && !isCreator) {
      setShowPayModal(true);
    }
  }, [run?.id, user?.id, isJoined, loading, showPayment, run?.price_cents, run?.created_by]);

  // Hooks must be called before any early returns
  const timeUntil = useCountdown(run?.start_time || null);

  // Circular countdown for runs starting within an hour (must be before early returns)
  const countdownDisplay = useMemo(() => {
    if (!run || !timeUntil || timeUntil.totalSeconds <= 0) return null;
    const runStatus = getRunStatus(run);
    if (runStatus !== 'upcoming' && runStatus !== 'confirmed') return null;
    if (timeUntil.totalSeconds > 3600) return null; // Only show circle for < 1 hour
    const progress = 1 - (timeUntil.totalSeconds / 3600);
    const text = formatCountdown(timeUntil) || '';
    return { progress, text };
  }, [run, timeUntil]);

  useEffect(() => {
    if (!runId) return;
    fetchRunDetails();
    if (user) {
      fetchFriendsData();
      fetchExistingRatings();
    }
    fetchComments();
    fetchPlaylists();
    // Load existing calendar event id (if previously created on this device)
    getSavedCalendarEventId(runId).then(setCalendarEventId).catch(() => {});
    // Load effective reminder minutes (override if set, otherwise user default)
    if (user) {
      getRunReminderMinutes(user.id, runId).then(setRunReminderMinutes).catch(() => {});
    }

    const participantsSub = supabase
      .channel(`run_${runId}_participants`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'run_participants',
          filter: `run_id=eq.${runId}`,
        },
        (payload) => {
          fetchRunDetails();
          
          // Show notification if someone joins and you're already in the run
          if (payload.eventType === 'INSERT' && isJoined && user) {
            const newParticipant = payload.new as any;
            if (newParticipant.user_id !== user.id) {
              // Someone else joined - could trigger notification here
              // Note: Actual push notification would be sent from backend/edge function
            }
          }
        }
      )
      .subscribe();

    const runSub = supabase
      .channel(`run_${runId}_status`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'runs',
          filter: `id=eq.${runId}`,
        },
        (payload) => {
          fetchRunDetails();
          
          // Cancel notifications if run is cancelled
          if (payload.eventType === 'UPDATE') {
            const updatedRun = payload.new as any;
            if (updatedRun.status === 'cancelled' && isJoined) {
              cancelAllRunNotifications(runId);
            }
          }
        }
      )
      .subscribe();

    const commentsSub = supabase
      .channel(`run_${runId}_comments`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'run_comments', filter: `run_id=eq.${runId}` },
        () => fetchComments()
      )
      .subscribe();

    // Subscribe to waitlist changes
    const unsubscribeWaitlist = subscribeToWaitlistChanges(runId, (updatedWaitlist) => {
      setWaitlistList(updatedWaitlist);
      // Update user's waitlist status if they're on the list
      if (user) {
        const userWaitlistEntry = updatedWaitlist.find(w => w.user_id === user.id);
        setWaitlistStatus(userWaitlistEntry || null);
      }
    });

    // Initial fetch of waitlist
    getRunWaitlist(runId).then(setWaitlistList).catch(() => {});

    return () => {
      participantsSub.unsubscribe();
      runSub.unsubscribe();
      commentsSub.unsubscribe();
      unsubscribeWaitlist();
    };
  }, [runId, isJoined, user]);

  useEffect(() => {
    if (location && run?.facility) {
      const dist = calculateDistance(
        location.coords.latitude,
        location.coords.longitude,
        run.facility.latitude,
        run.facility.longitude
      );
      setDistance(dist);
    }
  }, [location, run]);

  // Cancel notifications if run is cancelled or user leaves
  useEffect(() => {
    if (!run) return;

    // Cancel notifications if run is cancelled
    if (run.status === 'cancelled') {
      cancelAllRunNotifications(run.id);
    }

    // Cancel notifications if user is no longer joined
    if (!isJoined && run.id) {
      cancelAllRunNotifications(run.id);
    }
  }, [run, isJoined]);

  const fetchFriendsData = async () => {
    if (!user || !runId) return;
    try {
      const [friendsGoingList, allFriendsList] = await Promise.all([
        getFriendsGoingToRun(user.id, runId),
        getFriends(user.id),
      ]);
      setFriendsGoing(friendsGoingList);
      setAllFriends(allFriendsList);
    } catch (error: any) {
      console.error('Error fetching friends data:', error);
    }
  };

  const fetchExistingRatings = async () => {
    if (!user || !runId) return;
    try {
      const ratings = await getRatingsByRaterForRun(user.id, runId);
      const mapped: Record<string, any> = {};
      ratings.forEach((rating) => {
        mapped[rating.rated_user_id] = {
          overall: rating.overall_rating || 0,
          sportsmanship: rating.sportsmanship_rating || 0,
          skill: rating.skill_rating || 0,
          punctuality: rating.punctuality_rating || 0,
          comment: rating.comment || '',
        };
      });
      setRatingValues(mapped);
    } catch (error: any) {
      console.error('Error fetching existing ratings:', error);
    }
  };

  const fetchComments = async () => {
    if (!runId) return;
    try {
      setCommentsLoading(true);
      const list = await fetchRunComments(runId, user?.id);
      setComments(list);
    } catch (error: any) {
      console.error('Error fetching comments:', error);
    } finally {
      setCommentsLoading(false);
    }
  };

  const fetchPlaylists = async () => {
    if (!runId) return;
    try {
      const list = await getRunPlaylists(runId);
      setPlaylists(list);
    } catch (error: any) {
      console.error('Error fetching playlists:', error);
    }
  };

  const handleRemovePlaylist = async (playlistId: string) => {
    if (!user) return;
    Alert.alert('Remove Playlist', 'Remove this playlist from the run?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const success = await removePlaylistFromRun(playlistId, user.id);
          if (success) {
            successHaptic();
            fetchPlaylists();
          } else {
            Alert.alert('Error', 'Failed to remove playlist');
          }
        },
      },
    ]);
  };

  const fetchRunDetails = async () => {
    try {
      const { data, error } = await supabase
        .from('runs')
        .select(
          `
          *,
          facility:facilities(*),
          participants:run_participants(*, user:users(*))
        `
        )
        .eq('id', runId)
        .single();

      if (error) throw error;

      const transformedRun: Run = {
        ...data,
        facility: data.facility,
        participants: data.participants || [],
      };

      setRun(transformedRun);

      if (user) {
        const participant = transformedRun.participants?.find(
          (p) => p.user_id === user.id
        );
        const joined = !!participant;
        setIsJoined(joined);
        setCheckedIn(participant?.checked_in || false);
        // Auto-open payment modal when arriving from Join on a paid run
        const priceCents = transformedRun.price_cents ?? 500;
        const isCreator = transformedRun.created_by === user.id;
        if (showPayment === '1' && !joined && priceCents > 0 && !isCreator) {
          setShowPayModal(true);
        }
        
        // Check waitlist status
        try {
          const waitlist = await isUserOnWaitlist(runId, user.id);
          setWaitlistStatus(waitlist);
        } catch (waitlistError) {
          console.error('Error checking waitlist status:', waitlistError);
          setWaitlistStatus(null);
        }
      }
    } catch (error: any) {
      console.error('Error fetching run details:', error);
      Alert.alert('Error', 'Failed to load run details');
    } finally {
      setLoading(false);
    }
  };

  // Check weather for rain alerts when run loads
  useEffect(() => {
    if (!run?.facility || run.status === 'completed' || run.status === 'cancelled') {
      setWeatherAlert(null);
      return;
    }
    
    // Only check for upcoming runs
    const runTime = new Date(run.start_time);
    const now = new Date();
    if (runTime < now) return;
    
    checkRunWeather({
      lat: run.facility.latitude,
      lon: run.facility.longitude,
      runTime: run.start_time,
    })
      .then(({ weather, alert }) => {
        setWeatherData(weather);
        setWeatherAlert(alert);
      })
      .catch((err) => {
        console.error('Error checking run weather:', err);
      });
  }, [run?.id, run?.facility?.latitude, run?.facility?.longitude, run?.start_time, run?.status]);

  // Fetch tag details when run loads
  useEffect(() => {
    if (!run?.tags || run.tags.length === 0) {
      setTagDetails([]);
      return;
    }
    
    getTagsByNames(run.tags)
      .then(tags => {
        if (tags.length > 0) {
          setTagDetails(tags);
        } else {
          // Fallback to defaults if DB doesn't have the tags
          const fallback = DEFAULT_TAG_SUGGESTIONS.filter(t => 
            run.tags?.includes(t.tag_name)
          );
          setTagDetails(fallback);
        }
      })
      .catch((err) => {
        console.error('Error fetching tag details:', err);
        // Fallback to defaults
        const fallback = DEFAULT_TAG_SUGGESTIONS.filter(t => 
          run.tags?.includes(t.tag_name)
        );
        setTagDetails(fallback);
      });
  }, [run?.tags]);

  const canRatePlayers = () => {
    if (!run || !user || !isJoined) return false;
    if (run.status === 'cancelled') return false;
    const start = new Date(run.start_time);
    return start < new Date();
  };

  const updateRatingValue = (
    userId: string,
    field: 'overall' | 'sportsmanship' | 'skill' | 'punctuality' | 'comment',
    value: number | string
  ) => {
    setRatingValues((prev) => ({
      ...prev,
      [userId]: {
        overall: prev[userId]?.overall || 0,
        sportsmanship: prev[userId]?.sportsmanship || 0,
        skill: prev[userId]?.skill || 0,
        punctuality: prev[userId]?.punctuality || 0,
        comment: prev[userId]?.comment || '',
        [field]: value,
      },
    }));
  };

  const handleSubmitRating = async (ratedUserId: string) => {
    if (!user || !run) return;
    const rating = ratingValues[ratedUserId];
    if (!rating || rating.overall < 1) {
      Alert.alert('Rating Required', 'Please give an overall rating before submitting.');
      return;
    }

    setSubmittingRatings((prev) => ({ ...prev, [ratedUserId]: true }));
    try {
      await submitPlayerRating(user.id, {
        ratedUserId,
        runId: run.id,
        overallRating: rating.overall,
        sportsmanshipRating: rating.sportsmanship || null,
        skillRating: rating.skill || null,
        punctualityRating: rating.punctuality || null,
        comment: rating.comment || null,
      });
      successHaptic();
      Alert.alert('Thank you!', 'Your rating has been submitted.');
    } catch (error: any) {
      console.error('Error submitting rating:', error);
      Alert.alert('Error', 'Failed to submit rating. Please try again.');
    } finally {
      setSubmittingRatings((prev) => ({ ...prev, [ratedUserId]: false }));
    }
  };

  const renderStarRow = (
    ratedUserId: string,
    label: string,
    field: 'overall' | 'sportsmanship' | 'skill' | 'punctuality'
  ) => {
    const currentValue = ratingValues[ratedUserId]?.[field] || 0;
    return (
      <View style={styles.ratingRow}>
        <Text style={styles.ratingLabel}>{label}</Text>
        <View style={styles.ratingStars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity
              key={star}
              onPress={() => updateRatingValue(ratedUserId, field, star)}
              style={styles.ratingStarButton}
            >
              <Ionicons
                name={star <= currentValue ? 'star' : 'star-outline'}
                size={18}
                color={star <= currentValue ? '#FFD700' : '#ccc'}
              />
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const handleShareRun = () => {
    if (!run) return;
    mediumHaptic();
    
    const content = getRunShareContent({
      run,
      facilityName: run.facility?.name || 'Unknown Facility',
      address: run.facility?.address || undefined,
      playerCount: run.participants?.length || 0,
      isHost: run.created_by === user?.id,
    });
    
    setShareContent(content);
    setShowShareSheet(true);
  };

  const handleSubmitComment = async () => {
    if (!user || !runId) return;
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
        userId: user.id,
        content: trimmed,
        parentId: replyTo?.id || null,
      });
      setNewComment('');
      setReplyTo(null);
      successHaptic();
      // Realtime will refresh, but do an eager refresh to feel snappy
      fetchComments();
    } catch (error: any) {
      console.error('Error submitting comment:', error);
      Alert.alert('Error', error.message || 'Failed to post comment');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleToggleLike = async (comment: RunCommentWithMeta) => {
    if (!user) return;
    // Optimistic update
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
        userId: user.id,
        currentlyLiked: comment.likedByMe,
      });
    } catch (error: any) {
      console.error('Error toggling like:', error);
      // revert
      fetchComments();
    }
  };

  const handleDeleteComment = async (commentId: string) => {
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
          } catch (error: any) {
            console.error('Error deleting comment:', error);
            Alert.alert('Error', 'Failed to delete comment');
          }
        },
      },
    ]);
  };

  const handleAddToCalendar = async () => {
    if (!run || !runId) return;
    if (!isJoined) {
      Alert.alert('Join required', 'Join this run to add it to your calendar.');
      return;
    }
    setCalendarLoading(true);
    try {
      const startDate = new Date(run.start_time);
      const title = `${run.facility?.name || 'PullUp'} - ${run.format}`;
      const location = run.facility?.address || undefined;
      const notes = `PullUp run\nRun ID: ${run.id}`;
      const eventId = await addRunToCalendar({
        runId,
        title,
        startDate,
        location,
        notes,
      });
      if (!eventId) {
        Alert.alert('Calendar', 'Calendar permission is required to add events.');
      } else {
        setCalendarEventId(eventId);
        successHaptic();
        Alert.alert('Added', 'This run was added to your calendar.');
      }
    } catch (error: any) {
      console.error('Error adding to calendar:', error);
      Alert.alert('Error', 'Failed to add to calendar.');
    } finally {
      setCalendarLoading(false);
    }
  };

  const handleRemoveFromCalendar = async () => {
    if (!runId) return;
    setCalendarLoading(true);
    try {
      const ok = await removeRunFromCalendar(runId);
      if (ok) {
        setCalendarEventId(null);
        successHaptic();
      }
    } catch (error: any) {
      console.error('Error removing from calendar:', error);
      Alert.alert('Error', 'Failed to remove from calendar.');
    } finally {
      setCalendarLoading(false);
    }
  };

  const toggleRunReminderMinute = (m: number) => {
    setRunReminderMinutes((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      const arr = Array.from(next);
      arr.sort((a, b) => b - a);
      return arr.length ? arr : [15];
    });
  };

  const handleSaveRunReminderOverride = async () => {
    if (!user || !run) return;
    setSavingRunReminders(true);
    try {
      await updateRunReminderOverride({
        userId: user.id,
        runId: run.id,
        minutesOverride: runReminderMinutes,
      });

      const startTime = new Date(run.start_time);
      const runTitle = `${run.facility?.name || 'PullUp'} - ${run.format}`;
      await cancelAllRunNotifications(run.id);
      await scheduleRunReminderNotifications(run.id, runTitle, startTime, runReminderMinutes);

      successHaptic();
      Alert.alert('Saved', 'This run’s reminders were updated.');
    } catch (error: any) {
      console.error('Error saving run reminder override:', error);
      Alert.alert('Error', 'Failed to save run reminder settings.');
    } finally {
      setSavingRunReminders(false);
    }
  };

  const handleClearRunReminderOverride = async () => {
    if (!user || !run) return;
    setSavingRunReminders(true);
    try {
      await updateRunReminderOverride({
        userId: user.id,
        runId: run.id,
        minutesOverride: null,
      });
      const mins = await getRunReminderMinutes(user.id, run.id);
      setRunReminderMinutes(mins);
      const startTime = new Date(run.start_time);
      const runTitle = `${run.facility?.name || 'PullUp'} - ${run.format}`;
      await cancelAllRunNotifications(run.id);
      await scheduleRunReminderNotifications(run.id, runTitle, startTime, mins);
      successHaptic();
      Alert.alert('Reset', 'This run now uses your default reminder settings.');
    } catch (error: any) {
      console.error('Error clearing run reminder override:', error);
      Alert.alert('Error', 'Failed to reset run reminder settings.');
    } finally {
      setSavingRunReminders(false);
    }
  };

  const handleJoin = async (skipConflictCheck: boolean = false) => {
    if (!user || !run) return;
    if (isJoined) return;

    const priceCents = run.price_cents != null ? Number(run.price_cents) : 500;
    const isCreator = run.created_by === user.id;
    const requiresPayment = priceCents > 0 && !isCreator;

    // Paid run: show payment modal (payment required before join)
    if (requiresPayment) {
      if (!skipConflictCheck) {
        setCheckingConflicts(true);
        try {
          const conflictResult = await checkForConflicts(user.id, run);
          if (conflictResult.hasConflict) {
            setConflicts(conflictResult.conflicts);
            setConflictWarningVisible(true);
            setCheckingConflicts(false);
            return;
          }
        } catch (err) {
          console.error('Error checking conflicts:', err);
        } finally {
          setCheckingConflicts(false);
        }
      }
      setShowPayModal(true);
      return;
    }

    // Free run or creator: direct join
    if (!skipConflictCheck) {
      setCheckingConflicts(true);
      try {
        const conflictResult = await checkForConflicts(user.id, run);
        if (conflictResult.hasConflict) {
          setConflicts(conflictResult.conflicts);
          setConflictWarningVisible(true);
          setCheckingConflicts(false);
          return;
        }
      } catch (err) {
        console.error('Error checking conflicts:', err);
      } finally {
        setCheckingConflicts(false);
      }
    }

    setJoining(true);
    mediumHaptic();
    try {
      const { error } = await supabase.from('run_participants').insert({
        run_id: run.id,
        user_id: user.id,
        checked_in: false,
      });
      if (error) {
        if (error.message?.includes('Payment required') || error.message?.includes('payment')) {
          setShowPayModal(true);
        } else {
          throw error;
        }
        return;
      }
      setIsJoined(true);

      if (waitlistStatus) {
        await leaveWaitlist(run.id, user.id);
        setWaitlistStatus(null);
      }

      if (run.facility) {
        const startTime = new Date(run.start_time);
        const runTitle = `${run.facility.name} - ${run.format}`;
        const minutes = await getUserReminderMinutes(user.id);
        await cancelAllRunNotifications(run.id);
        await scheduleRunReminderNotifications(run.id, runTitle, startTime, minutes);
      }

      successHaptic();
      Alert.alert("You're in", 'See you there!');
    } catch (e: any) {
      console.error(e);
      if (e?.message?.includes('Payment required') || e?.message?.includes('payment')) {
        setShowPayModal(true);
      } else {
        Alert.alert('Error', e.message || 'Failed to join run');
      }
    } finally {
      setJoining(false);
    }
  };

  const handlePaySuccess = async () => {
    setIsJoined(true);
    if (waitlistStatus && run) {
      await leaveWaitlist(run.id, user!.id);
      setWaitlistStatus(null);
    }
    if (run?.facility && user) {
      const startTime = new Date(run.start_time);
      const runTitle = `${run.facility.name} - ${run.format}`;
      const minutes = await getUserReminderMinutes(user.id);
      await cancelAllRunNotifications(run.id);
      await scheduleRunReminderNotifications(run.id, runTitle, startTime, minutes);
    }
    successHaptic();
    Alert.alert("You're in", 'See you there!');
    fetchRunDetails(); // Refresh run data
  };
  
  const handleJoinWithConflict = () => {
    setConflictWarningVisible(false);
    handleJoin(true); // Skip conflict check since user acknowledged
  };

  const handleJoinWaitlist = async () => {
    if (!user || !run) return;
    if (waitlistStatus) return;
    
    setWaitlistLoading(true);
    mediumHaptic();
    try {
      const waitlistEntry = await joinWaitlist(run.id, user.id);
      setWaitlistStatus(waitlistEntry);
      successHaptic();
      Alert.alert(
        'Added to Waitlist',
        `You're #${waitlistEntry.position} on the waitlist. You'll be notified if a spot opens up!`
      );
    } catch (e: any) {
      console.error('Error joining waitlist:', e);
      Alert.alert('Error', e.message || 'Failed to join waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!user || !run || !waitlistStatus) return;
    
    setWaitlistLoading(true);
    mediumHaptic();
    try {
      await leaveWaitlist(run.id, user.id);
      setWaitlistStatus(null);
      successHaptic();
    } catch (e: any) {
      console.error('Error leaving waitlist:', e);
      Alert.alert('Error', e.message || 'Failed to leave waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleLeave = async () => {
    if (!user || !run) return;
    if (!isJoined) return;

    setLeaving(true);
    mediumHaptic();
    try {
      const { error } = await supabase
        .from('run_participants')
        .delete()
        .eq('run_id', run.id)
        .eq('user_id', user.id);

      if (error) throw error;

      setIsJoined(false);
      setCheckedIn(false);
      successHaptic();
      fetchRunDetails();

      await cancelAllRunNotifications(run.id);
      Alert.alert('Left', "You've left this game.");
    } catch (e: any) {
      console.error('Error leaving run:', e);
      Alert.alert('Error', e.message || 'Failed to leave game');
    } finally {
      setLeaving(false);
    }
  };

  const handleCheckIn = async () => {
    if (!user || !run || !location) return;

    const dist = calculateDistance(
      location.coords.latitude,
      location.coords.longitude,
      run.facility!.latitude,
      run.facility!.longitude
    );

    // Check-in radius: 100 meters = ~0.062 miles
    const checkInRadiusMiles = 0.062;
    if (dist > checkInRadiusMiles) {
      const distanceText = dist < 0.1 
        ? `${Math.round(dist * 5280)} ft`
        : `${dist.toFixed(2)} mi`;
      Alert.alert(
        'Too Far',
        `You need to be within 0.06 mi (100m) of the facility. You are ${distanceText} away.`
      );
      return;
    }

    setCheckingIn(true);
    try {
      const { error } = await supabase
        .from('run_participants')
        .update({ checked_in: true })
        .eq('run_id', run.id)
        .eq('user_id', user.id);

      if (error) throw error;

      setCheckedIn(true);
      Alert.alert('Success', 'You pulled up! Have fun!');

      // Track check-in for app store review prompt
      try {
        const { recordCheckInAndMaybePromptReview } = require('../src/services/storeReview');
        recordCheckInAndMaybePromptReview();
      } catch {
        // Non-critical
      }
    } catch (error: any) {
      console.error('Error checking in:', error);
      Alert.alert('Error', 'Failed to check in');
    } finally {
      setCheckingIn(false);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  if (!run) {
    return (
      <View style={styles.container}>
        <Text>Run not found</Text>
      </View>
    );
  }

  const playerCount = run.participants?.length || 0;
  // Check-in radius: 100 meters = ~0.062 miles
  const checkInRadiusMiles = 0.062;
  const canCheckIn =
    isJoined && !checkedIn && distance !== null && distance <= checkInRadiusMiles;

  const status = getRunStatus(run);
  const statusInfo = getRunStatusInfo(status);
  const spotsLeftMessage = getSpotsLeftMessage(run);
  const countdown = timeUntil ? formatCountdown(timeUntil) : null;

  const primaryAction = (() => {
    if (status === 'cancelled') {
      return { key: 'cancelled' as const, label: 'Cancelled', disabled: true };
    }

    if (!isJoined) {
      if (status === 'full') {
        if (waitlistStatus) {
          return {
            key: 'leave_waitlist' as const,
            label: `On Waitlist (#${waitlistStatus.position})`,
            disabled: waitlistLoading,
          };
        }
        return { key: 'join_waitlist' as const, label: 'Join Waitlist', disabled: waitlistLoading };
      }
      const priceCents = run.price_cents ?? 500;
      const isCreator = run.created_by === user?.id;
      const requiresPayment = priceCents > 0 && !isCreator;
      const joinLabel = requiresPayment
        ? `Pay $${(priceCents / 100).toFixed(0)} & Join`
        : 'Join Game';
      return { key: 'join' as const, label: joinLabel, disabled: joining || checkingConflicts };
    }

    // Joined
    if (checkedIn) {
      return { key: 'checked_in' as const, label: 'Checked In', disabled: true };
    }
    if (canCheckIn) {
      return { key: 'check_in' as const, label: 'Check In', disabled: checkingIn };
    }
    return { key: 'leave' as const, label: 'Leave Game', disabled: leaving };
  })();

  const handlePrimaryActionPress = async () => {
    if (primaryAction.disabled) return;
    if (primaryAction.key === 'join') return handleJoin();
    if (primaryAction.key === 'join_waitlist') return handleJoinWaitlist();
    if (primaryAction.key === 'leave_waitlist') return handleLeaveWaitlist();
    if (primaryAction.key === 'leave') return handleLeave();
    if (primaryAction.key === 'check_in') return handleCheckIn();
  };

  // Friends NOT going (for invite)
  const friendsNotGoing = allFriends.filter(f => !friendsGoing.some(fg => fg.id === f.id));

  const tabContent =
    activeTab === 'details' ? (
      <>
        {/* Post-Run Recap CTA */}
        {isPostRun && isJoined && (
          <View style={styles.postRunCard}>
            <LinearGradient
              colors={['rgba(52,199,89,0.15)', 'rgba(27,122,66,0.08)']}
              style={styles.postRunGradient}
            >
              <View style={styles.postRunIconWrap}>
                <Ionicons name="trophy" size={28} color="#34C759" />
              </View>
              <Text style={styles.postRunTitle}>Game Complete!</Text>
              <Text style={styles.postRunSubtitle}>
                Rate your teammates and see how the game went
              </Text>
              <View style={styles.postRunActions}>
                <TouchableOpacity
                  style={styles.postRunBtn}
                  onPress={() => setActiveTab('discussion')}
                >
                  <Ionicons name="star" size={16} color="#fff" />
                  <Text style={styles.postRunBtnText}>Rate Players</Text>
                </TouchableOpacity>
                {run.id && (
                  <>
                    <TouchableOpacity
                      style={styles.postRunBtn}
                      onPress={() => router.push({ pathname: '/create-run', params: { rematchRunId: run.id } })}
                    >
                      <Ionicons name="refresh" size={16} color="#fff" />
                      <Text style={styles.postRunBtnText}>Quick Rematch</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.postRunBtnSecondary}
                      onPress={() => router.push({ pathname: '/run-recap', params: { runId: run.id } })}
                    >
                      <Ionicons name="stats-chart" size={16} color="#34C759" />
                      <Text style={styles.postRunBtnSecondaryText}>View Recap</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </LinearGradient>
          </View>
        )}

        {/* Friends Going Callout */}
        {friendsGoing.length > 0 ? (
          <View style={styles.friendsGoingCard}>
            <View style={styles.friendsGoingHeader}>
              <Ionicons name="people" size={16} color="#34C759" />
              <Text style={styles.friendsGoingTitle}>
                {friendsGoing.length} {friendsGoing.length === 1 ? 'Friend' : 'Friends'} Going
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.friendsGoingScroll}>
              {friendsGoing.map((friend) => (
                <TouchableOpacity
                  key={friend.id}
                  style={styles.friendGoingChip}
                  onPress={() => router.push(`/player/${friend.id}`)}
                >
                  {friend.avatar_url ? (
                    <Image source={{ uri: friend.avatar_url }} style={styles.friendGoingAvatar} contentFit="cover" />
                  ) : (
                    <View style={styles.friendGoingAvatarPlaceholder}>
                      <Text style={styles.friendGoingInitial}>{(friend.name || '?')[0].toUpperCase()}</Text>
                    </View>
                  )}
                  <Text style={styles.friendGoingName} numberOfLines={1}>{friend.name?.split(' ')[0] || 'Friend'}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {friendsNotGoing.length > 0 ? (
              <TouchableOpacity style={styles.inviteFriendsBtn} onPress={handleShareRun}>
                <Ionicons name="person-add-outline" size={14} color="#34C759" />
                <Text style={styles.inviteFriendsBtnText}>Invite {friendsNotGoing.length} more</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : friendsNotGoing.length > 0 && isJoined ? (
          <TouchableOpacity style={styles.inviteFriendsCardEmpty} onPress={handleShareRun}>
            <Ionicons name="people-outline" size={20} color="#667" />
            <View style={{ flex: 1 }}>
              <Text style={styles.inviteFriendsEmptyTitle}>No friends in this game yet</Text>
              <Text style={styles.inviteFriendsEmptySubtitle}>Invite {friendsNotGoing.length} friends to join!</Text>
            </View>
            <Ionicons name="share-outline" size={18} color="#34C759" />
          </TouchableOpacity>
        ) : null}

        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
              <Ionicons name={statusInfo.icon as any} size={16} color={statusInfo.color} />
              <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
            </View>
            <View style={styles.summaryTopRight}>
              {run.template_id ? (
                <View style={styles.templateBadge}>
                  <Ionicons name="repeat" size={14} color="#AF52DE" />
                  <Text style={styles.templateBadgeText}>Recurring</Text>
                </View>
              ) : null}
              {isJoined ? (
                <View style={styles.joinedPill}>
                  <Ionicons name="checkmark-circle" size={14} color="#34C759" />
                  <Text style={styles.joinedPillText}>{checkedIn ? 'Checked in' : 'Joined'}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {(status === 'upcoming' || status === 'confirmed') && countdown && timeUntil && timeUntil.totalSeconds > 0 ? (
            <View style={styles.summaryLineRow}>
              <Ionicons name="time-outline" size={16} color="#5ac8fa" />
              <Text style={styles.summaryLineText}>{`Starts in ${countdown}`}</Text>
            </View>
          ) : null}

          {spotsLeftMessage ? (
            <View style={styles.summaryLineRow}>
              <Ionicons name="warning" size={16} color="#FF9500" />
              <Text style={styles.summaryLineText}>{spotsLeftMessage}</Text>
            </View>
          ) : null}

          {/* Waitlist info when run is full */}
          {status === 'full' && waitlistList.length > 0 && (
            <View style={styles.summaryLineRow}>
              <Ionicons name="people-outline" size={16} color="#FF9500" />
              <Text style={styles.summaryLineText}>
                {waitlistList.length === 1 
                  ? '1 person on waitlist' 
                  : `${waitlistList.length} people on waitlist`}
                {waitlistStatus 
                  ? ` • You're #${waitlistStatus.position}` 
                  : ''}
              </Text>
            </View>
          )}

          {(run.price_cents ?? 500) > 0 && (
            <View style={styles.entryFeeBanner}>
              <Ionicons name="card" size={22} color="#34C759" />
              <View style={styles.entryFeeContent}>
                <Text style={styles.entryFeeLabel}>Entry fee</Text>
                <Text style={styles.entryFeeAmount}>${((run.price_cents ?? 500) / 100).toFixed(2)}</Text>
              </View>
            </View>
          )}
          <View style={styles.summaryGrid}>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryKicker}>When</Text>
              <Text style={styles.summaryValue}>{`${formatDate(run.start_time)} • ${formatTime(run.start_time)}`}</Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryKicker}>Game</Text>
              <Text style={styles.summaryValue}>{`${run.format} • ${playerCount}/${run.max_players}`}</Text>
            </View>
          </View>

          {/* Run Fill Prediction */}
          <FillProbabilityBadge runId={run.id} variant="full" />

          {/* Duration and End Time */}
          {run.duration_minutes && (
            <View style={styles.summaryLineRow}>
              <Ionicons name="hourglass-outline" size={16} color="#5ac8fa" />
              <Text style={styles.summaryLineText}>
                {`${run.duration_minutes >= 60 ? `${Math.floor(run.duration_minutes / 60)}h${run.duration_minutes % 60 > 0 ? ` ${run.duration_minutes % 60}m` : ''}` : `${run.duration_minutes}m`} • Ends ~${new Date(new Date(run.start_time).getTime() + run.duration_minutes * 60000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`}
              </Text>
            </View>
          )}

          {/* Tags */}
          {tagDetails.length > 0 && (
            <View style={styles.tagsContainer}>
              {tagDetails.map((tag) => (
                <View
                  key={tag.tag_name}
                  style={[styles.tagBadge, { backgroundColor: tag.color + '20', borderColor: tag.color }]}
                >
                  {tag.icon && (
                    <Ionicons name={tag.icon as any} size={12} color={tag.color} />
                  )}
                  <Text style={[styles.tagBadgeText, { color: tag.color }]}>{tag.display_name}</Text>
                </View>
              ))}
            </View>
          )}

          {distance !== null ? (
            <TouchableOpacity
              style={styles.summaryLineRow}
              activeOpacity={0.8}
              onPress={async () => {
                if (!run?.facility) return;
                const ok = await openDirections({
                  latitude: run.facility.latitude,
                  longitude: run.facility.longitude,
                  address: run.facility.address,
                  label: run.facility.name,
                });
                if (!ok) Alert.alert('Error', 'Could not open directions');
              }}
            >
              <Ionicons name="location-outline" size={16} color="#666" />
              <Text style={styles.summaryLineText}>
                {distance < 0.1 ? `${Math.round(distance * 5280)} ft away` : `${distance.toFixed(2)} mi away`}
                {'  '}•{'  '}
                <Text style={styles.directionsLinkText}>Get directions</Text>
              </Text>
            </TouchableOpacity>
          ) : null}

          {isJoined && !checkedIn ? (
            <View style={styles.summaryHintRow}>
              <Ionicons name={canCheckIn ? 'checkmark-circle' : 'information-circle-outline'} size={16} color={canCheckIn ? '#34C759' : '#999'} />
              <Text style={styles.summaryHintText}>
                {canCheckIn
                  ? 'You’re close enough to check in.'
                  : 'Check-in unlocks within 0.06 mi (100m) of the facility.'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Weather Alert (Rain Check) */}
        {weatherAlert && !weatherAlertDismissed && (status === 'upcoming' || status === 'confirmed') && (
          <View style={styles.section}>
            <RainCheckAlertCard
              alert={weatherAlert}
              weather={weatherData || undefined}
              facilityName={run.facility?.name}
              onDismiss={() => setWeatherAlertDismissed(true)}
            />
          </View>
        )}

        {/* Options (collapsed by default): Weather + Calendar + Reminders + Playlist */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.toolsHeaderRow}
            activeOpacity={0.9}
            onPress={() => setToolsExpanded((v) => !v)}
          >
            <View style={styles.toolsHeaderLeft}>
              <Ionicons name="options-outline" size={16} color="#666" />
              <Text style={styles.label}>Options</Text>
            </View>
            <View style={styles.toolsHeaderRight}>
              <Text style={styles.toolsHintText}>Weather • Calendar • Reminders • Playlist</Text>
              <Ionicons
                name={toolsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#999"
              />
            </View>
          </TouchableOpacity>

          {toolsExpanded ? (
            <View style={styles.toolsBody}>
              {/* Weather */}
              {run.facility ? (
                <View style={styles.toolsBlock}>
                  <Text style={styles.toolsBlockTitle}>Weather</Text>
                  <View style={styles.weatherRow}>
                    <WeatherBadge
                      lat={run.facility.latitude}
                      lon={run.facility.longitude}
                      timeISO={run.start_time}
                      size="md"
                      showPrecip
                    />
                    <Text style={styles.weatherHint}>{`Forecast for around start time`}</Text>
                  </View>
                </View>
              ) : null}

              {/* Calendar */}
              {isJoined ? (
                <View style={styles.toolsBlock}>
                  <Text style={styles.toolsBlockTitle}>Calendar</Text>
                  <TouchableOpacity
                    style={[styles.chatButton, styles.calendarButton]}
                    onPress={calendarEventId ? handleRemoveFromCalendar : handleAddToCalendar}
                    disabled={calendarLoading}
                  >
                    {calendarLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="calendar" size={20} color="#fff" />
                        <Text style={styles.chatButtonText}>
                          {calendarEventId ? 'Remove from Calendar' : 'Add to Calendar'}
                        </Text>
                        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.6)" />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}

              {/* Reminders */}
              {isJoined ? (
                <View style={styles.toolsBlock}>
                  <Text style={styles.toolsBlockTitle}>Reminders</Text>
                  <Text style={styles.reminderHintText}>
                    Set reminders for this run (overrides your default settings).
                  </Text>
                  <View style={styles.reminderChipsRow}>
                    {[60, 30, 15, 10, 5].map((m) => {
                      const selected = runReminderMinutes.includes(m);
                      return (
                        <TouchableOpacity
                          key={m}
                          style={[styles.reminderChip, selected && styles.reminderChipActive]}
                          onPress={() => toggleRunReminderMinute(m)}
                          disabled={savingRunReminders}
                        >
                          <Ionicons
                            name="notifications-outline"
                            size={14}
                            color={selected ? '#fff' : '#999'}
                          />
                          <Text style={[styles.reminderChipText, selected && styles.reminderChipTextActive]}>
                            {`${m}m`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <View style={styles.reminderButtonsRow}>
                    <TouchableOpacity
                      style={styles.reminderSecondaryBtn}
                      onPress={handleClearRunReminderOverride}
                      disabled={savingRunReminders}
                    >
                      <Text style={styles.reminderSecondaryText}>Use Default</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.reminderPrimaryBtn}
                      onPress={handleSaveRunReminderOverride}
                      disabled={savingRunReminders}
                    >
                      {savingRunReminders ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text style={styles.reminderPrimaryText}>Save</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <Text style={styles.toolsSignedOutHint}>Join this run to use Calendar & Reminders.</Text>
              )}

              {/* Game Day Music (inside Options) */}
              <View style={styles.toolsBlock}>
                <View style={styles.musicHeader}>
                  <View style={styles.musicHeaderLeft}>
                    <Ionicons name="musical-notes" size={18} color="#1DB954" />
                    <Text style={styles.toolsBlockTitle}>Game Day Music</Text>
                  </View>
                  {isJoined && (
                    <TouchableOpacity
                      style={styles.addPlaylistBtn}
                      onPress={() => setShowAddPlaylistModal(true)}
                    >
                      <Ionicons name="add" size={18} color="#34C759" />
                      <Text style={styles.addPlaylistBtnText}>Add</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {playlists.length > 0 ? (
                  <View style={styles.playlistsList}>
                    {playlists.map((playlist) => (
                      <MusicPlaylistCard
                        key={playlist.id}
                        playlist={playlist}
                        isOwner={playlist.userId === user?.id}
                        onRemove={() => handleRemovePlaylist(playlist.id)}
                        compact
                      />
                    ))}
                  </View>
                ) : (
                  <View style={styles.noPlaylistsContainer}>
                    <Ionicons name="musical-notes-outline" size={32} color="#ccc" />
                    <Text style={styles.noPlaylistsText}>No playlists shared yet</Text>
                    {isJoined && (
                      <Text style={styles.noPlaylistsHint}>
                        Share your game day playlist from Spotify or Audiomack!
                      </Text>
                    )}
                  </View>
                )}
              </View>
            </View>
          ) : null}
        </View>
      </>
    ) : activeTab === 'people' ? (
      <>
        {friendsGoing.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.label}>Friends Going</Text>
            <View style={styles.friendsList}>
              {friendsGoing.map((friend) => (
                <TouchableOpacity
                  key={friend.id}
                  style={styles.friendItem}
                  onPress={() => router.push(`/player/${friend.id}`)}
                >
                  {friend.avatar_url ? (
                    <Image source={{ uri: friend.avatar_url }} style={styles.friendAvatar} contentFit="cover" />
                  ) : (
                    <View style={styles.friendAvatarPlaceholder}>
                      <Ionicons name="person" size={16} color="#666" />
                    </View>
                  )}
                  <Text style={styles.friendName}>{friend.name || 'Anonymous'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {run.participants && run.participants.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.label}>Participants</Text>
            <View style={styles.participantsList}>
              {run.participants.map((participant) => {
                const participantUser = participant.user;
                const isCurrentUser = participant.user_id === user?.id;
                return (
                  <TouchableOpacity
                    key={participant.id}
                    style={styles.participantCard}
                    onPress={() => {
                      if (!isCurrentUser) router.push(`/player/${participant.user_id}`);
                      else router.push('/(tabs)/profile');
                    }}
                  >
                    <View style={styles.participantAvatar}>
                      {participantUser?.avatar_url ? (
                        <Image
                          source={{ uri: participantUser.avatar_url }}
                          style={styles.participantAvatarImage}
                          contentFit="cover"
                        />
                      ) : (
                        <Ionicons
                          name="person"
                          size={24}
                          color={isCurrentUser ? '#34C759' : '#666'}
                        />
                      )}
                    </View>
                    <View style={styles.participantInfo}>
                      <View style={styles.participantNameRow}>
                        <Text style={styles.participantName}>
                          {`${participantUser?.name || 'Anonymous'}${isCurrentUser ? ' (You)' : ''}`}
                        </Text>
                        {participantUser?.skill_level ? (
                          <View
                            style={[
                              styles.skillBadge,
                              { backgroundColor: getSkillLevelColor(participantUser.skill_level) + '20' },
                            ]}
                          >
                            <Ionicons
                              name={getSkillLevelIcon(participantUser.skill_level) as any}
                              size={10}
                              color={getSkillLevelColor(participantUser.skill_level)}
                            />
                            <Text
                              style={[
                                styles.skillBadgeText,
                                { color: getSkillLevelColor(participantUser.skill_level) },
                              ]}
                            >
                              {getSkillLevelLabel(participantUser.skill_level)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.participantMeta}>
                        {participant.checked_in ? (
                          <View style={styles.checkedInBadge}>
                            <Ionicons name="checkmark-circle" size={14} color="#34C759" />
                            <Text style={styles.checkedInText}>Checked in</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    {!isCurrentUser ? <Ionicons name="chevron-forward" size={20} color="#999" /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.label}>Participants</Text>
            <Text style={styles.discussionEmptyText}>No one has joined yet.</Text>
          </View>
        )}

        {/* Carpool / Ride Share */}
        {run.participants && run.participants.length > 0 && (
          <CarpoolSection
            runId={run.id}
            participants={run.participants}
            currentUserId={user?.id}
            isJoined={isJoined}
            onUpdate={fetchRunDetails}
          />
        )}

        {/* Team Balancer Button */}
        {run.participants && run.participants.length >= 2 && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.teamBalancerButton}
              onPress={() => router.push({ pathname: '/team-balancer', params: { runId: run.id } })}
            >
              <Ionicons name="git-branch-outline" size={20} color="#fff" />
              <Text style={styles.teamBalancerButtonText}>Balance Teams</Text>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.5)" />
            </TouchableOpacity>
          </View>
        )}

        {/* Waitlist Section */}
        {waitlistList.length > 0 && (
          <View style={styles.section}>
            <View style={styles.waitlistHeader}>
              <Text style={styles.label}>Waitlist</Text>
              <View style={styles.waitlistCountBadge}>
                <Ionicons name="time-outline" size={14} color="#FF9500" />
                <Text style={styles.waitlistCountText}>{waitlistList.length} waiting</Text>
              </View>
            </View>
            <Text style={styles.waitlistHint}>
              Players are automatically added when spots open up, in position order.
            </Text>
            <View style={styles.waitlistListContainer}>
              {waitlistList.map((waitlistEntry) => {
                const isCurrentUser = waitlistEntry.user_id === user?.id;
                return (
                  <TouchableOpacity
                    key={waitlistEntry.id}
                    style={[
                      styles.waitlistCard,
                      isCurrentUser && styles.waitlistCardHighlighted,
                    ]}
                    onPress={() => {
                      if (!isCurrentUser) router.push(`/player/${waitlistEntry.user_id}`);
                      else router.push('/(tabs)/profile');
                    }}
                  >
                    <View style={styles.waitlistPositionBadge}>
                      <Text style={styles.waitlistPositionText}>#{waitlistEntry.position}</Text>
                    </View>
                    <View style={styles.waitlistUserAvatar}>
                      {waitlistEntry.user?.avatar_url ? (
                        <Image
                          source={{ uri: waitlistEntry.user.avatar_url }}
                          style={styles.waitlistAvatarImage}
                          contentFit="cover"
                        />
                      ) : (
                        <Ionicons
                          name="person"
                          size={20}
                          color={isCurrentUser ? '#FF9500' : '#666'}
                        />
                      )}
                    </View>
                    <View style={styles.waitlistUserInfo}>
                      <Text style={[
                        styles.waitlistUserName,
                        isCurrentUser && styles.waitlistUserNameHighlighted,
                      ]}>
                        {`${waitlistEntry.user?.name || 'Anonymous'}${isCurrentUser ? ' (You)' : ''}`}
                      </Text>
                      <Text style={styles.waitlistJoinedTime}>
                        {`Joined ${new Date(waitlistEntry.created_at).toLocaleDateString()}`}
                      </Text>
                    </View>
                    {!isCurrentUser && (
                      <Ionicons name="chevron-forward" size={18} color="#999" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </>
    ) : (
      <>
        <View style={styles.section}>
          <View style={styles.discussionHeader}>
            <Text style={styles.label}>Discussion</Text>
            {comments.length > 0 ? (
              <Text style={styles.discussionCount}>{`${comments.length} comments`}</Text>
            ) : null}
          </View>

          {commentsLoading ? (
            <ActivityIndicator color="#5ac8fa" />
          ) : comments.length === 0 ? (
            <Text style={styles.discussionEmptyText}>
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

                const renderComment = (comment: RunCommentWithMeta, isReply = false) => {
                  const isMine = comment.user_id === user?.id;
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

                        <View style={styles.commentActionsRow}>
                          <TouchableOpacity
                            onPress={() => handleToggleLike(comment)}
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
                            onPress={() => setReplyTo(comment)}
                            style={styles.commentActionBtn}
                          >
                            <Ionicons name="chatbubble-ellipses-outline" size={16} color="#999" />
                            <Text style={styles.commentActionText}>Reply</Text>
                          </TouchableOpacity>
                          {isMine ? (
                            <TouchableOpacity
                              onPress={() => handleDeleteComment(comment.id)}
                              style={styles.commentActionBtn}
                            >
                              <Ionicons name="trash-outline" size={16} color="#FF3B30" />
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </View>

                      <Text style={styles.commentContent}>{comment.content}</Text>

                      {!isReply
                        ? (repliesByParent.get(comment.id) || []).map((r) => renderComment(r, true))
                        : null}
                    </View>
                  );
                };

                return parents.map((p) => renderComment(p, false));
              })()}
            </View>
          )}

          {!user ? (
            <Text style={styles.discussionHintText}>Sign in to view and post comments.</Text>
          ) : !isJoined ? (
            <Text style={styles.discussionHintText}>Join this run to post comments.</Text>
          ) : null}
        </View>

        {/* Player Ratings */}
        {canRatePlayers() && run.participants && run.participants.length > 1 ? (
          <View style={styles.section}>
            <Text style={styles.label}>Rate Players</Text>
            <View style={styles.ratingsList}>
              {run.participants
                .filter((participant) => participant.user_id !== user?.id)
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
                        <Text style={styles.ratingName}>{participantUser?.name || 'Anonymous'}</Text>
                        {rating.overall > 0 ? (
                          <View style={styles.ratingSubmittedBadge}>
                            <Ionicons name="checkmark-circle" size={12} color="#34C759" />
                            <Text style={styles.ratingSubmittedText}>Rated</Text>
                          </View>
                        ) : null}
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
                        onChangeText={(text) => updateRatingValue(ratedUserId, 'comment', text)}
                        multiline
                      />
                      <TouchableOpacity
                        style={styles.submitRatingButton}
                        onPress={() => handleSubmitRating(ratedUserId)}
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
        ) : null}
      </>
    );

  const isPostRun = run.status === 'completed' || (status === 'completed');

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      {/* Hero Header */}
      <View style={styles.heroContainer}>
        {run.facility?.image_url ? (
          <Image source={{ uri: run.facility.image_url }} style={styles.heroImage} contentFit="cover" />
        ) : (
          <View style={styles.heroImagePlaceholder}>
            <Ionicons name="basketball-outline" size={48} color="rgba(52,199,89,0.3)" />
          </View>
        )}
        <LinearGradient
          colors={['transparent', 'rgba(10,26,16,0.7)', '#0a1a10']}
          style={styles.heroGradient}
        />
        <View style={styles.heroOverlay}>
          <View style={styles.heroTopRow}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={styles.heroTopActions}>
              <TouchableOpacity onPress={handleShareRun} style={styles.heroActionBtn}>
                <Ionicons name="share-outline" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.heroBottom}>
            <View style={styles.heroBadgeRow}>
              <View style={[styles.heroStatusPill, { backgroundColor: statusInfo.color + '30' }]}>
                <Ionicons name={statusInfo.icon as any} size={13} color={statusInfo.color} />
                <Text style={[styles.heroStatusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
              </View>
              <View style={styles.heroFormatPill}>
                <Text style={styles.heroFormatText}>{run.format}</Text>
              </View>
              {run.template_id ? (
                <View style={styles.heroRecurringPill}>
                  <Ionicons name="repeat" size={12} color="#AF52DE" />
                  <Text style={styles.heroRecurringText}>Recurring</Text>
                </View>
              ) : null}
              {isJoined ? (
                <View style={styles.heroJoinedPill}>
                  <Ionicons name="checkmark-circle" size={13} color="#34C759" />
                  <Text style={styles.heroJoinedText}>{checkedIn ? 'Checked In' : 'Joined'}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.heroFacilityName}>{run.facility?.name || 'Unknown Facility'}</Text>
            <Text style={styles.heroAddress}>{run.facility?.address || ''}</Text>
            {/* Countdown circle for imminent runs */}
            {countdownDisplay ? (
              <View style={styles.countdownCircleRow}>
                <View style={styles.countdownCircle}>
                  <View style={[styles.countdownCircleProgress, { 
                    borderTopColor: countdownDisplay.progress > 0.25 ? '#34C759' : '#FF9500',
                    borderRightColor: countdownDisplay.progress > 0.5 ? '#34C759' : 'rgba(255,255,255,0.1)',
                    borderBottomColor: countdownDisplay.progress > 0.75 ? '#34C759' : 'rgba(255,255,255,0.1)',
                    borderLeftColor: countdownDisplay.progress > 0 ? '#34C759' : 'rgba(255,255,255,0.1)',
                    transform: [{ rotate: `${countdownDisplay.progress * 360}deg` }],
                  }]} />
                  <Ionicons name="time" size={16} color="#34C759" />
                </View>
                <Text style={styles.countdownCircleText}>Starts in {countdownDisplay.text}</Text>
              </View>
            ) : countdown && (status === 'upcoming' || status === 'confirmed') && timeUntil && timeUntil.totalSeconds > 0 ? (
              <View style={styles.countdownCircleRow}>
                <Ionicons name="time-outline" size={16} color="#5ac8fa" />
                <Text style={styles.countdownCircleText}>Starts in {countdown}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* Participant Avatars Preview */}
      {run.participants && run.participants.length > 0 ? (
        <View style={styles.avatarPreviewBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatarPreviewScroll}>
            {run.participants.slice(0, 12).map((p) => (
              <TouchableOpacity
                key={p.id}
                onPress={() => p.user_id === user?.id ? router.push('/(tabs)/profile') : router.push(`/player/${p.user_id}`)}
                style={styles.avatarPreviewItem}
              >
                {p.user?.avatar_url ? (
                  <Image source={{ uri: p.user.avatar_url }} style={styles.avatarPreviewImg} contentFit="cover" />
                ) : (
                  <View style={styles.avatarPreviewPlaceholder}>
                    <Text style={styles.avatarPreviewInitial}>
                      {(p.user?.name || '?')[0].toUpperCase()}
                    </Text>
                  </View>
                )}
                {p.checked_in ? (
                  <View style={styles.avatarCheckedInDot} />
                ) : null}
              </TouchableOpacity>
            ))}
            {run.participants.length > 12 ? (
              <View style={styles.avatarPreviewMore}>
                <Text style={styles.avatarPreviewMoreText}>+{run.participants.length - 12}</Text>
              </View>
            ) : null}
          </ScrollView>
          <Text style={styles.avatarPreviewCount}>
            {playerCount}/{run.max_players} players
          </Text>
        </View>
      ) : (
        <View style={styles.avatarPreviewBar}>
          <Text style={styles.avatarPreviewEmpty}>No players yet — be the first!</Text>
        </View>
      )}

      <View style={styles.tabBar}>
        {(['details', 'people', 'discussion'] as const).map((t) => {
          const selected = activeTab === t;
          const label = t === 'details' ? 'Details' : t === 'people' ? 'People' : 'Discussion';
          const icon =
            t === 'details' ? 'information-circle-outline' : t === 'people' ? 'people-outline' : 'chatbubble-ellipses-outline';
          const count =
            t === 'people'
              ? (run.participants?.length || 0) + waitlistList.length
              : t === 'discussion'
                ? (comments?.length || 0)
                : 0;
          return (
            <TouchableOpacity
              key={t}
              style={[styles.tabButton, selected && styles.tabButtonActive]}
              onPress={() => {
                setActiveTab(t);
                setShowScrollTop(false);
                setShowScrollBottom(false);
                setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: false }), 0);
              }}
            >
              <Ionicons name={icon as any} size={16} color={selected ? '#34C759' : '#667'} />
              <Text style={[styles.tabText, selected && styles.tabTextActive]}>{label}</Text>
              {t !== 'details' && count > 0 ? (
                <View style={[styles.tabCountBadge, selected && styles.tabCountBadgeActive]}>
                  <Text style={[styles.tabCountText, selected && styles.tabCountTextActive]}>
                    {count > 99 ? '99+' : count.toString()}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Quick Actions – Share & Directions stay visible while scrolling */}
      <View style={styles.quickActionsStrip}>
        <TouchableOpacity
          style={styles.quickActionBtn}
          onPress={handleShareRun}
          accessibilityRole="button"
          accessibilityLabel="Share run"
        >
          <Ionicons name="share-outline" size={18} color="#34C759" />
          <Text style={styles.quickActionLabel}>Share</Text>
        </TouchableOpacity>
        {run.facility ? (
          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={async () => {
              const ok = await openDirections({
                latitude: run.facility!.latitude,
                longitude: run.facility!.longitude,
                address: run.facility!.address,
                label: run.facility!.name,
              });
              if (!ok) Alert.alert('Error', 'Could not open directions');
            }}
            accessibilityRole="button"
            accessibilityLabel="Get directions"
          >
            <Ionicons name="navigate-outline" size={18} color="#34C759" />
            <Text style={styles.quickActionLabel}>Directions</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        key={activeTab}
        ref={scrollRef as any}
        style={styles.content}
        contentContainerStyle={{ paddingBottom: 16 }}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const layoutH = e.nativeEvent.layoutMeasurement.height;
          const contentH = e.nativeEvent.contentSize.height;
          setShowScrollTop(y > 500);
          setShowScrollBottom(contentH - (y + layoutH) > 500);
        }}
        scrollEventThrottle={16}
      >
        {tabContent}
      </ScrollView>

      {activeTab === 'discussion' ? (
        <View style={styles.discussionComposerBar}>
          {replyTo ? (
            <View style={styles.replyingToRow}>
              <Text style={styles.replyingToText}>
                {`Replying to ${replyTo.user?.name || 'Anonymous'}`}
              </Text>
              <TouchableOpacity onPress={() => setReplyTo(null)} style={styles.replyingToClose}>
                <Ionicons name="close" size={16} color="#999" />
              </TouchableOpacity>
            </View>
          ) : null}

          {user ? (
            <>
              {!isJoined ? (
                <Text style={styles.discussionHintText}>Join this run to post comments.</Text>
              ) : null}
              <View style={[styles.commentComposer, { marginTop: 0 }]}>
                <TextInput
                  value={newComment}
                  onChangeText={setNewComment}
                  placeholder={replyTo ? 'Write a reply…' : 'Write a comment…'}
                  placeholderTextColor="#999"
                  style={styles.commentInput}
                  multiline
                  editable={isJoined}
                />
                <TouchableOpacity
                  onPress={handleSubmitComment}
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
            <Text style={styles.discussionHintText}>Sign in to post comments.</Text>
          )}
        </View>
      ) : null}

      <View style={styles.bottomBar}>
        {isJoined ? (
          <TouchableOpacity
            style={styles.bottomIconBtn}
            onPress={() => router.push({ pathname: '/run-chat', params: { runId: run.id } })}
            activeOpacity={0.9}
          >
            <Ionicons name="chatbubbles" size={18} color="#34C759" />
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={[
            styles.bottomPrimaryBtn,
            primaryAction.disabled && styles.bottomPrimaryBtnDisabled,
          ]}
          onPress={handlePrimaryActionPress}
          activeOpacity={0.9}
          disabled={primaryAction.disabled}
        >
          {primaryAction.key === 'join' && (joining || checkingConflicts) ? (
            <ActivityIndicator color="#fff" />
          ) : primaryAction.key === 'join_waitlist' || primaryAction.key === 'leave_waitlist' ? (
            waitlistLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="time-outline" size={18} color="#fff" />
                <Text style={styles.bottomPrimaryText}>{primaryAction.label}</Text>
              </>
            )
          ) : primaryAction.key === 'check_in' ? (
            checkingIn ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="location" size={18} color="#fff" />
                <Text style={styles.bottomPrimaryText}>{primaryAction.label}</Text>
              </>
            )
          ) : primaryAction.key === 'leave' ? (
            leaving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="exit-outline" size={18} color="#fff" />
                <Text style={styles.bottomPrimaryText}>{primaryAction.label}</Text>
              </>
            )
          ) : (
            <Text style={styles.bottomPrimaryText}>{primaryAction.label}</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollToTopButton
        visible={showScrollTop}
        theme="dark"
        direction="top"
        onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
        style={{ bottom: activeTab === 'discussion' ? 220 : 136 }}
      />

      <ScrollToTopButton
        visible={showScrollBottom}
        theme="dark"
        direction="bottom"
        onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
        style={{ bottom: activeTab === 'discussion' ? 168 : 84 }}
      />

      {/* Share Sheet */}
      {shareContent && (
        <ShareSheet
          visible={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          content={shareContent}
          title="Share Run"
          onShareComplete={(platform, success) => {
            if (success) {
              console.log(`Shared run to ${platform}`);
            }
          }}
        />
      )}

      {/* Conflict Warning Modal */}
      <ConflictWarningModal
        visible={conflictWarningVisible}
        conflicts={conflicts}
        targetRunFormat={run?.format || ''}
        onJoinAnyway={handleJoinWithConflict}
        onCancel={() => setConflictWarningVisible(false)}
        loading={joining}
      />

      {/* Pay to Join Modal */}
      {run && (
        <PayToJoinModal
          visible={showPayModal}
          onClose={() => setShowPayModal(false)}
          runId={run.id}
          priceCents={run.price_cents ?? 500}
          facilityName={run.facility?.name}
          onSuccess={handlePaySuccess}
        />
      )}

      {/* Add Playlist Modal */}
      {user && runId && (
        <AddPlaylistModal
          visible={showAddPlaylistModal}
          onClose={() => setShowAddPlaylistModal(false)}
          runId={runId}
          userId={user.id}
          onPlaylistAdded={fetchPlaylists}
        />
      )}
    </KeyboardAvoidingView>
  );
}

export default function RunDetailsScreen() {
  return (
    <LocationProvider>
      <RunDetailsScreenContent />
    </LocationProvider>
  );
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1a10',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a1a10',
  },
  // Hero Header
  heroContainer: {
    height: 240,
    position: 'relative',
    overflow: 'hidden',
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroImagePlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0d2618',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 54,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBottom: {
    gap: 6,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  heroStatusText: {
    fontSize: 12,
    fontWeight: '800',
  },
  heroFormatPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.25)',
  },
  heroFormatText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#34C759',
  },
  heroRecurringPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(175,82,222,0.2)',
  },
  heroRecurringText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#AF52DE',
  },
  heroJoinedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.2)',
  },
  heroJoinedText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#34C759',
  },
  heroFacilityName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#fff',
  },
  heroAddress: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.65)',
  },
  // Countdown circle
  countdownCircleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  countdownCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  countdownCircleProgress: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    borderWidth: 3,
  },
  countdownCircleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#34C759',
  },
  // Avatar Preview Bar
  avatarPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(52,199,89,0.1)',
    backgroundColor: '#0d2618',
  },
  avatarPreviewScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    paddingRight: 8,
  },
  avatarPreviewItem: {
    position: 'relative',
  },
  avatarPreviewImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  avatarPreviewPlaceholder: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  avatarPreviewInitial: {
    fontSize: 13,
    fontWeight: '800',
    color: '#34C759',
  },
  avatarCheckedInDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#34C759',
    borderWidth: 2,
    borderColor: '#0d2618',
  },
  avatarPreviewMore: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(52,199,89,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPreviewMoreText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#34C759',
  },
  avatarPreviewCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#667',
    marginLeft: 8,
  },
  avatarPreviewEmpty: {
    fontSize: 13,
    fontWeight: '600',
    color: '#667',
    flex: 1,
    textAlign: 'center',
  },
  quickActionsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    paddingBottom: 8,
    backgroundColor: '#0a1a10',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(52,199,89,0.1)',
  },
  quickActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 12,
  },
  quickActionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#34C759',
  },
  // Tab Bar
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
    paddingTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(52,199,89,0.1)',
    backgroundColor: '#0a1a10',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  tabButtonActive: {
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#667',
  },
  tabTextActive: {
    color: '#34C759',
  },
  tabCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  tabCountBadgeActive: {
    backgroundColor: 'rgba(52,199,89,0.2)',
  },
  tabCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#667',
  },
  tabCountTextActive: {
    color: '#34C759',
  },
  // Post-Run Card
  postRunCard: {
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
  },
  postRunGradient: {
    padding: 20,
    alignItems: 'center',
  },
  postRunIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  postRunTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#e8f5e9',
    marginBottom: 4,
  },
  postRunSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#667',
    textAlign: 'center',
    marginBottom: 14,
  },
  postRunActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  postRunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#34C759',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  postRunBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  postRunBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.3)',
    backgroundColor: 'rgba(52,199,89,0.08)',
  },
  postRunBtnSecondaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#34C759',
  },
  // Friends Going Callout
  friendsGoingCard: {
    marginBottom: 16,
    borderRadius: 14,
    padding: 14,
    backgroundColor: 'rgba(52,199,89,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.15)',
  },
  friendsGoingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  friendsGoingTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#34C759',
  },
  friendsGoingScroll: {
    flexDirection: 'row',
    gap: 10,
    paddingBottom: 4,
  },
  friendGoingChip: {
    alignItems: 'center',
    gap: 4,
    width: 60,
  },
  friendGoingAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  friendGoingAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  friendGoingInitial: {
    fontSize: 15,
    fontWeight: '800',
    color: '#34C759',
  },
  friendGoingName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#cde6d0',
    textAlign: 'center',
  },
  inviteFriendsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  inviteFriendsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#34C759',
  },
  inviteFriendsCardEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    borderRadius: 14,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  inviteFriendsEmptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#cde6d0',
  },
  inviteFriendsEmptySubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#667',
    marginTop: 2,
  },
  // Summary Card
  summaryCard: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 16,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  summaryTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  joinedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.18)',
  },
  joinedPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#34C759',
  },
  summaryLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  summaryLineText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#cde6d0',
  },
  entryFeeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.35)',
  },
  entryFeeContent: { flex: 1 },
  entryFeeLabel: { fontSize: 13, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  entryFeeAmount: { fontSize: 24, fontWeight: '800', color: '#34C759' },
  summaryGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
    marginBottom: 10,
  },
  summaryCell: {
    flex: 1,
  },
  summaryKicker: {
    fontSize: 12,
    fontWeight: '700',
    color: '#667',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#e8f5e9',
  },
  summaryHintRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryHintText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#667',
  },
  directionsLinkText: {
    color: '#34C759',
    fontWeight: '800',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  tagBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  // Tools section
  toolsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  toolsHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolsHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolsHintText: {
    fontSize: 12,
    color: '#667',
    fontWeight: '600',
  },
  toolsBody: {
    marginTop: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  toolsBlock: {
    marginBottom: 14,
  },
  toolsBlockTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#cde6d0',
    marginBottom: 8,
  },
  toolsSignedOutHint: {
    marginTop: 4,
    fontSize: 12,
    color: '#667',
    fontWeight: '600',
  },
  // Bottom bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(52,199,89,0.1)',
    backgroundColor: '#0a1a10',
  },
  bottomIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
  },
  bottomPrimaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#34C759',
  },
  bottomPrimaryBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  bottomPrimaryText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#e8f5e9',
  },
  shareButton: {
    marginLeft: 'auto',
    padding: 6,
  },
  content: {
    flex: 1,
    padding: 16,
    backgroundColor: '#0a1a10',
  },
  facilityName: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#e8f5e9',
  },
  address: {
    fontSize: 16,
    color: '#667',
    marginBottom: 24,
  },
  section: {
    marginBottom: 24,
  },
  weatherRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  weatherHint: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    color: '#667',
  },
  reminderHintText: {
    fontSize: 12,
    color: '#667',
    marginTop: 4,
    marginBottom: 10,
  },
  reminderChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  reminderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  reminderChipActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  reminderChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#667',
  },
  reminderChipTextActive: {
    color: '#fff',
  },
  reminderButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  reminderSecondaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  reminderSecondaryText: {
    color: '#cde6d0',
    fontSize: 14,
    fontWeight: '700',
  },
  reminderPrimaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#34C759',
  },
  reminderPrimaryText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#667',
    marginBottom: 4,
  },
  value: {
    fontSize: 18,
    color: '#e8f5e9',
    fontWeight: '500',
  },
  checkInStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52,199,89,0.12)',
    padding: 16,
    borderRadius: 8,
    marginTop: 16,
  },
  checkInText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
    color: '#34C759',
  },
  checkInButton: {
    backgroundColor: '#34C759',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  checkInButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 8,
  },
  distanceWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,149,0,0.12)',
    padding: 16,
    borderRadius: 8,
    marginTop: 16,
  },
  warningText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#FF9500',
  },
  joinButton: {
    backgroundColor: '#34C759',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  joinButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '700',
  },
  templateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(175,82,222,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  templateBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#AF52DE',
  },
  countdownContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(90,200,250,0.1)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    gap: 8,
  },
  countdownText: {
    color: '#5ac8fa',
    fontSize: 16,
    fontWeight: '700',
  },
  warningContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,149,0,0.12)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    gap: 8,
  },
  fullSection: {
    marginTop: 12,
    gap: 12,
  },
  fullWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,149,0,0.12)',
    padding: 16,
    borderRadius: 8,
    gap: 8,
  },
  fullWarningText: {
    color: '#FF9500',
    fontSize: 16,
    fontWeight: '700',
  },
  waitlistButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF9500',
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  waitlistButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  cancelledWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,59,48,0.12)',
    padding: 16,
    borderRadius: 8,
    marginTop: 12,
    gap: 8,
  },
  cancelledWarningText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: '700',
  },
  // Friends list (People tab)
  friendsList: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 6,
  },
  friendAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  friendAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  friendName: {
    fontSize: 14,
    color: '#34C759',
    fontWeight: '600',
  },
  participantsList: {
    marginTop: 8,
    gap: 8,
  },
  // Ratings
  ratingsList: {
    marginTop: 8,
    gap: 12,
  },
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
  ratingName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#e8f5e9',
  },
  ratingSubmittedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(52,199,89,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  ratingSubmittedText: {
    fontSize: 12,
    color: '#34C759',
    fontWeight: '600',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  ratingLabel: {
    fontSize: 12,
    color: '#667',
    width: 110,
  },
  ratingStars: {
    flexDirection: 'row',
    gap: 4,
  },
  ratingStarButton: {
    padding: 2,
  },
  ratingCommentInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 10,
    marginTop: 8,
    minHeight: 40,
    fontSize: 13,
    color: '#e8f5e9',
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
  submitRatingText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  // Discussion
  discussionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  discussionCount: {
    fontSize: 12,
    color: '#667',
  },
  discussionEmptyText: {
    fontSize: 13,
    color: '#667',
  },
  teamBalancerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#34C759',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 10,
  },
  teamBalancerButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  discussionHintText: {
    fontSize: 12,
    color: '#667',
    marginTop: 8,
  },
  commentsList: {
    gap: 10,
    marginTop: 8,
  },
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
  commentAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  commentAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  commentAvatarPlaceholder: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAuthor: {
    fontSize: 13,
    fontWeight: '600',
    color: '#cde6d0',
  },
  commentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  commentActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  commentActionText: {
    fontSize: 12,
    color: '#667',
  },
  commentContent: {
    fontSize: 13,
    color: '#b8d4be',
    lineHeight: 18,
  },
  replyingToRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 10,
  },
  replyingToText: {
    fontSize: 12,
    color: '#34C759',
    fontWeight: '600',
  },
  replyingToClose: {
    padding: 4,
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  discussionComposerBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(52,199,89,0.1)',
    backgroundColor: '#0a1a10',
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
    color: '#e8f5e9',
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
  // Participant Card
  participantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  participantAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  participantAvatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  participantNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  skillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  skillBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#34C759',
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    gap: 10,
  },
  calendarButton: {
    backgroundColor: '#5ac8fa',
  },
  chatButtonText: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  participantInfo: {
    flex: 1,
  },
  participantName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e8f5e9',
    marginBottom: 4,
  },
  participantMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkedInBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  checkedInText: {
    fontSize: 12,
    color: '#34C759',
    fontWeight: '600',
  },
  // Waitlist styles
  waitlistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  waitlistCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,149,0,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  waitlistCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FF9500',
  },
  waitlistHint: {
    fontSize: 12,
    color: '#667',
    marginBottom: 12,
  },
  waitlistListContainer: {
    gap: 8,
  },
  waitlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  waitlistCardHighlighted: {
    backgroundColor: 'rgba(255,149,0,0.08)',
    borderColor: '#FF9500',
  },
  waitlistPositionBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FF9500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitlistPositionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#fff',
  },
  waitlistUserAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  waitlistAvatarImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  waitlistUserInfo: {
    flex: 1,
  },
  waitlistUserName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#e8f5e9',
    marginBottom: 2,
  },
  waitlistUserNameHighlighted: {
    color: '#FF9500',
  },
  waitlistJoinedTime: {
    fontSize: 12,
    color: '#667',
  },
  // Music section styles
  musicHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  musicHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 16,
  },
  addPlaylistBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#34C759',
  },
  playlistsList: {
    gap: 8,
  },
  noPlaylistsContainer: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  noPlaylistsText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#667',
    marginTop: 8,
  },
  noPlaylistsHint: {
    fontSize: 12,
    color: '#556',
    marginTop: 4,
    textAlign: 'center',
  },
});
