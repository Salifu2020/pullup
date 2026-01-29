import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import {
  getUserReferralStats,
  getUserReferrals,
  getUserRewards,
  getMilestones,
  getUnclaimedRewards,
  claimReward,
  applyReferralCode,
  getUserReferrer,
  getRewardTypeInfo,
  getReferralStatusInfo,
  formatRewardValue,
  getNextMilestone,
} from '../src/services/referrals';
import { ReferralCard } from '../src/components/ReferralCard';
import {
  UserReferralStats,
  Referral,
  ReferralReward,
  ReferralMilestone,
} from '../src/types';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';

export default function ReferralsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<UserReferralStats | null>(null);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [rewards, setRewards] = useState<ReferralReward[]>([]);
  const [unclaimedRewards, setUnclaimedRewards] = useState<ReferralReward[]>([]);
  const [milestones, setMilestones] = useState<ReferralMilestone[]>([]);
  const [referrer, setReferrer] = useState<Referral | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'referrals' | 'rewards'>('overview');
  
  // Apply code state
  const [showApplyCode, setShowApplyCode] = useState(false);
  const [applyCodeInput, setApplyCodeInput] = useState('');
  const [applyingCode, setApplyingCode] = useState(false);

  const fetchData = useCallback(async () => {
    if (!user) return;
    
    try {
      const [statsData, referralsData, rewardsData, unclaimedData, milestonesData, referrerData] = 
        await Promise.all([
          getUserReferralStats(user.id),
          getUserReferrals(user.id),
          getUserRewards(user.id),
          getUnclaimedRewards(user.id),
          getMilestones(),
          getUserReferrer(user.id),
        ]);
      
      setStats(statsData);
      setReferrals(referralsData);
      setRewards(rewardsData);
      setUnclaimedRewards(unclaimedData);
      setMilestones(milestonesData);
      setReferrer(referrerData);
    } catch (error) {
      console.error('Error fetching referral data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleClaimReward = async (rewardId: string) => {
    mediumHaptic();
    try {
      await claimReward(rewardId);
      successHaptic();
      Alert.alert('Claimed!', 'Your reward has been claimed');
      fetchData();
    } catch (error) {
      Alert.alert('Error', 'Failed to claim reward');
    }
  };

  const handleApplyCode = async () => {
    if (!user || !applyCodeInput.trim()) return;
    
    setApplyingCode(true);
    mediumHaptic();
    
    try {
      const result = await applyReferralCode(user.id, applyCodeInput.trim());
      
      if (result.success) {
        successHaptic();
        Alert.alert('Success!', result.message);
        setShowApplyCode(false);
        setApplyCodeInput('');
        fetchData();
      } else {
        Alert.alert('Error', result.message || 'Invalid referral code');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to apply code');
    } finally {
      setApplyingCode(false);
    }
  };

  const { milestone: nextMilestone, progress: milestoneProgress } = 
    getNextMilestone(stats?.successful_referrals || 0, milestones);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Referrals</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        {/* Referral Card */}
        {stats && (
          <ReferralCard
            code={stats.code}
            successfulReferrals={stats.successful_referrals}
            pendingReferrals={stats.pending_referrals}
            totalRewards={stats.total_rewards_earned}
          />
        )}

        {/* Unclaimed Rewards Banner */}
        {unclaimedRewards.length > 0 && (
          <TouchableOpacity
            style={styles.unclaimedBanner}
            onPress={() => setActiveTab('rewards')}
          >
            <View style={styles.unclaimedLeft}>
              <Ionicons name="gift" size={20} color="#34C759" />
              <Text style={styles.unclaimedText}>
                You have {unclaimedRewards.length} unclaimed reward{unclaimedRewards.length !== 1 ? 's' : ''}!
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#34C759" />
          </TouchableOpacity>
        )}

        {/* Apply Referral Code (if not referred) */}
        {!referrer && (
          <View style={styles.applyCodeSection}>
            {showApplyCode ? (
              <View style={styles.applyCodeForm}>
                <TextInput
                  style={styles.applyCodeInput}
                  placeholder="Enter referral code"
                  value={applyCodeInput}
                  onChangeText={setApplyCodeInput}
                  autoCapitalize="characters"
                  maxLength={8}
                />
                <View style={styles.applyCodeButtons}>
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => {
                      setShowApplyCode(false);
                      setApplyCodeInput('');
                    }}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.applyButton, !applyCodeInput.trim() && styles.applyButtonDisabled]}
                    onPress={handleApplyCode}
                    disabled={!applyCodeInput.trim() || applyingCode}
                  >
                    {applyingCode ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.applyButtonText}>Apply</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.applyCodeTrigger}
                onPress={() => setShowApplyCode(true)}
              >
                <Ionicons name="ticket-outline" size={18} color="#007AFF" />
                <Text style={styles.applyCodeTriggerText}>Have a referral code?</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Referred By (if applicable) */}
        {referrer && (
          <View style={styles.referredByCard}>
            <Ionicons name="person-add-outline" size={18} color="#5856D6" />
            <Text style={styles.referredByText}>
              You joined via referral <Ionicons name="checkmark-circle" size={14} color="#34C759" />
            </Text>
          </View>
        )}

        {/* Tabs */}
        <View style={styles.tabs}>
          {(['overview', 'referrals', 'rewards'] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <View style={styles.tabContent}>
            {/* Next Milestone Progress */}
            {nextMilestone && (
              <View style={styles.milestoneCard}>
                <View style={styles.milestoneHeader}>
                  <Ionicons name={nextMilestone.icon as any} size={24} color="#FF9500" />
                  <View style={styles.milestoneInfo}>
                    <Text style={styles.milestoneTitle}>Next: {nextMilestone.title}</Text>
                    <Text style={styles.milestoneSubtitle}>
                      {nextMilestone.referral_count - (stats?.successful_referrals || 0)} more referral{nextMilestone.referral_count - (stats?.successful_referrals || 0) !== 1 ? 's' : ''} to go
                    </Text>
                  </View>
                  <Text style={styles.milestoneReward}>+{nextMilestone.reward_value} pts</Text>
                </View>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${milestoneProgress}%` }]} />
                </View>
              </View>
            )}

            {/* All Milestones */}
            <Text style={styles.sectionTitle}>Milestones</Text>
            <View style={styles.milestonesList}>
              {milestones.map((milestone) => {
                const achieved = (stats?.successful_referrals || 0) >= milestone.referral_count;
                return (
                  <View
                    key={milestone.id}
                    style={[styles.milestoneItem, achieved && styles.milestoneItemAchieved]}
                  >
                    <View style={[styles.milestoneIcon, achieved && styles.milestoneIconAchieved]}>
                      <Ionicons
                        name={milestone.icon as any}
                        size={20}
                        color={achieved ? '#fff' : '#8E8E93'}
                      />
                    </View>
                    <View style={styles.milestoneItemInfo}>
                      <Text style={[styles.milestoneItemTitle, achieved && styles.milestoneItemTitleAchieved]}>
                        {milestone.title}
                      </Text>
                      <Text style={styles.milestoneItemDesc}>
                        {milestone.referral_count} referral{milestone.referral_count !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <Text style={[styles.milestoneItemReward, achieved && styles.milestoneItemRewardAchieved]}>
                      +{milestone.reward_value}
                    </Text>
                    {achieved && (
                      <Ionicons name="checkmark-circle" size={20} color="#34C759" style={styles.achievedCheck} />
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {activeTab === 'referrals' && (
          <View style={styles.tabContent}>
            {referrals.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="people-outline" size={48} color="#ccc" />
                <Text style={styles.emptyTitle}>No referrals yet</Text>
                <Text style={styles.emptySubtitle}>Share your code to invite friends!</Text>
              </View>
            ) : (
              referrals.map((referral) => {
                const statusInfo = getReferralStatusInfo(referral.status);
                return (
                  <View key={referral.id} style={styles.referralItem}>
                    <View style={styles.referralAvatarPlaceholder}>
                      <Ionicons name="person" size={20} color="#8E8E93" />
                    </View>
                    <View style={styles.referralInfo}>
                      <Text style={styles.referralName}>Referred Friend</Text>
                      <Text style={styles.referralDate}>
                        {new Date(referral.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
                      <Ionicons name={statusInfo.icon as any} size={14} color={statusInfo.color} />
                      <Text style={[styles.statusText, { color: statusInfo.color }]}>
                        {statusInfo.label}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {activeTab === 'rewards' && (
          <View style={styles.tabContent}>
            {rewards.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="gift-outline" size={48} color="#ccc" />
                <Text style={styles.emptyTitle}>No rewards yet</Text>
                <Text style={styles.emptySubtitle}>Refer friends to earn rewards!</Text>
              </View>
            ) : (
              rewards.map((reward) => {
                const typeInfo = getRewardTypeInfo(reward.reward_type);
                return (
                  <View key={reward.id} style={styles.rewardItem}>
                    <View style={[styles.rewardIcon, { backgroundColor: typeInfo.color + '20' }]}>
                      <Ionicons name={typeInfo.icon as any} size={20} color={typeInfo.color} />
                    </View>
                    <View style={styles.rewardInfo}>
                      <Text style={styles.rewardTitle}>{typeInfo.label}</Text>
                      <Text style={styles.rewardDesc} numberOfLines={1}>
                        {reward.description || 'Referral reward'}
                      </Text>
                    </View>
                    <View style={styles.rewardRight}>
                      <Text style={styles.rewardValue}>+{reward.reward_value}</Text>
                      {!reward.is_claimed ? (
                        <TouchableOpacity
                          style={styles.claimButton}
                          onPress={() => handleClaimReward(reward.id)}
                        >
                          <Text style={styles.claimButtonText}>Claim</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.claimedText}>Claimed</Text>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerRight: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  unclaimedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#dcfce7',
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
  },
  unclaimedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  unclaimedText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#166534',
  },
  applyCodeSection: {
    marginHorizontal: 16,
    marginTop: 12,
  },
  applyCodeTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 12,
    backgroundColor: '#f0f8ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#007AFF30',
    borderStyle: 'dashed',
  },
  applyCodeTriggerText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#007AFF',
  },
  applyCodeForm: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#eee',
  },
  applyCodeInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 14,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 2,
    marginBottom: 12,
  },
  applyCodeButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#f1f1f1',
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  applyButton: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#007AFF',
  },
  applyButtonDisabled: {
    opacity: 0.5,
  },
  applyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  referredByCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    backgroundColor: '#f0f0ff',
    borderRadius: 10,
  },
  referredByText: {
    fontSize: 14,
    color: '#5856D6',
  },
  referredByName: {
    fontWeight: '700',
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#007AFF',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  tabTextActive: {
    color: '#fff',
  },
  tabContent: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 12,
    color: '#333',
  },
  milestoneCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#eee',
  },
  milestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  milestoneInfo: {
    flex: 1,
  },
  milestoneTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  milestoneSubtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  milestoneReward: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FF9500',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#eee',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FF9500',
    borderRadius: 3,
  },
  milestonesList: {
    gap: 8,
  },
  milestoneItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  milestoneItemAchieved: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  milestoneIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f1f1f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneIconAchieved: {
    backgroundColor: '#34C759',
  },
  milestoneItemInfo: {
    flex: 1,
  },
  milestoneItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  milestoneItemTitleAchieved: {
    color: '#166534',
  },
  milestoneItemDesc: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  milestoneItemReward: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8E8E93',
  },
  milestoneItemRewardAchieved: {
    color: '#34C759',
  },
  achievedCheck: {
    marginLeft: 4,
  },
  emptyState: {
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  referralItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  referralAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f1f1f1',
  },
  referralAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f1f1f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  referralInfo: {
    flex: 1,
  },
  referralName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  referralDate: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rewardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  rewardIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardInfo: {
    flex: 1,
  },
  rewardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  rewardDesc: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  rewardRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rewardValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#34C759',
  },
  claimButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  claimButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  claimedText: {
    fontSize: 12,
    color: '#8E8E93',
  },
});
