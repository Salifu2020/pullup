import { Share, Linking, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Run, User } from '../types';
import { emojiForStoredSportType } from '../constants/sportTypes';
import { getFacilityShareWebUrl, getRunShareWebUrl } from '../utils/shareLinks';
import { UserStatistics } from './userStatistics';

// Social media platform types
export type SocialPlatform = 
  | 'native'      // Native share sheet
  | 'twitter'     // Twitter/X
  | 'facebook'    // Facebook
  | 'whatsapp'    // WhatsApp
  | 'telegram'    // Telegram
  | 'instagram'   // Instagram (copy to clipboard, open app)
  | 'sms'         // SMS/Messages
  | 'email'       // Email
  | 'copy';       // Copy to clipboard

// Content types that can be shared
export type ShareContentType = 
  | 'run'           // Share a run/game
  | 'stats'         // Share user statistics
  | 'achievement'   // Share an achievement
  | 'check_in'      // Share a check-in
  | 'profile'       // Share profile
  | 'facility';     // Share a facility

export interface ShareContent {
  title: string;
  message: string;
  url?: string;
  hashtags?: string[];
}

export interface ShareRunOptions {
  run: Run;
  facilityName: string;
  address?: string | null;
  playerCount?: number;
  isHost?: boolean;
}

export interface ShareStatsOptions {
  user: User;
  stats: UserStatistics;
  highlightStat?: 'runs' | 'streak' | 'attendance' | 'checkIns';
}

export interface ShareCheckInOptions {
  run: Run;
  facilityName: string;
  sportType: string;
}

export interface ShareAchievementOptions {
  achievementName: string;
  achievementDescription: string;
  userName?: string;
}

export interface ShareFacilityOptions {
  facilityId: string;
  facilityName: string;
  sportType: string;
  address?: string;
  rating?: number;
}

// Platform configurations
const PLATFORM_CONFIGS = {
  twitter: {
    name: 'Twitter/X',
    icon: 'logo-twitter',
    color: '#1DA1F2',
    urlScheme: 'twitter://post?message=',
    webUrl: 'https://twitter.com/intent/tweet?text=',
  },
  facebook: {
    name: 'Facebook',
    icon: 'logo-facebook',
    color: '#1877F2',
    urlScheme: 'fb://facewebmodal/f?href=',
    webUrl: 'https://www.facebook.com/sharer/sharer.php?quote=',
  },
  whatsapp: {
    name: 'WhatsApp',
    icon: 'logo-whatsapp',
    color: '#25D366',
    urlScheme: 'whatsapp://send?text=',
    webUrl: 'https://wa.me/?text=',
  },
  telegram: {
    name: 'Telegram',
    icon: 'paper-plane',
    color: '#0088CC',
    urlScheme: 'tg://msg?text=',
    webUrl: 'https://t.me/share/url?text=',
  },
  instagram: {
    name: 'Instagram',
    icon: 'logo-instagram',
    color: '#E4405F',
    urlScheme: 'instagram://',
    webUrl: 'https://instagram.com',
  },
  sms: {
    name: 'Messages',
    icon: 'chatbubble',
    color: '#34C759',
    urlScheme: Platform.OS === 'ios' ? 'sms:&body=' : 'sms:?body=',
    webUrl: '',
  },
  email: {
    name: 'Email',
    icon: 'mail',
    color: '#34C759',
    urlScheme: 'mailto:?subject=PullUp&body=',
    webUrl: 'mailto:?subject=PullUp&body=',
  },
  copy: {
    name: 'Copy Link',
    icon: 'copy',
    color: '#8E8E93',
    urlScheme: '',
    webUrl: '',
  },
  native: {
    name: 'More',
    icon: 'share-outline',
    color: '#34C759',
    urlScheme: '',
    webUrl: '',
  },
};

export function getPlatformConfig(platform: SocialPlatform) {
  return PLATFORM_CONFIGS[platform];
}

export function getAllPlatforms(): SocialPlatform[] {
  return ['whatsapp', 'twitter', 'facebook', 'telegram', 'instagram', 'sms', 'email', 'copy', 'native'];
}

// Default hashtags for PullUp
const DEFAULT_HASHTAGS = ['PullUp', 'PickupGames', 'Sports'];

/**
 * Generate share content for a run
 */
export function generateRunShareContent(options: ShareRunOptions): ShareContent {
  const { run, facilityName, address, playerCount, isHost } = options;
  const start = new Date(run.start_time);
  
  const date = start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const time = start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const url = getRunShareWebUrl(run.id);

  const hostText = isHost ? "I'm hosting" : "Join me for";
  const spotsText = playerCount !== undefined && run.max_players 
    ? ` (${run.max_players - playerCount} spots left!)` 
    : '';
  
  const message = `${hostText} ${run.format} at ${facilityName} on ${date} at ${time}${spotsText}${address ? `\n📍 ${address}` : ''}\n\nJoin on PullUp: ${url}`;

  return {
    title: `${run.format} at ${facilityName}`,
    message,
    url,
    hashtags: [...DEFAULT_HASHTAGS, run.format.replace(/\s+/g, '')],
  };
}

/**
 * Generate share content for user statistics
 */
export function generateStatsShareContent(options: ShareStatsOptions): ShareContent {
  const { user, stats, highlightStat } = options;
  const userName = user.name || 'A PullUp player';

  let message = '';
  let title = '';

  switch (highlightStat) {
    case 'streak':
      title = `${stats.currentStreak} Week Streak! 🔥`;
      message = `${userName} is on a ${stats.currentStreak}-week playing streak on PullUp!\n\n📊 Stats:\n• ${stats.totalRuns} total runs\n• ${stats.checkIns} check-ins\n• ${stats.attendanceRate}% attendance rate\n\nJoin me on PullUp and let's play!`;
      break;
    case 'attendance':
      title = `${stats.attendanceRate}% Attendance Rate! ⭐`;
      message = `${userName} has a ${stats.attendanceRate}% attendance rate on PullUp!\n\n📊 Stats:\n• ${stats.totalRuns} runs joined\n• ${stats.checkIns} check-ins\n• ${stats.currentStreak} week streak\n\nJoin me on PullUp!`;
      break;
    case 'checkIns':
      title = `${stats.checkIns} Check-ins! ✅`;
      message = `${userName} has checked in ${stats.checkIns} times on PullUp!\n\n📊 Stats:\n• ${stats.totalRuns} total runs\n• ${stats.currentStreak} week streak\n• ${stats.attendanceRate}% attendance\n\nLet's play together on PullUp!`;
      break;
    case 'runs':
    default:
      title = `${stats.totalRuns} Runs Played! 🏆`;
      message = `${userName} has played ${stats.totalRuns} runs on PullUp!\n\n📊 Stats:\n• ${stats.checkIns} check-ins\n• ${stats.currentStreak} week streak\n• ${stats.attendanceRate}% attendance rate\n\nJoin me on PullUp!`;
      break;
  }

  // Add favorite sport if available
  if (stats.sportTypeStats.length > 0) {
    const favSport = stats.sportTypeStats[0];
    message += `\n\n🏅 Favorite sport: ${favSport.sportType} (${favSport.count} games)`;
  }

  return {
    title,
    message,
    hashtags: [...DEFAULT_HASHTAGS, 'MyStats'],
  };
}

/**
 * Generate share content for a check-in
 */
export function generateCheckInShareContent(options: ShareCheckInOptions): ShareContent {
  const { run, facilityName, sportType } = options;
  const time = new Date(run.start_time).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const sportEmoji = getSportEmoji(sportType);
  const message = `${sportEmoji} Just pulled up to ${facilityName} for some ${sportType}! Game time: ${time}\n\n#PullUp #LetsPlay`;

  return {
    title: `Checked in at ${facilityName}`,
    message,
    hashtags: [...DEFAULT_HASHTAGS, sportType.replace(/\s+/g, ''), 'JustPulledUp'],
  };
}

/**
 * Generate share content for an achievement
 */
export function generateAchievementShareContent(options: ShareAchievementOptions): ShareContent {
  const { achievementName, achievementDescription, userName } = options;
  const name = userName || 'I';

  const message = `🏆 Achievement Unlocked!\n\n${name} just earned "${achievementName}" on PullUp!\n\n${achievementDescription}\n\nJoin PullUp and start earning achievements!`;

  return {
    title: `Achievement: ${achievementName}`,
    message,
    hashtags: [...DEFAULT_HASHTAGS, 'Achievement', achievementName.replace(/\s+/g, '')],
  };
}

/**
 * Generate share content for a facility
 */
export function generateFacilityShareContent(options: ShareFacilityOptions): ShareContent {
  const { facilityId, facilityName, sportType, address, rating } = options;
  const sportEmoji = getSportEmoji(sportType);
  
  const url = getFacilityShareWebUrl(facilityId);

  let message = `${sportEmoji} Check out ${facilityName} on PullUp!`;
  if (rating) {
    message += `\n⭐ ${rating.toFixed(1)} rating`;
  }
  if (address) {
    message += `\n📍 ${address}`;
  }
  message += `\n\nFind runs and games here: ${url}`;

  return {
    title: facilityName,
    message,
    url,
    hashtags: [...DEFAULT_HASHTAGS, sportType.replace(/\s+/g, '')],
  };
}

/**
 * Share to a specific platform
 */
export async function shareToplatform(
  platform: SocialPlatform,
  content: ShareContent
): Promise<{ success: boolean; error?: string }> {
  const { message, url, hashtags } = content;
  
  try {
    switch (platform) {
      case 'native':
        return shareNative(content);
      
      case 'copy':
        return copyToClipboard(content);
      
      case 'twitter':
        return shareToTwitter(content);
      
      case 'facebook':
        return shareToFacebook(content);
      
      case 'whatsapp':
        return shareToWhatsApp(content);
      
      case 'telegram':
        return shareToTelegram(content);
      
      case 'instagram':
        return shareToInstagram(content);
      
      case 'sms':
        return shareViaSMS(content);
      
      case 'email':
        return shareViaEmail(content);
      
      default:
        return shareNative(content);
    }
  } catch (error: any) {
    console.error(`Error sharing to ${platform}:`, error);
    return { success: false, error: error.message || 'Failed to share' };
  }
}

/**
 * Native share sheet
 */
async function shareNative(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  try {
    const result = await Share.share({
      title: content.title,
      message: content.message,
      url: content.url,
    });
    
    return { 
      success: result.action === Share.sharedAction,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Copy to clipboard
 */
async function copyToClipboard(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  try {
    const textToCopy = content.url || content.message;
    await Clipboard.setStringAsync(textToCopy);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Share to Twitter/X
 */
async function shareToTwitter(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  const { message, hashtags } = content;
  const hashtagString = hashtags?.map(h => `#${h}`).join(' ') || '';
  const tweetText = `${message}\n\n${hashtagString}`;
  const encodedText = encodeURIComponent(tweetText);
  
  // Try app first, then web
  const appUrl = `twitter://post?message=${encodedText}`;
  const webUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
  
  const canOpenApp = await Linking.canOpenURL(appUrl);
  if (canOpenApp) {
    await Linking.openURL(appUrl);
    return { success: true };
  }
  
  await Linking.openURL(webUrl);
  return { success: true };
}

/**
 * Share to Facebook
 */
async function shareToFacebook(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  const { message, url } = content;
  const encodedMessage = encodeURIComponent(message);
  const encodedUrl = url ? encodeURIComponent(url) : '';
  
  // Facebook prefers sharing URLs
  const webUrl = url 
    ? `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedMessage}`
    : `https://www.facebook.com/sharer/sharer.php?quote=${encodedMessage}`;
  
  await Linking.openURL(webUrl);
  return { success: true };
}

/**
 * Share to WhatsApp
 */
async function shareToWhatsApp(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  const { message } = content;
  const encodedMessage = encodeURIComponent(message);
  
  const appUrl = `whatsapp://send?text=${encodedMessage}`;
  const webUrl = `https://wa.me/?text=${encodedMessage}`;
  
  const canOpenApp = await Linking.canOpenURL(appUrl);
  if (canOpenApp) {
    await Linking.openURL(appUrl);
    return { success: true };
  }
  
  await Linking.openURL(webUrl);
  return { success: true };
}

/**
 * Share to Telegram
 */
async function shareToTelegram(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  const { message, url } = content;
  const encodedMessage = encodeURIComponent(message);
  const encodedUrl = url ? encodeURIComponent(url) : '';
  
  const webUrl = url 
    ? `https://t.me/share/url?url=${encodedUrl}&text=${encodedMessage}`
    : `https://t.me/share/url?text=${encodedMessage}`;
  
  await Linking.openURL(webUrl);
  return { success: true };
}

/**
 * Share to Instagram (copies to clipboard and opens app)
 * Instagram doesn't support direct text sharing, so we copy to clipboard
 */
async function shareToInstagram(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  // Copy message to clipboard first
  await Clipboard.setStringAsync(content.message);
  
  // Try to open Instagram app
  const appUrl = 'instagram://';
  const canOpenApp = await Linking.canOpenURL(appUrl);
  
  if (canOpenApp) {
    await Linking.openURL(appUrl);
    return { success: true };
  }
  
  // Open Instagram website if app not installed
  await Linking.openURL('https://instagram.com');
  return { success: true };
}

/**
 * Share via SMS
 */
async function shareViaSMS(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  const { message } = content;
  const encodedMessage = encodeURIComponent(message);
  
  const smsUrl = Platform.OS === 'ios' 
    ? `sms:&body=${encodedMessage}`
    : `sms:?body=${encodedMessage}`;
  
  await Linking.openURL(smsUrl);
  return { success: true };
}

/**
 * Share via Email
 */
async function shareViaEmail(content: ShareContent): Promise<{ success: boolean; error?: string }> {
  const { title, message } = content;
  const encodedSubject = encodeURIComponent(title);
  const encodedBody = encodeURIComponent(message);
  
  const emailUrl = `mailto:?subject=${encodedSubject}&body=${encodedBody}`;
  
  await Linking.openURL(emailUrl);
  return { success: true };
}

/**
 * Get emoji for sport type
 */
function getSportEmoji(sportType: string): string {
  const hosted = emojiForStoredSportType(sportType);
  if (hosted) return hosted;

  const sportEmojis: Record<string, string> = {
    basketball: '🏀',
    soccer: '⚽',
    football: '🏈',
    tennis: '🎾',
    volleyball: '🏐',
    baseball: '⚾',
    softball: '🥎',
    hockey: '🏒',
    golf: '⛳',
    swimming: '🏊',
    running: '🏃',
    cycling: '🚴',
    boxing: '🥊',
    martial_arts: '🥋',
    skateboarding: '🛹',
    surfing: '🏄',
    skiing: '⛷️',
    snowboarding: '🏂',
    yoga: '🧘',
    gym: '🏋️',
    pickleball: '🏓',
    badminton: '🏸',
    cricket: '🏏',
    rugby: '🏉',
    lacrosse: '🥍',
    frisbee: '🥏',
  };

  return sportEmojis[sportType.toLowerCase()] || '🏆';
}

/**
 * Check if a platform app is available
 */
export async function isPlatformAvailable(platform: SocialPlatform): Promise<boolean> {
  const config = PLATFORM_CONFIGS[platform];
  if (!config.urlScheme) return true;
  
  try {
    return await Linking.canOpenURL(config.urlScheme);
  } catch {
    return false;
  }
}
