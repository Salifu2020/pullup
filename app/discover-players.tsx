import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useAuth } from '../src/contexts/AuthContext';
import {
  searchPlayers,
  getSuggestedPlayers,
  DiscoverablePlayer,
} from '../src/services/playerDiscovery';
import { sendFriendRequest, getConnectionStatus } from '../src/services/userConnections';
import { SkillLevel } from '../src/types';
import { mediumHaptic, successHaptic } from '../src/utils/haptics';
import { EmptyState } from '../src/components/EmptyState';
import { getSkillLevelLabel, getSkillLevelColor } from '../src/services/skillLevel';
import { AnimatedPressable } from '../src/components/AnimatedPressable';
import { AnimatedListItem } from '../src/components/AnimatedList';
import { PlayersListSkeleton } from '../src/components/SkeletonLoader';
import { T, Colors, FontSize, FontWeight } from '../src/styles/typography';

const SKILL_FILTERS: (SkillLevel | 'all')[] = ['all', 'beginner', 'intermediate', 'advanced', 'pro'];

export default function DiscoverPlayersScreen() {
  const { user } = useAuth();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState<SkillLevel | 'all'>('all');
  const [players, setPlayers] = useState<DiscoverablePlayer[]>([]);
  const [suggestions, setSuggestions] = useState<DiscoverablePlayer[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const [sendingTo, setSendingTo] = useState<string | null>(null);

  useEffect(() => {
    if (user) loadSuggestions();
  }, [user]);

  useEffect(() => {
    if (query.trim().length >= 2 || skillFilter !== 'all') {
      handleSearch();
    } else {
      setPlayers([]);
    }
  }, [query, skillFilter]);

  const loadSuggestions = async () => {
    if (!user) return;
    try {
      const data = await getSuggestedPlayers(user.id);
      setSuggestions(data);
    } catch (error) {
      console.error('Error loading suggestions:', error);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const handleSearch = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await searchPlayers(user.id, {
        query: query.trim(),
        skillLevel: skillFilter !== 'all' ? skillFilter : undefined,
      });
      setPlayers(data);
    } catch (error) {
      console.error('Error searching players:', error);
    } finally {
      setLoading(false);
    }
  }, [user, query, skillFilter]);

  const handleAddFriend = async (playerId: string) => {
    if (!user) return;
    mediumHaptic();
    setSendingTo(playerId);
    try {
      // Check existing connection first
      const status = await getConnectionStatus(user.id, playerId);
      if (status?.status === 'accepted') {
        Alert.alert('Already Friends', 'You are already friends with this player.');
        return;
      }
      if (status?.status === 'pending') {
        Alert.alert('Pending', 'A friend request is already pending.');
        return;
      }

      await sendFriendRequest(user.id, playerId);
      successHaptic();
      Alert.alert('Request Sent', 'Friend request sent!');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to send friend request.');
    } finally {
      setSendingTo(null);
    }
  };

  const renderPlayer = ({ item, index }: { item: DiscoverablePlayer; index: number }) => (
    <AnimatedListItem index={index}>
      <AnimatedPressable
        style={styles.playerCard}
        onPress={() => router.push({ pathname: '/player/[userId]', params: { userId: item.id } })}
      >
        {item.avatar_url ? (
          <Image
            source={{ uri: item.avatar_url }}
            style={styles.playerAvatar}
            contentFit="cover"
            transition={200}
          />
        ) : (
          <View style={styles.playerAvatarPlaceholder}>
            <Ionicons name="person" size={22} color="rgba(255,255,255,0.5)" />
          </View>
        )}
        <View style={styles.playerInfo}>
          <Text style={styles.playerName} numberOfLines={1}>
            {item.name || item.email || 'Unknown Player'}
          </Text>
          <View style={styles.playerMeta}>
            {item.skill_level && (
              <View
                style={[
                  styles.skillBadge,
                  { backgroundColor: getSkillLevelColor(item.skill_level) + '20' },
                ]}
              >
                <Text
                  style={[styles.skillBadgeText, { color: getSkillLevelColor(item.skill_level) }]}
                >
                  {getSkillLevelLabel(item.skill_level)}
                </Text>
              </View>
            )}
            {item.games_played && item.games_played > 0 ? (
              <Text style={styles.gamesPlayedText}>{item.games_played} shared games</Text>
            ) : null}
          </View>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => handleAddFriend(item.id)}
          disabled={sendingTo === item.id}
        >
          {sendingTo === item.id ? (
            <ActivityIndicator size="small" color="#34C759" />
          ) : (
            <Ionicons name="person-add" size={18} color="#34C759" />
          )}
        </TouchableOpacity>
      </AnimatedPressable>
    </AnimatedListItem>
  );

  const isSearchActive = query.trim().length >= 2 || skillFilter !== 'all';

  return (
    <View style={styles.container}>
      <ScreenHeader title="Discover Players" />

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or email..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>
          )}
        </View>

        {/* Skill Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersRow}
        >
          {SKILL_FILTERS.map((level) => {
            const isSelected = skillFilter === level;
            return (
              <TouchableOpacity
                key={level}
                style={[styles.filterChip, isSelected && styles.filterChipActive]}
                onPress={() => {
                  mediumHaptic();
                  setSkillFilter(level);
                }}
              >
                <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                  {level === 'all' ? 'All Levels' : getSkillLevelLabel(level)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Results */}
      {loading ? (
        <PlayersListSkeleton />
      ) : (
        <FlatList
          data={isSearchActive ? players : suggestions}
          keyExtractor={(item) => item.id}
          renderItem={renderPlayer}
          contentContainerStyle={
            (isSearchActive ? players : suggestions).length === 0
              ? styles.emptyContainer
              : styles.listContent
          }
          ListHeaderComponent={
            !isSearchActive && suggestions.length > 0 ? (
              <View style={styles.sectionHeader}>
                <Ionicons name="sparkles" size={16} color="#FF9500" />
                <Text style={styles.sectionHeaderText}>People You May Know</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title={isSearchActive ? 'No players found' : 'No suggestions yet'}
              subtitle={
                isSearchActive
                  ? 'Try a different search term or adjust your skill level filter.'
                  : 'Join some games and you\'ll start seeing player suggestions based on who you play with!'
              }
              action={
                !isSearchActive
                  ? { label: 'Browse Facilities', icon: 'compass-outline', onPress: () => router.push('/(tabs)') }
                  : undefined
              }
            />
          }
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
  searchContainer: {
    padding: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
  },
  filtersRow: {
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  filterChipActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  filterChipText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#fff',
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionHeaderText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 15,
    fontWeight: '700',
  },
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  playerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  playerAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  playerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  skillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  skillBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  gamesPlayedText: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 12,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(27,122,66,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 18,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
