import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { LocationObject } from 'expo-location';
import type { User as AuthUser } from '@supabase/supabase-js';
import { Run, RunTagSuggestion, User, WaitlistParticipant } from '../../types';
import { supabase } from '../../services/supabase';
import { cancelAllRunNotifications } from '../../contexts/NotificationContext';
import { notifyWaitlistSpotOpenedLocal } from '../../services/proactiveNotifications';
import {
  isUserOnWaitlist,
  getRunWaitlist,
  subscribeToWaitlistChanges,
} from '../../services/runWaitlist';
import { getFriendsGoingToRun, getFriends } from '../../services/userConnections';
import { getRunPlaylists, removePlaylistFromRun, RunPlaylist } from '../../services/musicIntegration';
import { getTagsByNames, DEFAULT_TAG_SUGGESTIONS } from '../../services/runTags';
import { calculateDistance } from '../../utils/distance';
import { getSavedCalendarEventId } from '../../services/calendar';
import { getRunReminderMinutes } from '../../services/runReminders';
import { TABLES } from '../../constants/supabaseTables';
import { successHaptic } from '../../utils/haptics';
import { useAppAlert } from '../useAppAlert';

export function useRunDetails(
  runId: string | undefined,
  user: AuthUser | null,
  location: LocationObject | null
) {
  const { showError } = useAppAlert();

  const [run, setRun] = useState<Run | null>(null);
  const [loading, setLoading] = useState(true);
  const [isJoined, setIsJoined] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [waitlistStatus, setWaitlistStatus] = useState<WaitlistParticipant | null>(null);
  const [waitlistList, setWaitlistList] = useState<WaitlistParticipant[]>([]);
  const [friendsGoing, setFriendsGoing] = useState<User[]>([]);
  const [allFriends, setAllFriends] = useState<User[]>([]);
  const [playlists, setPlaylists] = useState<RunPlaylist[]>([]);
  const [tagDetails, setTagDetails] = useState<RunTagSuggestion[]>([]);
  const [calendarEventId, setCalendarEventId] = useState<string | null>(null);
  const [runReminderMinutes, setRunReminderMinutes] = useState<number[]>([]);

  const wasRunFullForWaitlistRef = useRef<boolean | null>(null);

  const fetchFriendsData = useCallback(async () => {
    if (!user || !runId) return;
    try {
      const [friendsGoingList, allFriendsList] = await Promise.all([
        getFriendsGoingToRun(user.id, runId),
        getFriends(user.id),
      ]);
      setFriendsGoing(friendsGoingList);
      setAllFriends(allFriendsList);
    } catch (error: unknown) {
      console.error('Error fetching friends data:', error);
    }
  }, [user, runId]);

  const fetchPlaylists = useCallback(async () => {
    if (!runId) return;
    try {
      const list = await getRunPlaylists(runId);
      setPlaylists(list);
    } catch (error: unknown) {
      console.error('Error fetching playlists:', error);
    }
  }, [runId]);

  const fetchRunDetails = useCallback(async () => {
    if (!runId) return;
    try {
      const { data, error } = await supabase
        .from(TABLES.runs)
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
        const participant = transformedRun.participants?.find((p) => p.user_id === user.id);
        const joined = !!participant;
        setIsJoined(joined);
        setCheckedIn(participant?.checked_in || false);

        try {
          const waitlist = await isUserOnWaitlist(runId, user.id);
          setWaitlistStatus(waitlist);
        } catch (waitlistError) {
          console.error('Error checking waitlist status:', waitlistError);
          setWaitlistStatus(null);
        }
      }
    } catch (error: unknown) {
      console.error('Error fetching run details:', error);
      showError(undefined, 'Failed to load run details');
    } finally {
      setLoading(false);
    }
  }, [runId, user, showError]);

  useEffect(() => {
    if (!runId) return;
    fetchRunDetails();
    if (user) {
      fetchFriendsData();
    }
    fetchPlaylists();
    getSavedCalendarEventId(runId).then(setCalendarEventId).catch(() => {});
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
          table: TABLES.runParticipants,
          filter: `run_id=eq.${runId}`,
        },
        () => {
          fetchRunDetails();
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
          table: TABLES.runs,
          filter: `id=eq.${runId}`,
        },
        (payload) => {
          fetchRunDetails();

          if (payload.eventType === 'UPDATE') {
            const updatedRun = payload.new as { status?: string };
            if (updatedRun.status === 'cancelled' && isJoined) {
              cancelAllRunNotifications(runId);
            }
          }
        }
      )
      .subscribe();

    const unsubscribeWaitlist = subscribeToWaitlistChanges(runId, (updatedWaitlist) => {
      setWaitlistList(updatedWaitlist);
      if (user) {
        const userWaitlistEntry = updatedWaitlist.find((w) => w.user_id === user.id);
        setWaitlistStatus(userWaitlistEntry || null);
      }
    });

    getRunWaitlist(runId).then(setWaitlistList).catch(() => {});

    return () => {
      participantsSub.unsubscribe();
      runSub.unsubscribe();
      unsubscribeWaitlist();
    };
  }, [runId, user, isJoined, fetchRunDetails, fetchFriendsData, fetchPlaylists]);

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

  useEffect(() => {
    if (!run || !user || !waitlistStatus || run.status === 'cancelled') {
      wasRunFullForWaitlistRef.current = null;
      return;
    }
    const n = run.participants?.length ?? 0;
    const max = run.max_players;
    const isFull = n >= max;

    if (wasRunFullForWaitlistRef.current === true && !isFull) {
      notifyWaitlistSpotOpenedLocal({
        runId: run.id,
        facilityName: run.facility?.name || 'the venue',
        format: run.format,
      }).catch(() => {});
    }
    wasRunFullForWaitlistRef.current = isFull;
  }, [
    run?.participants?.length,
    run?.max_players,
    run?.id,
    run?.status,
    run?.facility?.name,
    run?.format,
    waitlistStatus,
    user,
  ]);

  useEffect(() => {
    if (!run) return;

    if (run.status === 'cancelled') {
      cancelAllRunNotifications(run.id);
    }

    if (!isJoined && run.id) {
      cancelAllRunNotifications(run.id);
    }
  }, [run, isJoined]);

  useEffect(() => {
    if (!run?.tags || run.tags.length === 0) {
      setTagDetails([]);
      return;
    }

    getTagsByNames(run.tags)
      .then((tags) => {
        if (tags.length > 0) {
          setTagDetails(tags);
        } else {
          const fallback = DEFAULT_TAG_SUGGESTIONS.filter((t) => run.tags?.includes(t.tag_name));
          setTagDetails(fallback);
        }
      })
      .catch((err) => {
        console.error('Error fetching tag details:', err);
        const fallback = DEFAULT_TAG_SUGGESTIONS.filter((t) => run.tags?.includes(t.tag_name));
        setTagDetails(fallback);
      });
  }, [run?.tags]);

  const handleRemovePlaylist = useCallback(
    async (playlistId: string) => {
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
              showError(undefined, 'Failed to remove playlist');
            }
          },
        },
      ]);
    },
    [user, fetchPlaylists, showError]
  );

  return {
    run,
    loading,
    isJoined,
    setIsJoined,
    checkedIn,
    setCheckedIn,
    distance,
    waitlistStatus,
    setWaitlistStatus,
    waitlistList,
    friendsGoing,
    allFriends,
    playlists,
    tagDetails,
    calendarEventId,
    setCalendarEventId,
    runReminderMinutes,
    setRunReminderMinutes,
    fetchRunDetails,
    fetchPlaylists,
    fetchFriendsData,
    handleRemovePlaylist,
  };
}
