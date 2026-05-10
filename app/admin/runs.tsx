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
import { Colors, FontSize, FontWeight } from '../../src/styles/typography';
import { mediumHaptic } from '../../src/utils/haptics';
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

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
    const facilityName = run.facility?.name || 'this run';
    Alert.alert(
      'Staff cancel run',
      `You are cancelling ${facilityName} as staff. Participants will be notified.`,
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
    const facilityName = run.facility?.name || 'this run';
    Alert.alert(
      'Staff delete run',
      `You are permanently deleting ${facilityName}. This removes the run record and cannot be undone.`,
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
        activeOpacity={0.7}
      >
        <View style={styles.runHeader}>
          <View style={styles.runInfo}>
            <Text style={styles.facilityName}>{facilityName}</Text>
            <Text style={styles.runFormat}>{item.format}</Text>
            <Text style={styles.runTime}>{formatDate(item.start_time)}</Text>
            <Text style={styles.runId}>ID {item.id.slice(0, 8)}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20', borderColor: statusInfo.color + '55' }]}>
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
              <Ionicons name="share-outline" size={18} color={Colors.info} />
            </TouchableOpacity>
            {status !== 'cancelled' && (
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => handleCancel(item)}
              >
                <Ionicons name="close-circle" size={18} color={Colors.warning} />
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => handleDelete(item)}
            >
              <Ionicons name="trash-outline" size={18} color={Colors.error} />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (!isAdmin || loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader
        title="Run management"
        subtitle={`${runs.length} visible ${runs.length === 1 ? 'run' : 'runs'}`}
        actions={[{ icon: 'add', label: 'Schedule', onPress: () => router.push('/admin/add-run') }]}
      />

      <View style={styles.opsSummary}>
        <View style={styles.opsCell}>
          <Text style={styles.opsLabel}>Active</Text>
          <Text style={styles.opsValue}>{runs.filter((run) => run.status === 'active').length}</Text>
        </View>
        <View style={styles.opsCell}>
          <Text style={styles.opsLabel}>Upcoming</Text>
          <Text style={styles.opsValue}>{runs.filter((run) => getRunStatus(run) === 'upcoming').length}</Text>
        </View>
        <View style={styles.opsCell}>
          <Text style={styles.opsLabel}>Cancelled</Text>
          <Text style={styles.opsValue}>{runs.filter((run) => getRunStatus(run) === 'cancelled').length}</Text>
        </View>
      </View>

      {/* Filters */}
      <View style={styles.filters}>
        {(['all', 'active', 'upcoming', 'past', 'cancelled'] as const).map((filterType) => (
          <TouchableOpacity
            key={filterType}
            style={[styles.filterButton, filter === filterType && styles.filterButtonActive]}
            onPress={() => { mediumHaptic(); setFilter(filterType); }}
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
          <Ionicons name="calendar-outline" size={64} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No {filter === 'all' ? '' : filter} runs</Text>
        </View>
      ) : (
        <FlatList
          data={runs}
          renderItem={renderRun}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#ffffff" colors={['#ffffff']} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AdminColors.bg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: AdminColors.bg,
  },
  opsSummary: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  opsCell: {
    flex: 1,
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  opsLabel: {
    color: AdminColors.textFaint,
    fontSize: 10,
    fontWeight: FontWeight.extraBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  opsValue: {
    color: AdminColors.text,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.extraBold,
    marginTop: 2,
  },
  filters: {
    flexDirection: 'row',
    padding: 12,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: AdminColors.borderMuted,
  },
  filterButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.surfaceMuted,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  filterButtonActive: {
    backgroundColor: AdminColors.accentSoft,
    borderColor: AdminColors.border,
  },
  filterText: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textMuted,
  },
  filterTextActive: {
    color: AdminColors.accentStrong,
    fontWeight: FontWeight.bold,
  },
  list: {
    padding: 12,
    paddingBottom: 28,
  },
  runCard: {
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.card,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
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
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: AdminColors.text,
    marginBottom: 4,
  },
  runFormat: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textSecondary,
    marginBottom: 2,
  },
  runTime: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textMuted,
  },
  runId: {
    fontSize: FontSize.nano,
    fontWeight: FontWeight.bold,
    color: AdminColors.textFaint,
    marginTop: 3,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: AdminRadii.control,
    gap: 4,
    borderWidth: 1,
  },
  statusText: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
  },
  runFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: AdminColors.borderMuted,
  },
  playerCount: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textSecondary,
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
    backgroundColor: 'rgba(90,200,250,0.12)',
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
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.warning,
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
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: AdminColors.textMuted,
    marginTop: 16,
  },
});
