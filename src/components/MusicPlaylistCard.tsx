import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  RunPlaylist,
  MusicPlatform,
  MUSIC_PLATFORMS,
  openPlaylist,
  sharePlaylist,
} from '../services/musicIntegration';
import { mediumHaptic } from '../utils/haptics';

interface MusicPlaylistCardProps {
  playlist: RunPlaylist;
  onRemove?: () => void;
  isOwner?: boolean;
  compact?: boolean;
}

export function MusicPlaylistCard({
  playlist,
  onRemove,
  isOwner = false,
  compact = false,
}: MusicPlaylistCardProps) {
  const [opening, setOpening] = React.useState(false);
  const platformInfo = MUSIC_PLATFORMS[playlist.platform];

  const handleOpen = async () => {
    mediumHaptic();
    setOpening(true);
    await openPlaylist(playlist.platform, playlist.playlistUrl);
    setOpening(false);
  };

  const handleShare = async () => {
    mediumHaptic();
    await sharePlaylist(playlist);
  };

  if (compact) {
    return (
      <TouchableOpacity
        style={styles.compactCard}
        onPress={handleOpen}
        activeOpacity={0.8}
      >
        <View style={[styles.platformBadge, { backgroundColor: platformInfo.color }]}>
          <Ionicons name={platformInfo.icon as any} size={14} color="#fff" />
        </View>
        <View style={styles.compactInfo}>
          <Text style={styles.compactName} numberOfLines={1}>
            {playlist.playlistName}
          </Text>
          <Text style={styles.compactPlatform}>{platformInfo.name}</Text>
        </View>
        {opening ? (
          <ActivityIndicator size="small" color={platformInfo.color} />
        ) : (
          <Ionicons name="play-circle" size={28} color={platformInfo.color} />
        )}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.card}>
      <TouchableOpacity 
        style={styles.cardContent}
        onPress={handleOpen}
        activeOpacity={0.9}
      >
        {/* Playlist Image or Platform Icon */}
        <View style={styles.imageContainer}>
          {playlist.playlistImage ? (
            <Image
              source={{ uri: playlist.playlistImage }}
              style={styles.playlistImage}
              contentFit="cover"
            />
          ) : (
            <View style={[styles.placeholderImage, { backgroundColor: platformInfo.color + '20' }]}>
              <Ionicons name={platformInfo.icon as any} size={32} color={platformInfo.color} />
            </View>
          )}
          <View style={[styles.platformOverlay, { backgroundColor: platformInfo.color }]}>
            <Ionicons name={platformInfo.icon as any} size={12} color="#fff" />
          </View>
        </View>

        {/* Playlist Info */}
        <View style={styles.infoContainer}>
          <Text style={styles.playlistName} numberOfLines={2}>
            {playlist.playlistName}
          </Text>
          {playlist.description && (
            <Text style={styles.playlistDescription} numberOfLines={1}>
              {playlist.description}
            </Text>
          )}
          <View style={styles.metaRow}>
            <Text style={[styles.platformName, { color: platformInfo.color }]}>
              {platformInfo.name}
            </Text>
            {playlist.user && (
              <View style={styles.sharedByContainer}>
                <Text style={styles.sharedByText}>by</Text>
                {playlist.user.avatar_url ? (
                  <Image
                    source={{ uri: playlist.user.avatar_url }}
                    style={styles.sharedByAvatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.sharedByAvatarPlaceholder}>
                    <Ionicons name="person" size={10} color="#999" />
                  </View>
                )}
                <Text style={styles.sharedByName} numberOfLines={1}>
                  {playlist.user.name || 'Anonymous'}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Play Button */}
        <View style={styles.playButtonContainer}>
          {opening ? (
            <ActivityIndicator size="small" color={platformInfo.color} />
          ) : (
            <Ionicons name="play-circle" size={40} color={platformInfo.color} />
          )}
        </View>
      </TouchableOpacity>

      {/* Actions */}
      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
          <Ionicons name="share-outline" size={18} color="#666" />
          <Text style={styles.actionText}>Share</Text>
        </TouchableOpacity>
        {isOwner && onRemove && (
          <TouchableOpacity style={styles.actionButton} onPress={onRemove}>
            <Ionicons name="trash-outline" size={18} color="#FF3B30" />
            <Text style={[styles.actionText, { color: '#FF3B30' }]}>Remove</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// Platform selection chip for filtering
interface PlatformChipProps {
  platform: MusicPlatform;
  selected: boolean;
  onPress: () => void;
}

export function PlatformChip({ platform, selected, onPress }: PlatformChipProps) {
  const info = MUSIC_PLATFORMS[platform];
  
  return (
    <TouchableOpacity
      style={[
        styles.platformChip,
        selected && { backgroundColor: info.color, borderColor: info.color },
      ]}
      onPress={onPress}
    >
      <Ionicons
        name={info.icon as any}
        size={16}
        color={selected ? '#fff' : info.color}
      />
      <Text
        style={[
          styles.platformChipText,
          selected && { color: '#fff' },
          !selected && { color: info.color },
        ]}
      >
        {info.name}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  imageContainer: {
    position: 'relative',
  },
  playlistImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
  },
  placeholderImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platformOverlay: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  infoContainer: {
    flex: 1,
  },
  playlistName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111',
    marginBottom: 4,
  },
  playlistDescription: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  platformName: {
    fontSize: 12,
    fontWeight: '700',
  },
  sharedByContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sharedByText: {
    fontSize: 11,
    color: '#999',
  },
  sharedByAvatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  sharedByAvatarPlaceholder: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharedByName: {
    fontSize: 11,
    color: '#666',
    maxWidth: 80,
  },
  playButtonContainer: {
    padding: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  playlistBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  playlistBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.5,
  },
  // Compact style
  compactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 10,
    gap: 10,
  },
  platformBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactInfo: {
    flex: 1,
  },
  compactName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111',
  },
  compactPlatform: {
    fontSize: 11,
    color: '#666',
  },
  // Platform chip
  platformChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#e0e0e0',
    backgroundColor: '#fff',
  },
  platformChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
