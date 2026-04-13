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
  Linking,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useAuth } from '../src/contexts/AuthContext';
import { 
  getCurrentGuidelines, 
  acknowledgeGuidelines,
  hasUserAcknowledgedCurrentGuidelines,
} from '../src/services/communityGuidelines';
import { CommunityGuideline, GuidelineSection } from '../src/types';
import { successHaptic, mediumHaptic } from '../src/utils/haptics';
import { Colors, FontSize, FontWeight } from '../src/styles/typography';
import { CONTACT } from '../src/constants/contact';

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
        <ScreenHeader title="Community Guidelines" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.accent} />
        </View>
      </View>
    );
  }

  if (!guidelines) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Community Guidelines" />
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={64} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No guidelines available</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Community Guidelines"
        hideBack={requireAcknowledgment}
        actions={[{
          icon: expandedSections.size === guidelines.content.length ? 'contract' : 'expand',
          onPress: expandAllSections,
          color: Colors.accent,
        }]}
      />

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} />
        }
      >
        {/* Title and Summary */}
        <View style={styles.titleSection}>
          <View style={styles.titleIconContainer}>
            <Ionicons name="shield-checkmark" size={32} color={Colors.accent} />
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
          const isWarning = section.title === 'Zero Tolerance';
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
                  isWarning && styles.warningIconContainer
                ]}>
                  <Ionicons 
                    name={getIconName(section.icon)} 
                    size={24} 
                    color={isWarning ? Colors.error : Colors.accent} 
                  />
                </View>
                <View style={styles.sectionTitleContainer}>
                  <Text style={[
                    styles.sectionTitle,
                    isWarning && styles.warningTitle
                  ]}>
                    {section.title}
                  </Text>
                </View>
                <Ionicons 
                  name={isExpanded ? 'chevron-up' : 'chevron-down'} 
                  size={20} 
                  color={Colors.textMuted} 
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
                            name={isWarning ? 'close-circle' : 'checkmark-circle'} 
                            size={18} 
                            color={isWarning ? Colors.error : Colors.accent} 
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
          <Ionicons name="calendar-outline" size={16} color={Colors.textMuted} />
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
                <Ionicons name="checkmark-circle" size={24} color={Colors.accent} />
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
          <TouchableOpacity
            style={styles.contactButton}
            onPress={() => Linking.openURL(CONTACT.mailto)}
          >
            <Ionicons name="mail-outline" size={18} color="#fff" />
            <Text style={styles.contactButtonText}>{CONTACT.email}</Text>
          </TouchableOpacity>
          <View style={styles.socialLinks}>
            {Object.values(CONTACT.social).map((s) => (
              <TouchableOpacity
                key={s.label}
                style={styles.socialLink}
                onPress={() => Linking.openURL(s.url)}
              >
                <Ionicons name={s.icon as any} size={20} color="#34C759" />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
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
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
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
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  titleIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: FontSize.pageTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: 12,
  },
  summary: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },
  versionBadge: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  versionText: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  sectionCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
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
    backgroundColor: Colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  warningIconContainer: {
    backgroundColor: 'rgba(255,59,48,0.15)',
  },
  sectionTitleContainer: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  warningTitle: {
    color: Colors.error,
  },
  sectionContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 0,
  },
  sectionDescription: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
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
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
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
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  acknowledgmentSection: {
    marginBottom: 24,
  },
  acknowledgedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accentSubtle,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  acknowledgedText: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.accent,
  },
  acknowledgeContainer: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  acknowledgePrompt: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 16,
  },
  acknowledgeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 14,
    width: '100%',
  },
  acknowledgeButtonDisabled: {
    opacity: 0.7,
  },
  acknowledgeButtonText: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
  contactSection: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  contactTitle: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  contactText: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: Colors.accent,
    borderRadius: 10,
  },
  contactButtonText: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
  socialLinks: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  socialLink: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
