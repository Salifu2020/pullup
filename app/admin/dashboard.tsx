import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase } from '../../src/services/supabase';
import { Ionicons } from '@expo/vector-icons';

interface DashboardStats {
  totalFacilities: number;
  totalRuns: number;
  activeRuns: number;
  totalUsers: number;
  totalParticipants: number;
  todayRuns: number;
  upcomingRuns: number;
  mostPopularFacility: string | null;
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<DashboardStats>({
    totalFacilities: 0,
    totalRuns: 0,
    activeRuns: 0,
    totalUsers: 0,
    totalParticipants: 0,
    todayRuns: 0,
    upcomingRuns: 0,
    mostPopularFacility: null,
  });

  useEffect(() => {
    if (user) {
      checkAdmin();
      fetchStats();
    }
  }, [user]);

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

  const fetchStats = async () => {
    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const todayEnd = new Date(todayStart);
      todayEnd.setDate(todayEnd.getDate() + 1);

      // Fetch all stats in parallel
      const [
        facilitiesResult,
        runsResult,
        usersResult,
        participantsResult,
        todayRunsResult,
        upcomingRunsResult,
      ] = await Promise.all([
        supabase.from('facilities').select('id', { count: 'exact', head: true }),
        supabase.from('runs').select('id, status', { count: 'exact' }),
        supabase.from('users').select('id', { count: 'exact', head: true }),
        supabase.from('run_participants').select('id', { count: 'exact', head: true }),
        supabase
          .from('runs')
          .select('id', { count: 'exact', head: true })
          .gte('start_time', todayStart.toISOString())
          .lt('start_time', todayEnd.toISOString()),
        supabase
          .from('runs')
          .select('id', { count: 'exact', head: true })
          .gte('start_time', now.toISOString())
          .neq('status', 'cancelled'),
      ]);

      // Get most popular facility
      const { data: facilityStats } = await supabase
        .from('run_participants')
        .select('run:runs(facility_id, facility:facilities(name))')
        .limit(1000);

      const facilityCounts: Record<string, { count: number; name: string }> = {};
      facilityStats?.forEach((item: any) => {
        const facilityId = item.run?.facility_id;
        const facilityName = item.run?.facility?.name;
        if (facilityId && facilityName) {
          if (!facilityCounts[facilityId]) {
            facilityCounts[facilityId] = { count: 0, name: facilityName };
          }
          facilityCounts[facilityId].count++;
        }
      });

      const mostPopular = Object.values(facilityCounts).sort((a, b) => b.count - a.count)[0];

      const activeRuns = runsResult.data?.filter((r: any) => r.status === 'active').length || 0;

      setStats({
        totalFacilities: facilitiesResult.count || 0,
        totalRuns: runsResult.count || 0,
        activeRuns,
        totalUsers: usersResult.count || 0,
        totalParticipants: participantsResult.count || 0,
        todayRuns: todayRunsResult.count || 0,
        upcomingRuns: upcomingRunsResult.count || 0,
        mostPopularFacility: mostPopular?.name || null,
      });
    } catch (error: any) {
      console.error('Error fetching stats:', error);
      Alert.alert('Error', 'Failed to load dashboard statistics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchStats();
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
        <Text style={styles.headerTitle}>Admin Dashboard</Text>
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        {/* Statistics Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Ionicons name="location" size={24} color="#007AFF" />
              <Text style={styles.statValue}>{stats.totalFacilities}</Text>
              <Text style={styles.statLabel}>Facilities</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="calendar" size={24} color="#34C759" />
              <Text style={styles.statValue}>{stats.totalRuns}</Text>
              <Text style={styles.statLabel}>Total Runs</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="people" size={24} color="#FF9500" />
              <Text style={styles.statValue}>{stats.totalUsers}</Text>
              <Text style={styles.statLabel}>Users</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="checkmark-circle" size={24} color="#5AC8FA" />
              <Text style={styles.statValue}>{stats.totalParticipants}</Text>
              <Text style={styles.statLabel}>Participants</Text>
            </View>
          </View>
        </View>

        {/* Run Statistics */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Run Statistics</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Ionicons name="flash" size={20} color="#34C759" />
              <Text style={styles.infoLabel}>Active Runs</Text>
              <Text style={styles.infoValue}>{stats.activeRuns}</Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="today" size={20} color="#007AFF" />
              <Text style={styles.infoLabel}>Today's Runs</Text>
              <Text style={styles.infoValue}>{stats.todayRuns}</Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="time" size={20} color="#FF9500" />
              <Text style={styles.infoLabel}>Upcoming Runs</Text>
              <Text style={styles.infoValue}>{stats.upcomingRuns}</Text>
            </View>
            {stats.mostPopularFacility && (
              <View style={styles.infoRow}>
                <Ionicons name="star" size={20} color="#FFD700" />
                <Text style={styles.infoLabel}>Most Popular</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {stats.mostPopularFacility}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/add-facility')}
          >
            <Ionicons name="add-circle" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>Add Facility</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/add-run')}
          >
            <Ionicons name="calendar-outline" size={24} color="#34C759" />
            <Text style={styles.actionButtonText}>Create Run</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/facilities')}
          >
            <Ionicons name="list" size={24} color="#FF9500" />
            <Text style={styles.actionButtonText}>Manage Facilities</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/runs')}
          >
            <Ionicons name="calendar" size={24} color="#5AC8FA" />
            <Text style={styles.actionButtonText}>Manage Runs</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/templates')}
          >
            <Ionicons name="repeat" size={24} color="#AF52DE" />
            <Text style={styles.actionButtonText}>Run Templates</Text>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
        </View>
      </ScrollView>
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
  content: {
    flex: 1,
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#000',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8f8f8',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#000',
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  infoCard: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: {
    flex: 1,
    fontSize: 16,
    color: '#666',
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    maxWidth: '50%',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    marginBottom: 12,
    gap: 12,
  },
  actionButtonText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
});
