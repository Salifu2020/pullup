import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import { 
  getCurrentGuidelines, 
  acknowledgeGuidelines,
  hasUserAcknowledgedCurrentGuidelines,
} from '../src/services/communityGuidelines';
import { CommunityGuideline, GuidelineSection } from '../src/types';
import { successHaptic, mediumHaptic } from '../src/utils/haptics';

export default function CommunityGuidelinesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ requireAcknowledgment?: string }>();
  const requireAcknowledgment = params.requireAcknowledgment === 'true';
  
  const [guidelines, setGuidelines] = useState<CommunityGuideline | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [hasAcknowledged, setHasAcknowledged] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<number>>(new Set());

  const fetchGuidelines = useCallback(async () => {
    try {
      const data = await getCurrentGuidelines();
      setGuidelines(data);
      
      // Check if user has already acknowledged
      if (user && data) {
        const acknowledged = await hasUserAcknowledgedCurrentGuidelines(user.id);
        setHasAcknowledged(acknowledged);
      }
    } catch (error: any) {
      console.error('Error fetching guidelines:', error);
      Alert.alert('Error', 'Failed to load community guidelines');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchGuidelines();
  }, [fetchGuidelines]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchGuidelines();
  };

  const handleAcknowledge = async () => {
    if (!user || !guidelines) return;
    
    setAcknowledging(true);
    try {
      await acknowledgeGuidelines(user.id, guidelines.id, guidelines.version);
      setHasAcknowledged(true);
      successHaptic();
      
      if (requireAcknowledgment) {
        Alert.alert(
          'Thank You!',
          'You have agreed to our community guidelines. Welcome to PullUp!',
          [{ text: 'Get Started', onPress: () => router.back() }]
        );
      } else {
        Alert.alert('Acknowledged', 'Thank you for reviewing our community guidelines.');
      }
    } catch (error: any) {
      console.error('Error acknowledging guidelines:', error);
      Alert.alert('Error', 'Failed to record acknowledgment. Please try again.');
    } finally {
      setAcknowledging(false);
    }
  };

  const toggleSection = (index: number) => {
    mediumHaptic();
    setExpandedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  const expandAllSections = () => {
    if (!guidelines) return;
    mediumHaptic();
    if (expandedSections.size === guidelines.content.length) {
      setExpandedSections(new Set());
    } else {
      setExpandedSections(new Set(guidelines.content.map((_, i) => i)));
    }
  };

  const getIconName = (iconName: string): keyof typeof Ionicons.glyphMap => {
    const iconMap: Record<string, keyof typeof Ionicons.glyphMap> = {
      'people': 'people',
      'checkmark-circle': 'checkmark-circle',
      'trophy': 'trophy',
      'shield-checkmark': 'shield-checkmark',
      'location': 'location',
      'heart': 'heart',
      'warning': 'warning',
    };
    return iconMap[iconName] || 'document-text';
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#007AFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Community Guidelines</Text>
          <View style={styles.backButton} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      </View>
    );
  }

  if (!guidelines) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#007AFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Community Guidelines</Text>
          <View style={styles.backButton} />
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={64} color="#999" />
          <Text style={styles.emptyText}>No guidelines available</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {!requireAcknowledgment && (
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#007AFF" />
          </TouchableOpacity>
        )}
        {requireAcknowledgment && <View style={styles.backButton} />}
        <Text style={styles.headerTitle}>Community Guidelines</Text>
        <TouchableOpacity style={styles.backButton} onPress={expandAllSections}>
          <Ionicons 
            name={expandedSections.size === guidelines.content.length ? 'contract' : 'expand'} 
            size={22} 
            color="#007AFF" 
          />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Title and Summary */}
        <View style={styles.titleSection}>
          <View style={styles.titleIconContainer}>
            <Ionicons name="shield-checkmark" size={32} color="#007AFF" />
          </View>
          <Text style={styles.title}>{guidelines.title}</Text>
          {guidelines.summary && (
            <Text style={styles.summary}>{guidelines.summary}</Text>
          )}
          <View style={styles.versionBadge}>
            <Text style={styles.versionText}>Version {guidelines.version}</Text>
          </View>
        </View>

        {/* Guidelines Sections */}
        {guidelines.content.map((section: GuidelineSection, index: number) => {
          const isExpanded = expandedSections.has(index);
          return (
            <TouchableOpacity 
              key={index} 
              style={styles.sectionCard}
              onPress={() => toggleSection(index)}
              activeOpacity={0.7}
            >
              <View style={styles.sectionHeader}>
                <View style={[
                  styles.sectionIconContainer,
                  section.title === 'Zero Tolerance' && styles.warningIconContainer
                ]}>
                  <Ionicons 
                    name={getIconName(section.icon)} 
                    size={24} 
                    color={section.title === 'Zero Tolerance' ? '#FF3B30' : '#007AFF'} 
                  />
                </View>
                <View style={styles.sectionTitleContainer}>
                  <Text style={[
                    styles.sectionTitle,
                    section.title === 'Zero Tolerance' && styles.warningTitle
                  ]}>
                    {section.title}
                  </Text>
                </View>
                <Ionicons 
                  name={isExpanded ? 'chevron-up' : 'chevron-down'} 
                  size={20} 
                  color="#999" 
                />
              </View>
              
              {isExpanded && (
                <View style={styles.sectionContent}>
                  <Text style={styles.sectionDescription}>{section.content}</Text>
                  {section.items && section.items.length > 0 && (
                    <View style={styles.itemsList}>
                      {section.items.map((item, itemIndex) => (
                        <View key={itemIndex} style={styles.itemRow}>
                          <Ionicons 
                            name={section.title === 'Zero Tolerance' ? 'close-circle' : 'checkmark-circle'} 
                            size={18} 
                            color={section.title === 'Zero Tolerance' ? '#FF3B30' : '#34C759'} 
                          />
                          <Text style={styles.itemText}>{item}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        })}

        {/* Effective Date */}
        <View style={styles.effectiveDate}>
          <Ionicons name="calendar-outline" size={16} color="#999" />
          <Text style={styles.effectiveDateText}>
            Effective: {new Date(guidelines.effective_date).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </Text>
        </View>

        {/* Acknowledgment Status / Button */}
        {user && (
          <View style={styles.acknowledgmentSection}>
            {hasAcknowledged ? (
              <View style={styles.acknowledgedBadge}>
                <Ionicons name="checkmark-circle" size={24} color="#34C759" />
                <Text style={styles.acknowledgedText}>
                  You have agreed to these guidelines
                </Text>
              </View>
            ) : (
              <View style={styles.acknowledgeContainer}>
                <Text style={styles.acknowledgePrompt}>
                  By using PullUp, you agree to follow these community guidelines.
                </Text>
                <TouchableOpacity
                  style={[styles.acknowledgeButton, acknowledging && styles.acknowledgeButtonDisabled]}
                  onPress={handleAcknowledge}
                  disabled={acknowledging}
                >
                  {acknowledging ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={20} color="#fff" />
                      <Text style={styles.acknowledgeButtonText}>I Agree</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Contact */}
        <View style={styles.contactSection}>
          <Text style={styles.contactTitle}>Questions or Concerns?</Text>
          <Text style={styles.contactText}>
            If you have questions about these guidelines or need to report a violation, 
            please contact our support team.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 24,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  titleIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E5F1FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
    textAlign: 'center',
    marginBottom: 12,
  },
  summary: {
    fontSize: 15,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },
  versionBadge: {
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  versionText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  sectionIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E5F1FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  warningIconContainer: {
    backgroundColor: '#FFEBEE',
  },
  sectionTitleContainer: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  warningTitle: {
    color: '#FF3B30',
  },
  sectionContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 0,
  },
  sectionDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 21,
    marginBottom: 12,
  },
  itemsList: {
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  itemText: {
    flex: 1,
    fontSize: 14,
    color: '#444',
    lineHeight: 20,
  },
  effectiveDate: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    marginBottom: 24,
  },
  effectiveDateText: {
    fontSize: 13,
    color: '#999',
  },
  acknowledgmentSection: {
    marginBottom: 24,
  },
  acknowledgedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8F5E9',
    padding: 16,
    borderRadius: 12,
  },
  acknowledgedText: {
    fontSize: 15,
    color: '#34C759',
    fontWeight: '500',
  },
  acknowledgeContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  acknowledgePrompt: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 16,
  },
  acknowledgeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: '100%',
  },
  acknowledgeButtonDisabled: {
    opacity: 0.7,
  },
  acknowledgeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  contactSection: {
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  contactTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  contactText: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    lineHeight: 19,
  },
});
