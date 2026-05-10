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
import { fetchPendingReportCount } from '../../src/services/contentReports';
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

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
  const [pendingReports, setPendingReports] = useState(0);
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
      fetchPendingReportCount().then(setPendingReports);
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
    fetchPendingReportCount().then(setPendingReports);
  };

  if (adminLoading || !isAdmin || loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader
        title="Ops dashboard"
        subtitle={`${pendingReports} moderation ${pendingReports === 1 ? 'item' : 'items'} pending`}
        hideBack
      />

      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={AdminColors.accentStrong} colors={[AdminColors.accentStrong]} />}
      >
        {/* Statistics Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Operational overview</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Ionicons name="business" size={22} color={AdminColors.accentStrong} />
              <Text style={styles.statValue}>{stats.totalFacilities}</Text>
              <Text style={styles.statLabel}>Facilities managed</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="calendar" size={22} color={AdminColors.accentStrong} />
              <Text style={styles.statValue}>{stats.totalRuns}</Text>
              <Text style={styles.statLabel}>Scheduled runs</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="people" size={22} color={AdminColors.info} />
              <Text style={styles.statValue}>{stats.totalUsers}</Text>
              <Text style={styles.statLabel}>Users</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="checkmark-circle" size={22} color={AdminColors.success} />
              <Text style={styles.statValue}>{stats.totalParticipants}</Text>
              <Text style={styles.statLabel}>Participants</Text>
            </View>
          </View>
        </View>

        {/* Run Statistics */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Run pipeline</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Ionicons name="flash" size={20} color={AdminColors.success} />
              <Text style={styles.infoLabel}>Active Runs</Text>
              <Text style={styles.infoValue}>{stats.activeRuns}</Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="today" size={20} color={AdminColors.accentStrong} />
              <Text style={styles.infoLabel}>Today's Runs</Text>
              <Text style={styles.infoValue}>{stats.todayRuns}</Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="time" size={20} color={AdminColors.warning} />
              <Text style={styles.infoLabel}>Upcoming Runs</Text>
              <Text style={styles.infoValue}>{stats.upcomingRuns}</Text>
            </View>
            {stats.mostPopularFacility && (
              <View style={styles.infoRow}>
                <Ionicons name="star" size={20} color={AdminColors.accentStrong} />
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
          <Text style={styles.sectionTitle}>Staff actions</Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/reports')}
          >
            <Ionicons name="shield-outline" size={24} color={AdminColors.accentStrong} />
            <View style={styles.actionButtonTextWrap}>
              <Text style={styles.actionButtonText}>Review reports</Text>
              {pendingReports > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{pendingReports}</Text>
                </View>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/add-facility')}
          >
            <Ionicons name="add-circle" size={24} color={AdminColors.accentStrong} />
            <View style={styles.actionButtonTextWrap}>
              <Text style={styles.actionButtonText}>Register facility</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/add-run')}
          >
            <Ionicons name="calendar-outline" size={24} color={AdminColors.accentStrong} />
            <View style={styles.actionButtonTextWrap}>
              <Text style={styles.actionButtonText}>Schedule official run</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/facilities')}
          >
            <Ionicons name="list" size={24} color={AdminColors.accentStrong} />
            <View style={styles.actionButtonTextWrap}>
              <Text style={styles.actionButtonText}>Manage facilities</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/runs')}
          >
            <Ionicons name="calendar" size={24} color={AdminColors.info} />
            <View style={styles.actionButtonTextWrap}>
              <Text style={styles.actionButtonText}>Manage runs</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/admin/templates')}
          >
            <Ionicons name="repeat" size={24} color={AdminColors.accentStrong} />
            <View style={styles.actionButtonTextWrap}>
              <Text style={styles.actionButtonText}>Manage templates</Text>
            </View>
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
    backgroundColor: AdminColors.bg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: AdminColors.bg,
  },
  content: {
    flex: 1,
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: AdminColors.borderMuted,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: AdminColors.text,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: AdminColors.surface,
    padding: 16,
    borderRadius: AdminRadii.card,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: AdminColors.border,
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: AdminColors.text,
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: AdminColors.textMuted,
  },
  infoCard: {
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.card,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: AdminColors.border,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: {
    flex: 1,
    fontSize: 16,
    color: AdminColors.textSecondary,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '600',
    color: AdminColors.text,
    maxWidth: '50%',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.card,
    marginBottom: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  actionButtonTextWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: AdminColors.text,
  },
  badge: {
    backgroundColor: '#FF3B30',
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
});
