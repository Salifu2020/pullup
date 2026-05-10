import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useAuth } from '../src/contexts/AuthContext';
import {
  getAchievementProgress,
  checkAndAwardAchievements,
  Achievement,
} from '../src/services/achievements';
import { EmptyState } from '../src/components/EmptyState';
import { SkeletonLoader } from '../src/components/SkeletonLoader';

interface AchievementItem {
  achievement: Achievement;
  earned: boolean;
  earnedAt?: string;
}

export default function AchievementsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<AchievementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newlyEarned, setNewlyEarned] = useState<string[]>([]);

  useEffect(() => {
    if (user) fetchData();
  }, [user]);

  const fetchData = async () => {
    if (!user) return;
    try {
      // Check for new achievements first
      const newOnes = await checkAndAwardAchievements(user.id);
      if (newOnes.length > 0) {
        setNewlyEarned(newOnes.map((a) => a.id));
      }

      // Get full progress list
      const progress = await getAchievementProgress(user.id);
      setItems(progress);
    } catch (error) {
      console.error('Error loading achievements:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const earnedCount = items.filter((i) => i.earned).length;
  const totalCount = items.length;

  // Group by category
  const categories = ['general', 'organizer', 'social', 'streak', 'explorer'];
  const categoryLabels: Record<string, string> = {
    general: 'General',
    organizer: 'Organizer',
    social: 'Social',
    streak: 'Streaks',
    explorer: 'Explorer',
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Achievements" />
        <View style={{ padding: 20 }}>
          <SkeletonLoader width="60%" height={20} style={{ marginBottom: 8 }} />
          <SkeletonLoader width="100%" height={8} borderRadius={4} style={{ marginBottom: 24 }} />
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <SkeletonLoader width={48} height={48} borderRadius={24} />
              <View style={{ flex: 1 }}>
                <SkeletonLoader width="50%" height={16} style={{ marginBottom: 6 }} />
                <SkeletonLoader width="80%" height={12} />
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Achievements" />

      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} progressBackgroundColor="#0a1a10" />}
      >
        {/* Progress Summary */}
        <View style={styles.progressCard}>
          <Ionicons name="trophy" size={32} color="#FFD700" />
          <Text style={styles.progressCount}>
            {earnedCount} / {totalCount}
          </Text>
          <Text style={styles.progressLabel}>Achievements Earned</Text>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: `${totalCount > 0 ? (earnedCount / totalCount) * 100 : 0}%` },
              ]}
            />
          </View>
        </View>

        {/* Empty state if no achievements loaded */}
        {items.length === 0 && (
          <EmptyState
            variant="impact"
            icon="trophy-outline"
            iconColor="rgba(255,215,0,0.6)"
            title="No achievements yet"
            subtitle="Join your first run to start earning achievements! Every game counts."
            action={{ label: 'Find a Run', icon: 'search-outline', onPress: () => router.push('/(tabs)') }}
          />
        )}

        {/* Achievement categories */}
        {categories.map((category) => {
          const categoryItems = items.filter((i) => i.achievement.category === category);
          if (categoryItems.length === 0) return null;

          return (
            <View key={category} style={styles.section}>
              <Text style={styles.sectionTitle}>{categoryLabels[category] || category}</Text>
              {categoryItems.map((item) => {
                const isNew = newlyEarned.includes(item.achievement.id);
                return (
                  <View
                    key={item.achievement.id}
                    style={[
                      styles.achievementCard,
                      item.earned && styles.achievementCardEarned,
                      isNew && styles.achievementCardNew,
                    ]}
                  >
                    <View
                      style={[
                        styles.achievementIcon,
                        {
                          backgroundColor: item.earned
                            ? item.achievement.color + '25'
                            : 'rgba(255,255,255,0.06)',
                        },
                      ]}
                    >
                      <Ionicons
                        name={item.achievement.icon as any}
                        size={24}
                        color={item.earned ? item.achievement.color : 'rgba(255,255,255,0.25)'}
                      />
                    </View>
                    <View style={styles.achievementInfo}>
                      <Text
                        style={[
                          styles.achievementTitle,
                          !item.earned && styles.achievementTitleLocked,
                        ]}
                      >
                        {item.achievement.title}
                        {isNew ? '  NEW!' : ''}
                      </Text>
                      <Text style={styles.achievementDescription}>
                        {item.achievement.description}
                      </Text>
                      {item.earned && item.earnedAt && (
                        <Text style={styles.earnedDate}>
                          Earned {new Date(item.earnedAt).toLocaleDateString()}
                        </Text>
                      )}
                    </View>
                    {item.earned ? (
                      <Ionicons name="checkmark-circle" size={24} color={item.achievement.color} />
                    ) : (
                      <Ionicons name="lock-closed" size={20} color="rgba(255,255,255,0.2)" />
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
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
  content: {
    flex: 1,
    padding: 16,
  },
  progressCard: {
    backgroundColor: 'rgba(255,215,0,0.08)',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.2)',
  },
  progressCount: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFD700',
    marginTop: 12,
  },
  progressLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 4,
    marginBottom: 16,
  },
  progressBar: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFD700',
    borderRadius: 3,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  achievementCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  achievementCardEarned: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.12)',
  },
  achievementCardNew: {
    borderColor: '#FFD700',
    borderWidth: 2,
  },
  achievementIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementInfo: {
    flex: 1,
  },
  achievementTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  achievementTitleLocked: {
    color: 'rgba(255,255,255,0.5)',
  },
  achievementDescription: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 13,
    lineHeight: 18,
  },
  earnedDate: {
    color: 'rgba(255,255,255,0.35)',
    fontSize: 11,
    marginTop: 4,
  },
});
