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
import { AdminScreenHeader } from '../../src/components/admin/AdminScreenHeader';
import { AdminColors, AdminRadii } from '../../src/styles/adminTheme';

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
      'Staff delete template',
      `You are deleting "${templateName}" as staff. Existing runs stay live, but new runs will stop generating.`,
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
    const nextActive = !template.active;
    Alert.alert(
      nextActive ? 'Activate template?' : 'Pause template?',
      `You are ${nextActive ? 'activating' : 'pausing'} "${template.name}" as staff.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextActive ? 'Activate' : 'Pause',
          onPress: async () => {
            mediumHaptic();
            try {
              await supabase
                .from('run_templates')
                .update({ active: nextActive })
                .eq('id', template.id);
              successHaptic();
              fetchTemplates();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to update template');
            }
          },
        },
      ]
    );
  };

  const handleCancelSeries = async (templateId: string, templateName: string) => {
    Alert.alert(
      'Staff cancel series',
      `You are cancelling all future runs from "${templateName}". The template will be paused and upcoming generated runs will be cancelled.`,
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

  const generateRuns = async () => {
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

  const handleGenerateRuns = async () => {
    Alert.alert(
      'Generate scheduled runs?',
      'You are generating official runs from active templates as staff.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Generate', onPress: generateRuns },
      ]
    );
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
        <ActivityIndicator size="large" color={AdminColors.accentStrong} />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.container}>
        <AdminScreenHeader title="Template management" />
        <View style={styles.center}>
          <Text style={styles.notAllowed}>Admin access required.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AdminScreenHeader
        title="Template management"
        subtitle={`${templates.length} recurring ${templates.length === 1 ? 'template' : 'templates'}`}
        actions={[{ icon: 'add', label: 'Template', onPress: () => router.push('/admin/add-template') }]}
      />

      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#ffffff" colors={['#ffffff']} />}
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
              <Text style={styles.generateButtonText}>Generate scheduled runs</Text>
            </>
          )}
        </TouchableOpacity>

        {templates.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="calendar-outline" size={64} color={AdminColors.textFaint} />
            <Text style={styles.emptyText}>No templates yet</Text>
            <Text style={styles.emptySubtext}>Recurring run rules will appear here.</Text>
            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/admin/add-template')}
            >
              <Text style={styles.createButtonText}>Create template</Text>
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
                        <Ionicons name="checkmark-circle" size={12} color={AdminColors.success} />
                        <Text style={styles.activeBadgeText}>Active</Text>
                      </View>
                    ) : (
                      <View style={styles.inactiveBadge}>
                        <Ionicons name="close-circle" size={12} color={AdminColors.textFaint} />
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
                    color={template.active ? AdminColors.warning : AdminColors.accentStrong}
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
                  <Ionicons name="pencil" size={18} color={AdminColors.accentStrong} />
                  <Text style={styles.actionButtonText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.cancelButton]}
                  onPress={() => handleCancelSeries(template.id, template.name)}
                >
                  <Ionicons name="stop-circle" size={18} color={AdminColors.warning} />
                  <Text style={[styles.actionButtonText, styles.cancelButtonText]}>Cancel Series</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.deleteButton]}
                  onPress={() => handleDelete(template.id, template.name)}
                >
                  <Ionicons name="trash" size={18} color={AdminColors.danger} />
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
    backgroundColor: AdminColors.bg,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: AdminColors.bg,
  },
  content: {
    flex: 1,
  },
  generateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AdminColors.accent,
    margin: 16,
    padding: 14,
    borderRadius: AdminRadii.control,
    gap: 8,
  },
  generateButtonText: {
    color: AdminColors.text,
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
    color: AdminColors.text,
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    color: AdminColors.textMuted,
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  createButton: {
    backgroundColor: AdminColors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: AdminRadii.control,
    marginTop: 24,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  templateCard: {
    backgroundColor: AdminColors.surface,
    margin: 12,
    marginBottom: 0,
    padding: 12,
    borderRadius: AdminRadii.card,
    borderWidth: 1,
    borderColor: AdminColors.borderMuted,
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
    color: AdminColors.text,
    fontSize: 16,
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
    backgroundColor: 'rgba(52,199,89,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  activeBadgeText: {
    color: AdminColors.success,
    fontSize: 12,
    fontWeight: '600',
  },
  inactiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  inactiveBadgeText: {
    color: AdminColors.textFaint,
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
    color: AdminColors.textSecondary,
    fontSize: 14,
  },
  templateActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: AdminColors.borderMuted,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: AdminRadii.control,
    backgroundColor: AdminColors.accentSoft,
    gap: 6,
  },
  actionButtonText: {
    color: AdminColors.accentStrong,
    fontSize: 14,
    fontWeight: '600',
  },
  cancelButton: {
    backgroundColor: 'rgba(255,149,0,0.16)',
  },
  cancelButtonText: {
    color: AdminColors.warning,
  },
  deleteButton: {
    backgroundColor: 'rgba(255,59,48,0.16)',
  },
  deleteButtonText: {
    color: AdminColors.danger,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notAllowed: {
    color: AdminColors.textMuted,
    fontSize: 16,
  },
});
