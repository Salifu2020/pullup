import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { useAuth } from '../../src/contexts/AuthContext';
import { League } from '../../src/types';
import { getLeagues, getUserLeagues } from '../../src/services/leagues';
import { mediumHaptic } from '../../src/utils/haptics';
import { EmptyState } from '../../src/components/EmptyState';
import { AnimatedPressable } from '../../src/components/AnimatedPressable';
import { AnimatedListItem } from '../../src/components/AnimatedList';
import { SkeletonLoader } from '../../src/components/SkeletonLoader';
import { Colors, FontSize, FontWeight } from '../../src/styles/typography';

type TabType = 'discover' | 'my-leagues';

export default function LeaguesScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('discover');
  const [leagues, setLeagues] = useState<League[]>([]);
  const [myLeagues, setMyLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLeagues = useCallback(async () => {
    try {
      const [publicLeagues, userLeagues] = await Promise.all([
        getLeagues({ status: 'active', limit: 50 }),
        user ? getUserLeagues(user.id) : Promise.resolve([]),
      ]);
      setLeagues(publicLeagues);
      setMyLeagues(userLeagues);
    } catch (error) {
      console.error('Error fetching leagues:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchLeagues();
  }, [fetchLeagues]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchLeagues();
  };

  const filteredLeagues = (activeTab === 'discover' ? leagues : myLeagues).filter(
    (league) =>
      !searchQuery ||
      league.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      league.sport_type.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderLeagueCard = ({ item, index }: { item: League; index: number }) => (
    <AnimatedListItem index={index}>
    <AnimatedPressable
      style={styles.leagueCard}
      onPress={() => {
        mediumHaptic();
        router.push(`/leagues/${item.id}`);
      }}
      haptic
    >
      <View style={styles.cardImageContainer}>
        {item.image_url ? (
          <Image
            source={{ uri: item.image_url }}
            style={styles.cardImage}
            contentFit="cover"
          />
        ) : (
          <View style={styles.cardImagePlaceholder}>
            <Ionicons name="trophy" size={32} color="rgba(255,255,255,0.5)" />
          </View>
        )}
        <View style={styles.cardOverlay} />
        <View style={styles.sportBadge}>
          <Text style={styles.sportBadgeText}>{item.sport_type}</Text>
        </View>
        {item.is_private && (
          <View style={styles.privateBadge}>
            <Ionicons name="lock-closed" size={12} color="#fff" />
          </View>
        )}
      </View>
      <View style={styles.cardContent}>
        <Text style={styles.leagueName} numberOfLines={1}>
          {item.name}
        </Text>
        {item.description && (
          <Text style={styles.leagueDescription} numberOfLines={2}>
            {item.description}
          </Text>
        )}
        <View style={styles.cardMeta}>
          <View style={styles.metaItem}>
            <Ionicons name="people" size={14} color={Colors.textMuted} />
            <Text style={styles.metaText}>
              {item.member_count || 0} member{(item.member_count || 0) !== 1 ? 's' : ''}
            </Text>
          </View>
          {item.season_name && (
            <View style={styles.metaItem}>
              <Ionicons name="calendar" size={14} color={Colors.textMuted} />
              <Text style={styles.metaText}>{item.season_name}</Text>
            </View>
          )}
        </View>
        {item.creator && (
          <View style={styles.creatorRow}>
            {item.creator.avatar_url ? (
              <Image
                source={{ uri: item.creator.avatar_url }}
                style={styles.creatorAvatar}
                contentFit="cover"
              />
            ) : (
              <View style={styles.creatorAvatarPlaceholder}>
                <Ionicons name="person" size={10} color={Colors.textMuted} />
              </View>
            )}
            <Text style={styles.creatorName}>
              by {item.creator.name || 'Anonymous'}
            </Text>
          </View>
        )}
      </View>
    </AnimatedPressable>
    </AnimatedListItem>
  );

  const renderEmpty = () => (
    <EmptyState
      icon={activeTab === 'discover' ? 'trophy-outline' : 'flag-outline'}
      iconColor={activeTab === 'discover' ? 'rgba(255,215,0,0.6)' : 'rgba(52,199,89,0.6)'}
      title={activeTab === 'discover' ? 'No leagues found' : "You haven't joined any leagues yet"}
      subtitle={
        activeTab === 'discover'
          ? 'Be the first to create a league and invite your friends!'
          : 'Browse available leagues and join one to compete with other players.'
      }
      action={
        activeTab === 'my-leagues'
          ? { label: 'Discover Leagues', icon: 'compass-outline', onPress: () => setActiveTab('discover') }
          : { label: 'Create League', icon: 'add-circle-outline', onPress: () => { mediumHaptic(); router.push('/leagues/create'); } }
      }
    />
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Leagues"
        actions={[{
          icon: 'add',
          onPress: () => { mediumHaptic(); router.push('/leagues/create'); },
          color: '#fff',
        }]}
      />

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'discover' && styles.tabActive]}
          onPress={() => {
            mediumHaptic();
            setActiveTab('discover');
          }}
        >
          <Ionicons
            name="compass"
            size={18}
            color={activeTab === 'discover' ? Colors.accent : Colors.textMuted}
          />
          <Text
            style={[styles.tabText, activeTab === 'discover' && styles.tabTextActive]}
          >
            Discover
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'my-leagues' && styles.tabActive]}
          onPress={() => {
            mediumHaptic();
            setActiveTab('my-leagues');
          }}
        >
          <Ionicons
            name="flag"
            size={18}
            color={activeTab === 'my-leagues' ? Colors.accent : Colors.textMuted}
          />
          <Text
            style={[styles.tabText, activeTab === 'my-leagues' && styles.tabTextActive]}
          >
            My Leagues
          </Text>
          {myLeagues.length > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{myLeagues.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search leagues..."
          placeholderTextColor={Colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={{ padding: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ backgroundColor: Colors.bgCard, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: Colors.border }}>
              <SkeletonLoader width="60%" height={18} style={{ marginBottom: 8 }} />
              <SkeletonLoader width="80%" height={14} style={{ marginBottom: 6 }} />
              <SkeletonLoader width="40%" height={12} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={filteredLeagues}
          renderItem={renderLeagueCard}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} />
          }
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: Colors.accent,
  },
  tabText: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  tabTextActive: {
    color: Colors.accent,
    fontWeight: FontWeight.bold,
  },
  tabBadge: {
    backgroundColor: Colors.accent,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabBadgeText: {
    color: '#fff',
    fontSize: FontSize.micro,
    fontWeight: FontWeight.bold,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.textPrimary,
  },
  listContent: {
    padding: 16,
    paddingTop: 0,
  },
  leagueCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardImageContainer: {
    height: 120,
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  sportBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(27,122,66,0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sportBadgeText: {
    color: '#fff',
    fontSize: FontSize.micro,
    fontWeight: FontWeight.bold,
    textTransform: 'capitalize',
  },
  privateBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    padding: 14,
  },
  leagueName: {
    fontSize: FontSize.sectionHeader,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  leagueDescription: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 10,
  },
  cardMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 10,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: FontSize.bodySmall,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  creatorAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  creatorAvatarPlaceholder: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  creatorName: {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semiBold,
    color: Colors.textMuted,
  },
});
