import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { supabase } from '../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Run } from '../src/types';
import { getRunStatus, getRunStatusInfo } from '../src/utils/runStatus';
import { shareRun } from '../src/utils/shareRun';
import { addRunToCalendar, getSavedCalendarEventId, removeRunFromCalendar } from '../src/services/calendar';
import { WeatherBadge } from '../src/components/WeatherBadge';

type FilterType = 'all' | 'upcoming' | 'past' | 'cancelled';

interface RunWithParticipant extends Run {
  participantCheckedIn?: boolean;
  participantJoinedAt?: string;
}

export default function BookingsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [runs, setRuns] = useState<RunWithParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const [calendarIds, setCalendarIds] = useState<Record<string, string | null>>({});
  const [calendarBusy, setCalendarBusy] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (user) {
      fetchBookings();

      // Subscribe to real-time updates
      const subscription = supabase
        .channel('bookings_changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'run_participants',
            filter: `user_id=eq.${user.id}`,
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
            table: 'runs',
          },
          () => {
            fetchBookings();
          }
        )
        .subscribe();

      return () => {
        subscription.unsubscribe();
      };
    }
  }, [user]);

  useEffect(() => {
    // Load saved calendar event ids for displayed runs (best-effort)
    (async () => {
      const map: Record<string, string | null> = {};
      for (const r of runs) {
        map[r.id] = await getSavedCalendarEventId(r.id);
      }
      setCalendarIds(map);
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs.length]);

  const fetchBookings = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('run_participants')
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
        .eq('user_id', user.id)
        .order('joined_at', { ascending: false });

      if (error) throw error;

      const transformedRuns: RunWithParticipant[] =
        data
          ?.filter((item: any) => item.run)
          .map((item: any) => ({
            ...item.run,
            participantCheckedIn: item.checked_in,
            participantJoinedAt: item.joined_at,
            participants: item.run.participants || [],
          })) || [];

      setRuns(transformedRuns);
    } catch (error: any) {
      console.error('Error fetching bookings:', error);
      Alert.alert('Error', 'Failed to load bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const filteredRuns = useMemo(() => {
    const now = new Date();

    switch (filter) {
      case 'upcoming':
        return runs.filter(
          (run) =>
            new Date(run.start_time) > now && run.status !== 'cancelled'
        );
      case 'past':
        return runs.filter((run) => new Date(run.start_time) <= now);
      case 'cancelled':
        return runs.filter((run) => run.status === 'cancelled');
      default:
        return runs;
    }
  }, [runs, filter]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchBookings();
  };

  const renderRunItem = ({ item }: { item: RunWithParticipant }) => {
    const status = getRunStatus(item);
    const statusInfo = getRunStatusInfo(status);
    const playerCount = item.participants?.length || 0;
    const facilityName = item.facility?.name || 'Unknown Facility';

    const isInCalendar = !!calendarIds[item.id];
    const isCalendarLoading = !!calendarBusy[item.id];

    const handleCalendarToggle = async () => {
      setCalendarBusy((prev) => ({ ...prev, [item.id]: true }));
      try {
        if (isInCalendar) {
          await removeRunFromCalendar(item.id);
          setCalendarIds((prev) => ({ ...prev, [item.id]: null }));
        } else {
          const startDate = new Date(item.start_time);
          const title = `${facilityName} - ${item.format}`;
          const location = item.facility?.address || undefined;
          const notes = `PullUp run\nRun ID: ${item.id}`;
          const eventId = await addRunToCalendar({
            runId: item.id,
            title,
            startDate,
            location,
            notes,
          });
          if (eventId) {
            setCalendarIds((prev) => ({ ...prev, [item.id]: eventId }));
          }
        }
      } catch (error: any) {
        console.error('Error toggling calendar:', error);
      } finally {
        setCalendarBusy((prev) => ({ ...prev, [item.id]: false }));
      }
    };

    return (
      <TouchableOpacity
        style={styles.runCard}
        onPress={() => router.push(`/run-details?runId=${item.id}`)}
      >
        <View style={styles.runCardHeader}>
          <View style={styles.runCardInfo}>
            <Text style={styles.facilityName}>{facilityName}</Text>
            <Text style={styles.runFormat}>{item.format}</Text>
          </View>
          <View style={styles.runCardHeaderRight}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: statusInfo.color + '20' },
              ]}
            >
              <Ionicons name={statusInfo.icon as any} size={14} color={statusInfo.color} />
              <Text style={[styles.statusText, { color: statusInfo.color }]}>
                {statusInfo.label}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.shareButton}
              onPress={async () => {
                try {
                  await shareRun({
                    run: item,
                    facilityName,
                    address: item.facility?.address || undefined,
                  });
                } catch (error: any) {
                  console.error('Error sharing run:', error);
                }
              }}
            >
              <Ionicons name="share-outline" size={16} color="#007AFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.calendarIconButton}
              onPress={handleCalendarToggle}
              disabled={isCalendarLoading}
            >
              {isCalendarLoading ? (
                <ActivityIndicator size="small" color="#5ac8fa" />
              ) : (
                <Ionicons
                  name={isInCalendar ? 'calendar' : 'calendar-outline'}
                  size={16}
                  color="#5ac8fa"
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.runCardDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={16} color="#666" />
            <Text style={styles.detailText}>
              {formatDate(item.start_time)} at {formatTime(item.start_time)}
            </Text>
          </View>
          {item.facility ? (
            <View style={styles.detailRow}>
              <Ionicons name="partly-sunny-outline" size={16} color="#5ac8fa" />
              <WeatherBadge
                lat={item.facility.latitude}
                lon={item.facility.longitude}
                timeISO={item.start_time}
                size="sm"
                showPrecip
              />
            </View>
          ) : null}
          <View style={styles.detailRow}>
            <Ionicons name="people-outline" size={16} color="#666" />
            <Text style={styles.detailText}>
              {`${playerCount}/${item.max_players} players`}
            </Text>
          </View>
          {item.participantCheckedIn && (
            <View style={styles.detailRow}>
              <Ionicons name="checkmark-circle" size={16} color="#34C759" />
              <Text style={[styles.detailText, { color: '#34C759' }]}>
                Checked in
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Bookings</Text>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filters}>
        {(['all', 'upcoming', 'past', 'cancelled'] as FilterType[]).map((filterType) => (
          <TouchableOpacity
            key={filterType}
            style={[
              styles.filterButton,
              filter === filterType && styles.filterButtonActive,
            ]}
            onPress={() => setFilter(filterType)}
          >
            <Text
              style={[
                styles.filterText,
                filter === filterType && styles.filterTextActive,
              ]}
            >
              {`${filterType.charAt(0).toUpperCase()}${filterType.slice(1)}`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {filteredRuns.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No {filter === 'all' ? '' : filter} bookings</Text>
        </View>
      ) : (
        <FlatList
          data={filteredRuns}
          renderItem={renderRunItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingTop: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  filters: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  filterButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: '#007AFF',
  },
  filterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  filterTextActive: {
    color: '#fff',
  },
  list: {
    padding: 16,
  },
  runCard: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  runCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  runCardInfo: {
    flex: 1,
  },
  runCardHeaderRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  facilityName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 4,
  },
  runFormat: {
    fontSize: 14,
    color: '#666',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  shareButton: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#eef4ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarIconButton: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(90,200,250,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  runCardDetails: {
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
});
