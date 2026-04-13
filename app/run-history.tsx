import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { getUserRunHistory, RunHistoryItem, formatHour } from '../src/services/userStatistics';
import { getRunStatus, getRunStatusInfo } from '../src/utils/runStatus';
import { supabase } from '../src/services/supabase';
import { shareRun } from '../src/utils/shareRun';
import { WeatherBadge } from '../src/components/WeatherBadge';
import { EmptyState } from '../src/components/EmptyState';
import { AnimatedPressable } from '../src/components/AnimatedPressable';
import { AnimatedListItem } from '../src/components/AnimatedList';
import { RunCardSkeleton } from '../src/components/SkeletonLoader';

type FilterType = 'all' | 'upcoming' | 'past' | 'completed' | 'cancelled';

export default function RunHistoryScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [runs, setRuns] = useState<RunHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const [sportFilter, setSportFilter] = useState<string | null>(null);
  const [availableSportTypes, setAvailableSportTypes] = useState<string[]>([]);

  useEffect(() => {
    if (user) {
      fetchHistory();
      fetchSportTypes();
    }
  }, [user, filter, sportFilter]);

  const fetchHistory = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const history = await getUserRunHistory(user.id, {
        status: filter,
        sportType: sportFilter || undefined,
      });
      setRuns(history);
    } catch (error: any) {
      console.error('Error fetching run history:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchSportTypes = async () => {
    try {
      const { data } = await supabase
        .from('facilities')
        .select('sport_type')
        .not('sport_type', 'is', null);
      
      const uniqueSports = Array.from(new Set((data || []).map((f: any) => f.sport_type)));
      setAvailableSportTypes(uniqueSports as string[]);
    } catch (error) {
      console.error('Error fetching sport types:', error);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchHistory();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
      });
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

  const renderRunItem = ({ item, index }: { item: RunHistoryItem; index: number }) => {
    const status = getRunStatus(item);
    const statusInfo = getRunStatusInfo(status);
    const playerCount = item.participants?.length || 0;
    const start = new Date(item.start_time);
    const facilityName = item.facility?.name || 'Unknown Facility';

    return (
      <AnimatedListItem index={index}>
      <AnimatedPressable
        style={styles.runCard}
        onPress={() => router.push({ pathname: '/run-details', params: { runId: item.id } })}
      >
        <View style={styles.runCardHeader}>
          <View style={styles.runCardInfo}>
            <Text style={styles.facilityName}>{facilityName}</Text>
            <View style={styles.runMeta}>
              <Text style={styles.runFormat}>{item.format}</Text>
              <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
                <Ionicons name={statusInfo.icon as any} size={10} color={statusInfo.color} />
                <Text style={[styles.statusText, { color: statusInfo.color }]}>
                  {statusInfo.label}
                </Text>
              </View>
            </View>
          </View>
          <TouchableOpacity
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
            style={styles.shareButton}
          >
            <Ionicons name="share-outline" size={18} color="#34C759" />
          </TouchableOpacity>
          {item.facility?.image_url && (
            <Image
              source={{ uri: item.facility.image_url }}
              style={styles.facilityThumbnail}
              contentFit="cover"
            />
          )}
        </View>

        <View style={styles.runCardDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={14} color="#666" />
            <Text style={styles.detailText}>
              {`${formatDate(item.start_time)} at ${formatTime(item.start_time)}`}
            </Text>
          </View>
          {item.facility ? (
            <View style={styles.detailRow}>
              <Ionicons name="partly-sunny-outline" size={14} color="#5ac8fa" />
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
            <Ionicons name="people-outline" size={14} color="#666" />
            <Text style={styles.detailText}>
              {`${playerCount}/${item.max_players} players`}
            </Text>
          </View>
          {item.participantCheckedIn && (
            <View style={styles.detailRow}>
              <Ionicons name="checkmark-circle" size={14} color="#34C759" />
              <Text style={[styles.detailText, styles.checkedInText]}>Checked in</Text>
            </View>
          )}
          {item.facility?.sport_type && (
            <View style={styles.detailRow}>
              <Ionicons name="football" size={14} color="#666" />
              <Text style={styles.detailText}>{item.facility.sport_type}</Text>
            </View>
          )}
        </View>
      </AnimatedPressable>
      </AnimatedListItem>
    );
  };

  const filteredRuns = useMemo(() => {
    return runs;
  }, [runs]);

  if (loading && !refreshing) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Run History" />
        <View style={{ padding: 16 }}>
          <RunCardSkeleton />
          <RunCardSkeleton />
          <RunCardSkeleton />
          <RunCardSkeleton />
          <RunCardSkeleton />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Run History" />

      <View style={styles.filtersContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
            onPress={() => setFilter('all')}
          >
            <Text style={[styles.filterChipText, filter === 'all' && styles.filterChipTextActive]}>
              All
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'upcoming' && styles.filterChipActive]}
            onPress={() => setFilter('upcoming')}
          >
            <Text style={[styles.filterChipText, filter === 'upcoming' && styles.filterChipTextActive]}>
              Upcoming
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'past' && styles.filterChipActive]}
            onPress={() => setFilter('past')}
          >
            <Text style={[styles.filterChipText, filter === 'past' && styles.filterChipTextActive]}>
              Past
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'completed' && styles.filterChipActive]}
            onPress={() => setFilter('completed')}
          >
            <Text style={[styles.filterChipText, filter === 'completed' && styles.filterChipTextActive]}>
              Completed
            </Text>
          </TouchableOpacity>
          {availableSportTypes.map((sport) => (
            <TouchableOpacity
              key={sport}
              style={[styles.filterChip, sportFilter === sport && styles.filterChipActive]}
              onPress={() => setSportFilter(sportFilter === sport ? null : sport)}
            >
              <Text style={[styles.filterChipText, sportFilter === sport && styles.filterChipTextActive]}>
                {sport}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={filteredRuns}
        keyExtractor={(item) => item.id}
        renderItem={renderRunItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#ffffff" colors={['#ffffff']} progressBackgroundColor="#0a1a10" />}
        ListEmptyComponent={
          <EmptyState
            icon="time-outline"
            title={filter !== 'all' ? `No ${filter} runs` : 'No run history yet'}
            subtitle={
              filter !== 'all'
                ? `You don't have any ${filter} runs. Try changing your filter.`
                : 'Your run history will appear here once you start joining games. Get out there!'
            }
            action={filter === 'all' ? { label: 'Find a Run', icon: 'search-outline', onPress: () => router.push('/(tabs)') } : undefined}
          />
        }
      />
    </View>
  );
}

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
  filtersContainer: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  filtersScroll: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  filterChipActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  filterChipText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#fff',
  },
  listContent: {
    padding: 16,
  },
  runCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  runCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  runCardInfo: {
    flex: 1,
  },
  facilityName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  runMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  runFormat: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  shareButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  facilityThumbnail: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  runCardDetails: {
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
  },
  checkedInText: {
    color: '#34C759',
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
});
