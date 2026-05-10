import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  copyReferralCode,
  copyReferralLink,
  shareReferralCode,
} from '../services/referrals';
import { mediumHaptic, successHaptic } from '../utils/haptics';

interface ReferralCardProps {
  code: string;
  username?: string;
  successfulReferrals?: number;
  pendingReferrals?: number;
  totalRewards?: number;
  onShare?: () => void;
  compact?: boolean;
}

export function ReferralCard({
  code,
  username,
  successfulReferrals = 0,
  pendingReferrals = 0,
  totalRewards = 0,
  onShare,
  compact = false,
}: ReferralCardProps) {
  const [copying, setCopying] = useState(false);
  const [sharing, setSharing] = useState(false);

  const handleCopyCode = async () => {
    setCopying(true);
    mediumHaptic();
    try {
      await copyReferralCode(code);
      successHaptic();
      Alert.alert('Copied!', 'Referral code copied to clipboard');
    } catch (error) {
      Alert.alert('Error', 'Failed to copy code');
    } finally {
      setCopying(false);
    }
  };

  const handleCopyLink = async () => {
    setCopying(true);
    mediumHaptic();
    try {
      await copyReferralLink(code);
      successHaptic();
      Alert.alert('Copied!', 'Referral link copied to clipboard');
    } catch (error) {
      Alert.alert('Error', 'Failed to copy link');
    } finally {
      setCopying(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    mediumHaptic();
    try {
      const shared = await shareReferralCode(code, username);
      if (shared) {
        successHaptic();
        onShare?.();
      }
    } catch (error) {
      console.error('Share error:', error);
    } finally {
      setSharing(false);
    }
  };

  if (compact) {
    return (
      <View style={styles.compactContainer}>
        <View style={styles.compactLeft}>
          <View style={styles.iconContainer}>
            <Ionicons name="gift" size={20} color="#fff" />
          </View>
          <View>
            <Text style={styles.compactTitle}>Invite Friends</Text>
            <Text style={styles.compactSubtitle}>Earn rewards together</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.compactShareButton}
          onPress={handleShare}
          disabled={sharing}
        >
          {sharing ? (
            <ActivityIndicator size="small" color="#34C759" />
          ) : (
            <>
              <Ionicons name="share-outline" size={16} color="#34C759" />
              <Text style={styles.compactShareText}>Share</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <LinearGradient
      colors={['#667eea', '#764ba2']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.giftIcon}>
            <Ionicons name="gift" size={24} color="#fff" />
          </View>
          <View>
            <Text style={styles.title}>Invite Friends</Text>
            <Text style={styles.subtitle}>Earn 100 pts per referral</Text>
          </View>
        </View>
      </View>

      {/* Referral Code */}
      <View style={styles.codeSection}>
        <Text style={styles.codeLabel}>Your Referral Code</Text>
        <TouchableOpacity
          style={styles.codeBox}
          onPress={handleCopyCode}
          disabled={copying}
          activeOpacity={0.8}
        >
          <Text style={styles.codeText}>{code}</Text>
          {copying ? (
            <ActivityIndicator size="small" color="#667eea" />
          ) : (
            <Ionicons name="copy-outline" size={20} color="#667eea" />
          )}
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{successfulReferrals}</Text>
          <Text style={styles.statLabel}>Successful</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{pendingReferrals}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{totalRewards}</Text>
          <Text style={styles.statLabel}>Pts Earned</Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.copyLinkButton}
          onPress={handleCopyLink}
          disabled={copying}
        >
          <Ionicons name="link-outline" size={18} color="#fff" />
          <Text style={styles.copyLinkText}>Copy Link</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.shareButton}
          onPress={handleShare}
          disabled={sharing}
        >
          {sharing ? (
            <ActivityIndicator size="small" color="#667eea" />
          ) : (
            <>
              <Ionicons name="share-social" size={18} color="#667eea" />
              <Text style={styles.shareText}>Share</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  giftIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  subtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  codeSection: {
    marginBottom: 16,
  },
  codeLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  codeText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#34C759',
    letterSpacing: 3,
  },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 16,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
  },
  statLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  copyLinkButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    borderRadius: 10,
    paddingVertical: 12,
  },
  copyLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  shareButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingVertical: 12,
  },
  shareText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  // Compact styles
  compactContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  compactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#667eea',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  compactSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  compactShareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(52,199,89,0.15)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  compactShareText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#34C759',
  },
});
