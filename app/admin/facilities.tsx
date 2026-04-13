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
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { FacilityCard } from '../../src/components/FacilityCard';
import { Facility } from '../../src/types';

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
      'Delete Facility',
      `Are you sure you want to delete "${facility.name}"? This will also delete all associated runs.`,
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

  const renderFacility = ({ item }: { item: Facility }) => (
    <FacilityCard
      facility={item}
      variant="compact"
      onPress={() => router.push({ pathname: '/facility/[facilityId]', params: { facilityId: item.id } })}
      renderActions={() => (
        <>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => router.push({ pathname: '/admin/add-facility', params: { facilityId: item.id } })}
          >
            <Ionicons name="create-outline" size={20} color="#34C759" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item)}>
            <Ionicons name="trash-outline" size={20} color="#FF3B30" />
          </TouchableOpacity>
        </>
      )}
    />
  );

  if (!isAdmin) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Manage Facilities"
        actions={[{ icon: 'add', onPress: () => router.push('/admin/add-facility'), color: '#34C759' }]}
      />

      {facilities.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="location-outline" size={64} color="rgba(255,255,255,0.3)" />
          <Text style={styles.emptyText}>No facilities yet</Text>
          <TouchableOpacity
            style={styles.addFirstButton}
            onPress={() => router.push('/admin/add-facility')}
          >
            <Text style={styles.addFirstButtonText}>Add First Facility</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={facilities}
          renderItem={renderFacility}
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
    backgroundColor: '#0a1a10',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a1a10',
  },
  list: {
    padding: 16,
  },
  editButton: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 16,
    marginBottom: 24,
  },
  addFirstButton: {
    backgroundColor: '#34C759',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  addFirstButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
