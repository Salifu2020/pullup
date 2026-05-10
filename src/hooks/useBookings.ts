import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../services/supabase';
import { Run } from '../types';
import { TABLES } from '../constants/supabaseTables';
import { getSavedCalendarEventId } from '../services/calendar';
import { useAppAlert } from './useAppAlert';

export type BookingsFilter = 'all' | 'upcoming' | 'past' | 'cancelled';

export interface BookingRunRow extends Run {
  participantCheckedIn?: boolean;
  participantJoinedAt?: string;
}

export function useBookings(userId: string | undefined) {
  const { showError } = useAppAlert();
  const [runs, setRuns] = useState<BookingRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<BookingsFilter>('all');
  const [calendarIds, setCalendarIds] = useState<Record<string, string | null>>({});
  const [calendarBusy, setCalendarBusy] = useState<Record<string, boolean>>({});

  const fetchBookings = useCallback(async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from(TABLES.runParticipants)
        .select(
          `
          checked_in,
          joined_at,
          run:runs(
            id,
            facility_id,
            start_time,
            format,
            max_players,
            created_by,
            status,
            created_at,
            facility:facilities(
              id,
              name,
              sport_type,
              latitude,
              longitude,
              address,
              image_url,
              created_at
            ),
            participants:run_participants(id)
          )
        `
        )
        .eq('user_id', userId)
        .order('joined_at', { ascending: false });

      if (error) throw error;

      const transformedRuns: BookingRunRow[] =
        data
          ?.filter((item: { run?: unknown }) => item.run)
          .map((item: any) => ({
            ...item.run,
            participantCheckedIn: item.checked_in,
            participantJoinedAt: item.joined_at,
            participants: item.run.participants || [],
          })) || [];

      setRuns(transformedRuns);
    } catch (error: unknown) {
      console.error('Error fetching bookings:', error);
      showError(undefined, 'Failed to load bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, showError]);

  useEffect(() => {
    if (!userId) return;

    fetchBookings();

    const subscription = supabase
      .channel('bookings_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: TABLES.runParticipants,
          filter: `user_id=eq.${userId}`,
        },
        () => {
          fetchBookings();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: TABLES.runs,
        },
        () => {
          fetchBookings();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [userId, fetchBookings]);

  useEffect(() => {
    (async () => {
      const map: Record<string, string | null> = {};
      for (const r of runs) {
        map[r.id] = await getSavedCalendarEventId(r.id);
      }
      setCalendarIds(map);
    })().catch(() => {});
  }, [runs.length]);

  const filteredRuns = useMemo(() => {
    const now = new Date();

    switch (filter) {
      case 'upcoming':
        return runs.filter((run) => new Date(run.start_time) > now && run.status !== 'cancelled');
      case 'past':
        return runs.filter((run) => new Date(run.start_time) <= now);
      case 'cancelled':
        return runs.filter((run) => run.status === 'cancelled');
      default:
        return runs;
    }
  }, [runs, filter]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchBookings();
  }, [fetchBookings]);

  return {
    runs,
    loading,
    refreshing,
    filter,
    setFilter,
    filteredRuns,
    fetchBookings,
    calendarIds,
    setCalendarIds,
    calendarBusy,
    setCalendarBusy,
    handleRefresh,
  };
}
