import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  SocialPlatform,
  ShareContent,
  shareToplatform,
  getPlatformConfig,
  getAllPlatforms,
} from '../services/socialShare';
import { mediumHaptic, successHaptic } from '../utils/haptics';

interface ShareSheetProps {
  visible: boolean;
  onClose: () => void;
  content: ShareContent;
  title?: string;
  onShareComplete?: (platform: SocialPlatform, success: boolean) => void;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export function ShareSheet({
  visible,
  onClose,
  content,
  title = 'Share',
  onShareComplete,
}: ShareSheetProps) {
  const [sharing, setSharing] = useState<SocialPlatform | null>(null);

  const handleShare = async (platform: SocialPlatform) => {
    mediumHaptic();
    setSharing(platform);

    try {
      const result = await shareToplatform(platform, content);

      if (result.success) {
        successHaptic();
        if (platform === 'copy') {
          Alert.alert('Copied!', 'Link copied to clipboard');
        } else if (platform === 'instagram') {
          Alert.alert(
            'Copied to Clipboard',
            'The message has been copied. Paste it in your Instagram post or story!',
            [{ text: 'OK' }]
          );
        }
        onShareComplete?.(platform, true);
        if (platform !== 'native') {
          // Close sheet for non-native shares
          setTimeout(() => onClose(), 300);
        }
      } else {
        onShareComplete?.(platform, false);
        if (result.error) {
          Alert.alert('Error', result.error);
        }
      }
    } catch (error: any) {
      console.error('Share error:', error);
      onShareComplete?.(platform, false);
      Alert.alert('Error', 'Failed to share. Please try again.');
    } finally {
      setSharing(null);
    }
  };

  const platforms = getAllPlatforms();

  // Group platforms into rows
  const primaryPlatforms: SocialPlatform[] = ['whatsapp', 'twitter', 'instagram', 'facebook'];
  const secondaryPlatforms: SocialPlatform[] = ['telegram', 'sms', 'email', 'copy'];

  const renderPlatformButton = (platform: SocialPlatform) => {
    const config = getPlatformConfig(platform);
    const isSharing = sharing === platform;

    return (
      <TouchableOpacity
        key={platform}
        style={styles.platformButton}
        onPress={() => handleShare(platform)}
        disabled={sharing !== null}
        activeOpacity={0.7}
      >
        <View style={[styles.platformIcon, { backgroundColor: config.color + '20' }]}>
          {isSharing ? (
            <ActivityIndicator size="small" color={config.color} />
          ) : (
            <Ionicons name={config.icon as any} size={24} color={config.color} />
          )}
        </View>
        <Text style={styles.platformName} numberOfLines={1}>
          {config.name}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity activeOpacity={1} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheet}>
            {/* Handle bar */}
            <View style={styles.handleBar} />

            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={24} color="rgba(255,255,255,0.6)" />
              </TouchableOpacity>
            </View>

            {/* Preview */}
            <View style={styles.previewContainer}>
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle} numberOfLines={1}>
                  {content.title}
                </Text>
                <Text style={styles.previewMessage} numberOfLines={3}>
                  {content.message}
                </Text>
                {content.hashtags && content.hashtags.length > 0 && (
                  <View style={styles.hashtagsRow}>
                    {content.hashtags.slice(0, 4).map((tag) => (
                      <View key={tag} style={styles.hashtagBadge}>
                        <Text style={styles.hashtagText}>#{tag}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>

            {/* Primary platforms */}
            <View style={styles.platformsSection}>
              <View style={styles.platformsRow}>
                {primaryPlatforms.map(renderPlatformButton)}
              </View>
            </View>

            {/* Secondary platforms */}
            <View style={styles.platformsSection}>
              <View style={styles.platformsRow}>
                {secondaryPlatforms.map(renderPlatformButton)}
              </View>
            </View>

            {/* More options button */}
            <TouchableOpacity
              style={styles.moreButton}
              onPress={() => handleShare('native')}
              disabled={sharing !== null}
            >
              {sharing === 'native' ? (
                <ActivityIndicator size="small" color="#34C759" />
              ) : (
                <>
                  <Ionicons name="apps-outline" size={20} color="#34C759" />
                  <Text style={styles.moreButtonText}>More Options</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 34, // Safe area
    maxHeight: SCREEN_HEIGHT * 0.7,
  },
  handleBar: {
    width: 36,
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  closeButton: {
    padding: 4,
  },
  previewContainer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  previewCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  previewTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 6,
  },
  previewMessage: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    lineHeight: 18,
  },
  hashtagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  hashtagBadge: {
    backgroundColor: '#34C75915',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  hashtagText: {
    fontSize: 11,
    color: '#34C759',
    fontWeight: '600',
  },
  platformsSection: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  platformsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  platformButton: {
    alignItems: 'center',
    width: 70,
  },
  platformIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  platformName: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.6)',
    fontWeight: '500',
    textAlign: 'center',
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 8,
    paddingVertical: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
  },
  moreButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#34C759',
  },
});

export default ShareSheet;
