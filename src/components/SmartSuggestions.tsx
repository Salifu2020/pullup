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
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { 
  getSmartSuggestions, 
  RunSuggestion, 
  getSuggestionBadge 
} from '../services/smartSuggestions';
import { mediumHaptic } from '../utils/haptics';

interface SmartSuggestionsProps {
  userId: string;
  userLocation?: { latitude: number; longitude: number };
  onSeeAll?: () => void;
  /** Hide the section title when nested under a parent "For you" block */
  hideHeader?: boolean;
}

export function SmartSuggestions({ userId, userLocation, onSeeAll, hideHeader = false }: SmartSuggestionsProps) {
  const router = useRouter();
  const [suggestions, setSuggestions] = useState<RunSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSuggestions = async () => {
    try {
      const data = await getSmartSuggestions(userId, userLocation, 5);
      setSuggestions(data);
    } catch (err) {
      console.error('Error fetching suggestions:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSuggestions();
  }, [userId, userLocation?.latitude, userLocation?.longitude]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchSuggestions();
  };

  const handleRunPress = (runId: string) => {
    mediumHaptic();
    router.push(`/run-details?runId=${runId}`);
  };

  const formatTime = (dateString: string) => {
    const d = new Date(dateString);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    
    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    
    if (d >= today && d < tomorrow) {
      return `Today ${time}`;
    } else if (d >= tomorrow && d < new Date(tomorrow.getTime() + 24 * 60 * 60 * 1000)) {
      return `Tomorrow ${time}`;
    } else {
      return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ` ${time}`;
    }
  };

  if (loading) {
    if (hideHeader) {
      return (
        <View style={styles.embeddedLoading}>
          <ActivityIndicator size="small" color="#34C759" />
        </View>
      );
    }
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="sparkles" size={20} color="#FFD700" />
            <Text style={styles.title}>For You</Text>
          </View>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#34C759" />
        </View>
      </View>
    );
  }

  if (suggestions.length === 0) {
    return null; // Don't show section if no suggestions
  }

  return (
    <View style={[styles.container, hideHeader && styles.containerEmbedded]}>
      {!hideHeader && (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="sparkles" size={20} color="#FFD700" />
            <Text style={styles.title}>For You</Text>
          </View>
          {onSeeAll && suggestions.length > 3 && (
            <TouchableOpacity onPress={onSeeAll} style={styles.seeAllButton}>
              <Text style={styles.seeAllText}>See All</Text>
              <Ionicons name="chevron-forward" size={16} color="#34C759" />
            </TouchableOpacity>
          )}
        </View>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, hideHeader && styles.scrollContentEmbedded]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" colors={['#ffffff']} />
        }
      >
        {suggestions.map((suggestion) => {
          const badge = getSuggestionBadge(suggestion);
          const run = suggestion.run;
          
          return (
            <TouchableOpacity
              key={run.id}
              style={styles.card}
              onPress={() => handleRunPress(run.id)}
              activeOpacity={0.9}
            >
              {/* Image */}
              <View style={styles.imageContainer}>
                {run.facility?.image_url ? (
                  <Image
                    source={{ uri: run.facility.image_url }}
                    style={styles.image}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.image, styles.imagePlaceholder]}>
                    <Ionicons name="basketball" size={24} color="#999" />
                  </View>
                )}
                
                {/* Badge overlay */}
                {badge && (
                  <View style={[styles.badge, { backgroundColor: badge.color }]}>
                    <Ionicons name={badge.icon as any} size={12} color="#fff" />
                    <Text style={styles.badgeText}>{badge.text}</Text>
                  </View>
                )}
              </View>

              {/* Content */}
              <View style={styles.content}>
                <Text style={styles.format} numberOfLines={1}>
                  {run.format}
                </Text>
                <Text style={styles.facility} numberOfLines={1}>
                  {run.facility?.name || 'Unknown Facility'}
                </Text>
                
                <View style={styles.timeRow}>
                  <Ionicons name="time-outline" size={14} color="#666" />
                  <Text style={styles.time}>{formatTime(run.start_time)}</Text>
                </View>

                {/* Friends avatars */}
                {suggestion.friendsGoing && suggestion.friendsGoing.length > 0 && (
                  <View style={styles.friendsRow}>
                    <View style={styles.friendAvatars}>
                      {suggestion.friendsGoing.slice(0, 3).map((friend, index) => (
                        <View 
                          key={friend.id} 
                          style={[styles.friendAvatar, { marginLeft: index > 0 ? -8 : 0 }]}
                        >
                          {friend.avatar_url ? (
                            <Image
                              source={{ uri: friend.avatar_url }}
                              style={styles.friendAvatarImage}
                              contentFit="cover"
                            />
                          ) : (
                            <View style={[styles.friendAvatarImage, styles.friendAvatarPlaceholder]}>
                              <Text style={styles.friendInitial}>
                                {(friend.name || friend.email || '?')[0].toUpperCase()}
                              </Text>
                            </View>
                          )}
                        </View>
                      ))}
                    </View>
                    <Text style={styles.friendsText}>
                      {suggestion.friendsGoing.length === 1 
                        ? suggestion.friendsGoing[0].name || 'Friend'
                        : `${suggestion.friendsGoing.length} friends`}
                    </Text>
                  </View>
                )}

                {/* Reason text (if no friends shown) */}
                {(!suggestion.friendsGoing || suggestion.friendsGoing.length === 0) && (
                  <Text style={styles.reason} numberOfLines={1}>
                    {suggestion.reasonText}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  containerEmbedded: {
    marginBottom: 8,
    marginTop: 4,
  },
  embeddedLoading: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  seeAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#34C759',
  },
  loadingContainer: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 12,
    gap: 12,
  },
  scrollContentEmbedded: {
    paddingHorizontal: 0,
  },
  card: {
    width: 200,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  imageContainer: {
    position: 'relative',
  },
  image: {
    width: '100%',
    height: 100,
  },
  imagePlaceholder: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
  },
  content: {
    padding: 12,
  },
  format: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 2,
  },
  facility: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 8,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  time: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  friendsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  friendAvatars: {
    flexDirection: 'row',
  },
  friendAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#0a1a10',
    overflow: 'hidden',
  },
  friendAvatarImage: {
    width: '100%',
    height: '100%',
  },
  friendAvatarPlaceholder: {
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendInitial: {
    fontSize: 10,
    fontWeight: '600',
    color: '#fff',
  },
  friendsText: {
    fontSize: 12,
    color: '#34C759',
    fontWeight: '500',
  },
  reason: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    fontStyle: 'italic',
  },
});
