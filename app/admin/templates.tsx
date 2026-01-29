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
import { RunTemplate } from '../../src/types';
import { getRunTemplates, deleteRunTemplate, generateRunsFromTemplates, cancelTemplateSeries } from '../../src/services/runTemplates';
import { mediumHaptic, successHaptic } from '../../src/utils/haptics';

export default function TemplatesScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [templates, setTemplates] = useState<RunTemplate[]>([]);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (user) {
      checkAdmin();
      fetchTemplates();
    }
  }, [user]);

  const checkAdmin = async () => {
    try {
      const { data } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', user!.id)
        .maybeSingle();
      setIsAdmin(!!data);
    } catch {
      setIsAdmin(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const data = await getRunTemplates();
      setTemplates(data);
    } catch (error: any) {
      console.error('Error fetching templates:', error);
      Alert.alert('Error', 'Failed to load templates');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchTemplates();
  };

  const handleDelete = async (templateId: string, templateName: string) => {
    Alert.alert(
      'Delete Template',
      `Are you sure you want to delete "${templateName}"? This will not delete existing runs, but will stop generating new ones.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            mediumHaptic();
            try {
              await deleteRunTemplate(templateId);
              successHaptic();
              fetchTemplates();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to delete template');
            }
          },
        },
      ]
    );
  };

  const handleToggleActive = async (template: RunTemplate) => {
    mediumHaptic();
    try {
      await supabase
        .from('run_templates')
        .update({ active: !template.active })
        .eq('id', template.id);
      successHaptic();
      fetchTemplates();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to update template');
    }
  };

  const handleCancelSeries = async (templateId: string, templateName: string) => {
    Alert.alert(
      'Cancel Series',
      `Cancel all future runs from "${templateName}"? This will deactivate the template and cancel all upcoming runs.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Cancel Series',
          style: 'destructive',
          onPress: async () => {
            mediumHaptic();
            try {
              await cancelTemplateSeries(templateId);
              successHaptic();
              Alert.alert('Success', 'Template series cancelled');
              fetchTemplates();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to cancel series');
            }
          },
        },
      ]
    );
  };

  const handleGenerateRuns = async () => {
    setGenerating(true);
    mediumHaptic();
    try {
      const count = await generateRunsFromTemplates();
      successHaptic();
      Alert.alert('Success', `Generated ${count} new runs from templates`);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to generate runs');
    } finally {
      setGenerating(false);
    }
  };

  const getRecurrenceLabel = (template: RunTemplate): string => {
    switch (template.recurrence_type) {
      case 'daily':
        return 'Daily';
      case 'weekly':
        if (template.recurrence_days && template.recurrence_days.length > 0) {
          const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
          const days = template.recurrence_days.map((d) => dayNames[d]).join(', ');
          return `Weekly (${days})`;
        }
        return 'Weekly';
      case 'monthly':
        return `Monthly (Day ${template.recurrence_day_of_month})`;
      default:
        return 'Unknown';
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Run Templates</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.center}>
          <Text style={styles.notAllowed}>Admin access required.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Run Templates</Text>
        <TouchableOpacity
          onPress={() => router.push('/admin/add-template')}
          style={styles.addButton}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        <TouchableOpacity
          style={styles.generateButton}
          onPress={handleGenerateRuns}
          disabled={generating}
        >
          {generating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="refresh" size={20} color="#fff" />
              <Text style={styles.generateButtonText}>Generate Runs from Templates</Text>
            </>
          )}
        </TouchableOpacity>

        {templates.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="calendar-outline" size={64} color="rgba(255,255,255,0.3)" />
            <Text style={styles.emptyText}>No templates yet</Text>
            <Text style={styles.emptySubtext}>Create a template to generate recurring runs</Text>
            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/admin/add-template')}
            >
              <Text style={styles.createButtonText}>Create Template</Text>
            </TouchableOpacity>
          </View>
        ) : (
          templates.map((template) => (
            <View key={template.id} style={styles.templateCard}>
              <View style={styles.templateHeader}>
                <View style={styles.templateInfo}>
                  <Text style={styles.templateName}>{template.name}</Text>
                  <View style={styles.templateBadges}>
                    {template.active ? (
                      <View style={styles.activeBadge}>
                        <Ionicons name="checkmark-circle" size={12} color="#34C759" />
                        <Text style={styles.activeBadgeText}>Active</Text>
                      </View>
                    ) : (
                      <View style={styles.inactiveBadge}>
                        <Ionicons name="close-circle" size={12} color="#999" />
                        <Text style={styles.inactiveBadgeText}>Inactive</Text>
                      </View>
                    )}
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => handleToggleActive(template)}
                  style={styles.toggleButton}
                >
                  <Ionicons
                    name={template.active ? 'pause-circle' : 'play-circle'}
                    size={24}
                    color={template.active ? '#FF9500' : '#34C759'}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.templateDetails}>
                <View style={styles.detailRow}>
                  <Ionicons name="location" size={16} color="#5ac8fa" />
                  <Text style={styles.detailText}>{template.facility?.name || 'Unknown'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="people" size={16} color="#5ac8fa" />
                  <Text style={styles.detailText}>
                    {`${template.format} • ${template.max_players} players`}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="time" size={16} color="#5ac8fa" />
                  <Text style={styles.detailText}>
                    {new Date(`2000-01-01T${template.start_time}`).toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    })}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="repeat" size={16} color="#5ac8fa" />
                  <Text style={styles.detailText}>{getRecurrenceLabel(template)}</Text>
                </View>
              </View>

              <View style={styles.templateActions}>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => router.push({ pathname: '/admin/add-template', params: { templateId: template.id } })}
                >
                  <Ionicons name="pencil" size={18} color="#007AFF" />
                  <Text style={styles.actionButtonText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.cancelButton]}
                  onPress={() => handleCancelSeries(template.id, template.name)}
                >
                  <Ionicons name="stop-circle" size={18} color="#FF9500" />
                  <Text style={[styles.actionButtonText, styles.cancelButtonText]}>Cancel Series</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.deleteButton]}
                  onPress={() => handleDelete(template.id, template.name)}
                >
                  <Ionicons name="trash" size={18} color="#FF3B30" />
                  <Text style={[styles.actionButtonText, styles.deleteButtonText]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0b1220',
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0b1220',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 54,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backButton: {
    padding: 8,
    width: 40,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  addButton: {
    padding: 8,
    width: 40,
    alignItems: 'flex-end',
  },
  content: {
    flex: 1,
  },
  generateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  generateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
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
  createButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 24,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  templateCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    margin: 16,
    marginBottom: 0,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  templateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  templateInfo: {
    flex: 1,
  },
  templateName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  templateBadges: {
    flexDirection: 'row',
    gap: 8,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#34C75920',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  activeBadgeText: {
    color: '#34C759',
    fontSize: 12,
    fontWeight: '600',
  },
  inactiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  inactiveBadgeText: {
    color: '#999',
    fontSize: 12,
    fontWeight: '600',
  },
  toggleButton: {
    padding: 4,
  },
  templateDetails: {
    gap: 8,
    marginBottom: 12,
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
  templateActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
    gap: 6,
  },
  actionButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
  },
  cancelButton: {
    backgroundColor: 'rgba(255,149,0,0.2)',
  },
  cancelButtonText: {
    color: '#FF9500',
  },
  deleteButton: {
    backgroundColor: 'rgba(255,59,48,0.2)',
  },
  deleteButtonText: {
    color: '#FF3B30',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notAllowed: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 16,
  },
});
