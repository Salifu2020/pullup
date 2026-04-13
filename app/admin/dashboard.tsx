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
import { ScreenHeader } from '../../src/components/ScreenHeader';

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
  const { user, isAdmin, adminLoading } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
      fetchStats();
    }
  }, [user]);

  // Redirect non-admins once admin check completes
  useEffect(() => {
    if (!adminLoading && !isAdmin) {
      Alert.alert('Access Denied', 'You must be an admin to access this page.');
      router.back();
    }
  }, [adminLoading, isAdmin]);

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

  if (adminLoading || !isAdmin || loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Admin Dashboard"
        rightElement={
          <TouchableOpacity
            onPress={() => router.replace('/(tabs)')}
            style={styles.switchModeButton}
            accessibilityLabel="Switch to user mode"
            accessibilityRole="button"
          >
            <Ionicons name="person-outline" size={20} color="#fff" />
            <Text style={styles.switchModeText}>User Mode</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#ffffff" colors={['#ffffff']} />}
      >
        {/* Statistics Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Ionicons name="location" size={24} color="#34C759" />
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
              <Ionicons name="today" size={20} color="#34C759" />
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
            <Ionicons name="add-circle" size={24} color="#34C759" />
            <Text style={styles.actionButtonText}>Add Facility</Text>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/add-run')}
          >
            <Ionicons name="calendar-outline" size={24} color="#34C759" />
            <Text style={styles.actionButtonText}>Create Run</Text>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/facilities')}
          >
            <Ionicons name="list" size={24} color="#FF9500" />
            <Text style={styles.actionButtonText}>Manage Facilities</Text>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/runs')}
          >
            <Ionicons name="calendar" size={24} color="#5AC8FA" />
            <Text style={styles.actionButtonText}>Manage Runs</Text>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/templates')}
          >
            <Ionicons name="repeat" size={24} color="#AF52DE" />
            <Text style={styles.actionButtonText}>Run Templates</Text>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
        </View>
      </ScrollView>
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
  switchModeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  switchModeText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#fff',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: 'rgba(255,255,255,0.06)',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
  },
  infoCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: {
    flex: 1,
    fontSize: 16,
    color: 'rgba(255,255,255,0.7)',
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    maxWidth: '50%',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    marginBottom: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  actionButtonText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});
