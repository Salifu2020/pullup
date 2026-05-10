import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import {
  MusicPlatform,
  MUSIC_PLATFORMS,
  SUGGESTED_PLAYLISTS,
  validatePlaylistUrl,
  addPlaylistToRun,
} from '../services/musicIntegration';
import { mediumHaptic, successHaptic } from '../utils/haptics';

interface AddPlaylistModalProps {
  visible: boolean;
  onClose: () => void;
  runId: string;
  userId: string;
  onPlaylistAdded: () => void;
}

export function AddPlaylistModal({
  visible,
  onClose,
  runId,
  userId,
  onPlaylistAdded,
}: AddPlaylistModalProps) {
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<MusicPlatform | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'url' | 'suggestions'>('url');

  const handleUrlChange = (url: string) => {
    setPlaylistUrl(url);
    setUrlError(null);
    
    if (url.trim()) {
      const { isValid, platform, error } = validatePlaylistUrl(url);
      if (isValid && platform) {
        setSelectedPlatform(platform);
      } else if (error) {
        setUrlError(error);
        setSelectedPlatform(null);
      }
    } else {
      setSelectedPlatform(null);
    }
  };

  const handleAddPlaylist = async () => {
    if (!playlistUrl.trim()) {
      setUrlError('Please enter a playlist URL');
      return;
    }

    const { isValid, platform, error } = validatePlaylistUrl(playlistUrl);
    if (!isValid || !platform) {
      setUrlError(error || 'Invalid playlist URL');
      return;
    }

    if (!playlistName.trim()) {
      Alert.alert('Name Required', 'Please enter a name for the playlist');
      return;
    }

    setLoading(true);
    mediumHaptic();

    try {
      await addPlaylistToRun(runId, userId, {
        platform,
        playlistUrl: playlistUrl.trim(),
        playlistName: playlistName.trim(),
        description: description.trim() || undefined,
      });

      successHaptic();
      onPlaylistAdded();
      handleClose();
    } catch (error: any) {
      console.error('Error adding playlist:', error);
      Alert.alert('Error', 'Failed to add playlist. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddSuggested = async (playlist: typeof SUGGESTED_PLAYLISTS[0]['playlists'][0]) => {
    setLoading(true);
    mediumHaptic();

    try {
      await addPlaylistToRun(runId, userId, {
        platform: playlist.platform,
        playlistUrl: playlist.playlistUrl,
        playlistName: playlist.name,
        description: playlist.description,
      });

      successHaptic();
      onPlaylistAdded();
      handleClose();
    } catch (error: any) {
      console.error('Error adding suggested playlist:', error);
      Alert.alert('Error', 'Failed to add playlist. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setPlaylistUrl('');
    setPlaylistName('');
    setDescription('');
    setSelectedPlatform(null);
    setUrlError(null);
    setActiveTab('url');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Game Day Playlist</Text>
            <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'url' && styles.tabActive]}
              onPress={() => setActiveTab('url')}
            >
              <Ionicons
                name="link-outline"
                size={18}
                color={activeTab === 'url' ? '#34C759' : '#666'}
              />
              <Text style={[styles.tabText, activeTab === 'url' && styles.tabTextActive]}>
                Paste URL
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'suggestions' && styles.tabActive]}
              onPress={() => setActiveTab('suggestions')}
            >
              <Ionicons
                name="sparkles-outline"
                size={18}
                color={activeTab === 'suggestions' ? '#34C759' : '#666'}
              />
              <Text style={[styles.tabText, activeTab === 'suggestions' && styles.tabTextActive]}>
                Suggestions
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
            {activeTab === 'url' ? (
              <>
                {/* Platform Icons */}
                <View style={styles.platformIcons}>
                  {(Object.keys(MUSIC_PLATFORMS) as MusicPlatform[]).map((platform) => {
                    const info = MUSIC_PLATFORMS[platform];
                    const isSelected = selectedPlatform === platform;
                    return (
                      <View
                        key={platform}
                        style={[
                          styles.platformIconContainer,
                          isSelected && { borderColor: info.color },
                        ]}
                      >
                        <View
                          style={[
                            styles.platformIcon,
                            { backgroundColor: isSelected ? info.color : '#f0f0f0' },
                          ]}
                        >
                          <Ionicons
                            name={info.icon as any}
                            size={20}
                            color={isSelected ? '#fff' : '#999'}
                          />
                        </View>
                        <Text
                          style={[
                            styles.platformIconLabel,
                            isSelected && { color: info.color, fontWeight: '700' },
                          ]}
                        >
                          {info.name}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {/* URL Input */}
                <Text style={styles.inputLabel}>Playlist URL</Text>
                <TextInput
                  style={[styles.input, urlError && styles.inputError]}
                  value={playlistUrl}
                  onChangeText={handleUrlChange}
                  placeholder="Paste Spotify, Audiomack, or Apple Music link"
                  placeholderTextColor="#999"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                {urlError && (
                  <Text style={styles.errorText}>{urlError}</Text>
                )}

                {/* Name Input */}
                <Text style={styles.inputLabel}>Playlist Name</Text>
                <TextInput
                  style={styles.input}
                  value={playlistName}
                  onChangeText={setPlaylistName}
                  placeholder="e.g., Pre-game Hype Mix"
                  placeholderTextColor="#999"
                />

                {/* Description Input */}
                <Text style={styles.inputLabel}>Description (Optional)</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="What's the vibe?"
                  placeholderTextColor="#999"
                  multiline
                  numberOfLines={2}
                />

                {/* Add Button */}
                <TouchableOpacity
                  style={[
                    styles.addButton,
                    (!playlistUrl.trim() || !playlistName.trim()) && styles.addButtonDisabled,
                  ]}
                  onPress={handleAddPlaylist}
                  disabled={loading || !playlistUrl.trim() || !playlistName.trim()}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="add-circle" size={20} color="#fff" />
                      <Text style={styles.addButtonText}>Add Playlist</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                {/* Suggested Playlists */}
                {SUGGESTED_PLAYLISTS.map((category) => (
                  <View key={category.category} style={styles.suggestionCategory}>
                    <View style={styles.categoryHeader}>
                      <Ionicons name={category.icon as any} size={18} color="#34C759" />
                      <Text style={styles.categoryTitle}>{category.category}</Text>
                    </View>
                    <View style={styles.suggestionList}>
                      {category.playlists.map((playlist, index) => {
                        const platformInfo = MUSIC_PLATFORMS[playlist.platform];
                        return (
                          <TouchableOpacity
                            key={index}
                            style={styles.suggestionCard}
                            onPress={() => handleAddSuggested(playlist)}
                            disabled={loading}
                          >
                            <View
                              style={[
                                styles.suggestionIcon,
                                { backgroundColor: platformInfo.color + '20' },
                              ]}
                            >
                              <Ionicons
                                name={platformInfo.icon as any}
                                size={20}
                                color={platformInfo.color}
                              />
                            </View>
                            <View style={styles.suggestionInfo}>
                              <Text style={styles.suggestionName}>{playlist.name}</Text>
                              {playlist.description && (
                                <Text style={styles.suggestionDescription}>
                                  {playlist.description}
                                </Text>
                              )}
                              <Text style={[styles.suggestionPlatform, { color: platformInfo.color }]}>
                                {platformInfo.name}
                              </Text>
                            </View>
                            <Ionicons name="add-circle" size={24} color="#34C759" />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#fff',
  },
  closeButton: {
    padding: 4,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  tabActive: {
    backgroundColor: 'rgba(52,199,89,0.15)',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.6)',
  },
  tabTextActive: {
    color: '#34C759',
  },
  modalBody: {
    padding: 16,
    paddingBottom: 40,
  },
  platformIcons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  platformIconContainer: {
    alignItems: 'center',
    padding: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  platformIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  platformIconLabel: {
    fontSize: 12,
    color: '#666',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  inputError: {
    borderColor: '#FF3B30',
  },
  textArea: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 12,
    color: '#FF3B30',
    marginTop: 4,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#34C759',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 20,
  },
  addButtonDisabled: {
    backgroundColor: '#A7A7A7',
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  suggestionCategory: {
    marginBottom: 20,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  categoryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  suggestionList: {
    gap: 8,
  },
  suggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  suggestionIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionInfo: {
    flex: 1,
  },
  suggestionName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 2,
  },
  suggestionDescription: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 4,
  },
  suggestionPlatform: {
    fontSize: 11,
    fontWeight: '700',
  },
});
