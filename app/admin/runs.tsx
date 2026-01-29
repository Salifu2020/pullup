import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Run, Facility } from '../../src/types';
import { getRunStatus, getRunStatusInfo } from '../../src/utils/runStatus';
import { shareRun } from '../../src/utils/shareRun';
import { WeatherBadge } from '../../src/components/WeatherBadge';

interface RunWithFacility extends Run {
  facility?: Facility;
}

export default function ManageRunsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [runs, setRuns] = useState<RunWithFacility[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'upcoming' | 'past' | 'cancelled'>('all');

  useEffect(() => {
    if (user) {
      checkAdmin();
      fetchRuns();
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchRuns();
    }
  }, [filter]);

  const checkAdmin = async () => {
    if (!user) return;
    try {
      const { data } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();
      setIsAdmin(!!data);
      if (!data) {
        Alert.alert('Access Denied', 'You must be an admin to access this page.');
        router.back();
      }
    } catch (error) {
      console.error('Error checking admin:', error);
      setIsAdmin(false);
    }
  };

  const fetchRuns = async () => {
    try {
      const now = new Date().toISOString();
      let query = supabase
        .from('runs')
        .select(
          `
          *,
          facility:facilities(id, name, sport_type, latitude, longitude, address, image_url, created_at),
          participants:run_participants(id)
        `
        )
        .order('created_at', { ascending: false });

      if (filter === 'active') {
        query = query.eq('status', 'active');
      } else if (filter === 'upcoming') {
        query = query.gte('start_time', now).neq('status', 'cancelled');
      } else if (filter === 'past') {
        query = query.lt('start_time', now);
      } else if (filter === 'cancelled') {
        query = query.eq('status', 'cancelled');
      }

      const { data, error } = await query;

      if (error) throw error;

      const transformedRuns: RunWithFacility[] =
        data?.map((run: any) => ({
          ...run,
          participants: run.participants || [],
        })) || [];

      setRuns(transformedRuns);
    } catch (error: any) {
      console.error('Error fetching runs:', error);
      Alert.alert('Error', 'Failed to load runs');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleCancel = (run: RunWithFacility) => {
    Alert.alert(
      'Cancel Run',
      `Are you sure you want to cancel this run? All participants will be notified.`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('runs')
                .update({ status: 'cancelled' })
                .eq('id', run.id);
              if (error) throw error;
              fetchRuns();
              Alert.alert('Success', 'Run cancelled');
            } catch (error: any) {
              console.error('Error cancelling run:', error);
              Alert.alert('Error', 'Failed to cancel run');
            }
          },
        },
      ]
    );
  };

  const handleDelete = (run: RunWithFacility) => {
    Alert.alert(
      'Delete Run',
      `Are you sure you want to permanently delete this run? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase.from('runs').delete().eq('id', run.id);
              if (error) throw error;
              fetchRuns();
              Alert.alert('Success', 'Run deleted');
            } catch (error: any) {
              console.error('Error deleting run:', error);
              Alert.alert('Error', 'Failed to delete run');
            }
          },
        },
      ]
    );
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchRuns();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const renderRun = ({ item }: { item: RunWithFacility }) => {
    const status = getRunStatus(item);
    const statusInfo = getRunStatusInfo(status);
    const playerCount = item.participants?.length || 0;
    const facilityName = item.facility?.name || 'Unknown Facility';

    return (
      <TouchableOpacity
        style={styles.runCard}
        onPress={() => router.push(`/run-details?runId=${item.id}`)}
      >
        <View style={styles.runHeader}>
          <View style={styles.runInfo}>
            <Text style={styles.facilityName}>{facilityName}</Text>
            <Text style={styles.runFormat}>{item.format}</Text>
            <Text style={styles.runTime}>{formatDate(item.start_time)}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Ionicons name={statusInfo.icon as any} size={14} color={statusInfo.color} />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
        </View>
        <View style={styles.runFooter}>
          <Text style={styles.playerCount}>
            {`${playerCount}/${item.max_players} players`}
          </Text>
          {item.facility ? (
            <WeatherBadge
              lat={item.facility.latitude}
              lon={item.facility.longitude}
              timeISO={item.start_time}
              size="sm"
              showPrecip
            />
          ) : null}
          <View style={styles.actions}>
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
              <Ionicons name="share-outline" size={18} color="#5ac8fa" />
            </TouchableOpacity>
            {status !== 'cancelled' && (
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => handleCancel(item)}
              >
                <Ionicons name="close-circle" size={18} color="#FF9500" />
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => handleDelete(item)}
            >
              <Ionicons name="trash-outline" size={18} color="#FF3B30" />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (!isAdmin) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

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
        <Text style={styles.headerTitle}>Manage Runs</Text>
        <TouchableOpacity
          onPress={() => router.push('/admin/add-run')}
          style={styles.addButton}
        >
          <Ionicons name="add" size={24} color="#007AFF" />
        </TouchableOpacity>
      </View>

      {/* Filters */}
      <View style={styles.filters}>
        {(['all', 'active', 'upcoming', 'past', 'cancelled'] as const).map((filterType) => (
          <TouchableOpacity
            key={filterType}
            style={[styles.filterButton, filter === filterType && styles.filterButtonActive]}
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

      {runs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No {filter === 'all' ? '' : filter} runs</Text>
        </View>
      ) : (
        <FlatList
          data={runs}
          renderItem={renderRun}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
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
    flex: 1,
  },
  addButton: {
    padding: 4,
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
    fontSize: 12,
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
  runHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  runInfo: {
    flex: 1,
  },
  facilityName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 4,
  },
  runFormat: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  runTime: {
    fontSize: 12,
    color: '#999',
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
  runFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  playerCount: {
    fontSize: 14,
    color: '#666',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  shareButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#eaf6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cancelButtonText: {
    fontSize: 14,
    color: '#FF9500',
  },
  deleteButton: {
    padding: 4,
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
