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
import { Facility } from '../../src/types';
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

export default function ManageFacilitiesScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (user) {
      checkAdmin();
      fetchFacilities();

      // Subscribe to real-time changes
      const subscription = supabase
        .channel('facilities_admin_changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'facilities',
          },
          () => {
            fetchFacilities();
          }
        )
        .subscribe();

      return () => {
        subscription.unsubscribe();
      };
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

  const fetchFacilities = async () => {
    try {
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setFacilities((data || []) as Facility[]);
    } catch (error: any) {
      console.error('Error fetching facilities:', error);
      Alert.alert('Error', 'Failed to load facilities');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleDelete = (facility: Facility) => {
    Alert.alert(
      'Staff delete facility',
      `You are deleting "${facility.name}" as staff. This also removes associated runs and cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error, data } = await supabase
                .from('facilities')
                .delete()
                .eq('id', facility.id)
                .select();
              
              if (error) {
                console.error('Delete error:', error);
                Alert.alert('Error', error.message || 'Failed to delete facility. You may not have permission.');
                return;
              }
              
              // Remove from local state immediately for better UX
              setFacilities((prev) => prev.filter((f) => f.id !== facility.id));
              
              // Refresh to ensure consistency
              await fetchFacilities();
              
              Alert.alert('Success', 'Facility deleted');
            } catch (error: any) {
              console.error('Error deleting facility:', error);
              Alert.alert('Error', error.message || 'Failed to delete facility');
            }
          },
        },
      ]
    );
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchFacilities();
  };

  const formatSport = (sport?: string | null) => {
    if (!sport) return 'Unspecified';
    return sport.charAt(0).toUpperCase() + sport.slice(1);
  };

  const renderFacility = ({ item }: { item: Facility }) => (
    <TouchableOpacity
      style={styles.facilityRow}
      onPress={() => router.push({ pathname: '/facility/[facilityId]', params: { facilityId: item.id } })}
      activeOpacity={0.82}
    >
      <View style={styles.facilityMain}>
        <Text style={styles.facilityName} numberOfLines={1}>{item.name}</Text>
        <View style={styles.facilityMetaRow}>
          <Text style={styles.facilityPill}>{formatSport(item.sport_type)}</Text>
          <Text style={styles.facilityId}>ID {item.id.slice(0, 8)}</Text>
        </View>
        <Text style={styles.facilityAddress} numberOfLines={1}>
          {item.address || 'No address on file'}
        </Text>
      </View>
      <View style={styles.rowActions}>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => router.push({ pathname: '/admin/add-facility', params: { facilityId: item.id } })}
            accessibilityLabel={`Edit ${item.name}`}
            accessibilityRole="button"
          >
            <Ionicons name="create-outline" size={20} color={AdminColors.accentStrong} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item)}>
            <Ionicons name="trash-outline" size={20} color={AdminColors.danger} />
          </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  if (!isAdmin) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader
        title="Facility management"
        subtitle={`${facilities.length} registered ${facilities.length === 1 ? 'facility' : 'facilities'}`}
        actions={[{ icon: 'add', label: 'Register', onPress: () => router.push('/admin/add-facility') }]}
      />

      {facilities.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="business-outline" size={64} color={AdminColors.textFaint} />
          <Text style={styles.emptyText}>No facilities yet</Text>
          <TouchableOpacity
            style={styles.addFirstButton}
            onPress={() => router.push('/admin/add-facility')}
          >
            <Text style={styles.addFirstButtonText}>Register first facility</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={facilities}
          renderItem={renderFacility}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.opsStrip}>
              <Text style={styles.opsStripLabel}>Facility ops</Text>
              <Text style={styles.opsStripValue}>{facilities.length} records</Text>
            </View>
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={AdminColors.accentStrong} colors={[AdminColors.accentStrong]} />}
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
  list: {
    padding: 16,
    paddingBottom: 28,
  },
  opsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: AdminColors.surface,
    borderRadius: AdminRadii.control,
    borderWidth: 1,
    borderColor: AdminColors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  opsStripLabel: {
    color: AdminColors.accentStrong,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  opsStripValue: {
    color: AdminColors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  facilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
    borderRadius: AdminRadii.card,
    backgroundColor: AdminColors.surface,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
  },
  facilityMain: {
    flex: 1,
    minWidth: 0,
  },
  facilityName: {
    color: AdminColors.text,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 6,
  },
  facilityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 5,
  },
  facilityPill: {
    color: AdminColors.accentStrong,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    backgroundColor: AdminColors.accentSoft,
    borderRadius: AdminRadii.chip,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  facilityId: {
    color: AdminColors.textFaint,
    fontSize: 11,
    fontWeight: '700',
  },
  facilityAddress: {
    color: AdminColors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  rowActions: {
    flexDirection: 'row',
    gap: 6,
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: AdminColors.border,
  },
  deleteButton: {
    width: 36,
    height: 36,
    borderRadius: AdminRadii.control,
    backgroundColor: 'rgba(255,59,48,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,59,48,0.28)',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    color: AdminColors.textMuted,
    marginTop: 16,
    marginBottom: 24,
  },
  addFirstButton: {
    backgroundColor: AdminColors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: AdminRadii.control,
  },
  addFirstButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
