import { Linking, Platform, Alert } from 'react-native';
import { supabase } from './supabase';

// Supported music platforms
export type MusicPlatform = 'spotify' | 'audiomack' | 'apple_music';

export interface MusicPlaylist {
  id: string;
  platform: MusicPlatform;
  playlistId: string;
  playlistUrl: string;
  name: string;
  description?: string;
  imageUrl?: string;
  trackCount?: number;
  creatorName?: string;
  isPublic: boolean;
}

export interface UserMusicProfile {
  id: string;
  userId: string;
  platform: MusicPlatform;
  username?: string;
  profileUrl?: string;
  isConnected: boolean;
  connectedAt?: string;
}

export interface RunPlaylist {
  id: string;
  runId: string;
  userId: string;
  platform: MusicPlatform;
  playlistId: string;
  playlistUrl: string;
  playlistName: string;
  playlistImage?: string;
  description?: string;
  createdAt: string;
  user?: {
    id: string;
    name?: string;
    avatar_url?: string;
  };
}

// Platform configuration
export const MUSIC_PLATFORMS: Record<MusicPlatform, {
  name: string;
  icon: string;
  color: string;
  urlScheme: string;
  webUrl: string;
  playlistRegex: RegExp;
}> = {
  spotify: {
    name: 'Spotify',
    icon: 'musical-notes',
    color: '#1DB954',
    urlScheme: 'spotify://',
    webUrl: 'https://open.spotify.com',
    playlistRegex: /(?:spotify\.com\/playlist\/|spotify:playlist:)([a-zA-Z0-9]+)/,
  },
  audiomack: {
    name: 'Audiomack',
    icon: 'musical-notes',
    color: '#FFA200',
    urlScheme: 'audiomack://',
    webUrl: 'https://audiomack.com',
    playlistRegex: /audiomack\.com\/([^\/]+)\/playlist\/([^\/\?]+)/,
  },
  apple_music: {
    name: 'Apple Music',
    icon: 'musical-notes',
    color: '#FC3C44',
    urlScheme: 'music://',
    webUrl: 'https://music.apple.com',
    playlistRegex: /music\.apple\.com\/[a-z]{2}\/playlist\/[^\/]+\/([a-zA-Z0-9\.\-]+)/,
  },
};

// Curated game day playlists for different vibes
export const SUGGESTED_PLAYLISTS: {
  category: string;
  icon: string;
  playlists: Omit<MusicPlaylist, 'id'>[];
}[] = [
  {
    category: 'Hype & Energy',
    icon: 'flash',
    playlists: [
      {
        platform: 'spotify',
        playlistId: '37i9dQZF1DX4eRPd9frC1m',
        playlistUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4eRPd9frC1m',
        name: 'Hype',
        description: 'Get hyped for game day',
        isPublic: true,
      },
      {
        platform: 'spotify',
        playlistId: '37i9dQZF1DX76Wlfdnj7AP',
        playlistUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP',
        name: 'Beast Mode',
        description: 'Aggressive workout energy',
        isPublic: true,
      },
    ],
  },
  {
    category: 'Hip Hop',
    icon: 'headset',
    playlists: [
      {
        platform: 'spotify',
        playlistId: '37i9dQZF1DX0XUsuxWHRQd',
        playlistUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd',
        name: 'RapCaviar',
        description: 'New hip hop, every week',
        isPublic: true,
      },
      {
        platform: 'audiomack',
        playlistId: 'hip-hop-hot',
        playlistUrl: 'https://audiomack.com/audiomack/playlist/hip-hop-hot',
        name: 'Hip Hop Hot',
        description: 'Trending hip hop tracks',
        isPublic: true,
      },
    ],
  },
  {
    category: 'Warm Up',
    icon: 'fitness',
    playlists: [
      {
        platform: 'spotify',
        playlistId: '37i9dQZF1DX70RN3TfWWJh',
        playlistUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX70RN3TfWWJh',
        name: 'Cardio',
        description: 'High energy cardio beats',
        isPublic: true,
      },
    ],
  },
  {
    category: 'Chill',
    icon: 'cafe',
    playlists: [
      {
        platform: 'spotify',
        playlistId: '37i9dQZF1DX4WYpdgoIcn6',
        playlistUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6',
        name: 'Chill Hits',
        description: 'Kick back to the best chill tracks',
        isPublic: true,
      },
    ],
  },
];

/**
 * Parse a playlist URL to extract platform and ID
 */
export function parsePlaylistUrl(url: string): {
  platform: MusicPlatform | null;
  playlistId: string | null;
} {
  if (!url) return { platform: null, playlistId: null };
  for (const [platform, config] of Object.entries(MUSIC_PLATFORMS)) {
    const match = url.match(config.playlistRegex);
    if (match) {
      // For Audiomack, combine username and playlist slug
      if (platform === 'audiomack' && match[1] && match[2]) {
        return {
          platform: platform as MusicPlatform,
          playlistId: `${match[1]}/${match[2]}`,
        };
      }
      return {
        platform: platform as MusicPlatform,
        playlistId: match[1],
      };
    }
  }
  return { platform: null, playlistId: null };
}

/**
 * Build a playlist URL from platform and ID
 */
export function buildPlaylistUrl(platform: MusicPlatform, playlistId: string): string {
  switch (platform) {
    case 'spotify':
      return `https://open.spotify.com/playlist/${playlistId}`;
    case 'audiomack':
      return `https://audiomack.com/${playlistId}`;
    case 'apple_music':
      return `https://music.apple.com/playlist/${playlistId}`;
    default:
      return '';
  }
}

/**
 * Open a playlist in the native app or browser
 */
export async function openPlaylist(
  platform: MusicPlatform,
  playlistUrl: string
): Promise<boolean> {
  if (!playlistUrl) {
    console.warn('openPlaylist called with undefined URL');
    return false;
  }
  const config = MUSIC_PLATFORMS[platform];
  
  try {
    // Try to open in native app first
    const appUrl = getAppDeepLink(platform, playlistUrl);
    const canOpen = await Linking.canOpenURL(appUrl);
    
    if (canOpen) {
      await Linking.openURL(appUrl);
      return true;
    }
    
    // Fall back to web URL
    await Linking.openURL(playlistUrl);
    return true;
  } catch (error) {
    console.error('Error opening playlist:', error);
    // Last resort - open web URL
    try {
      await Linking.openURL(playlistUrl);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Get deep link for native app
 */
function getAppDeepLink(platform: MusicPlatform, webUrl: string): string {
  const { platform: parsedPlatform, playlistId } = parsePlaylistUrl(webUrl);
  
  if (!playlistId) return webUrl;
  
  switch (platform) {
    case 'spotify':
      return `spotify:playlist:${playlistId}`;
    case 'audiomack':
      return `audiomack://playlist/${playlistId}`;
    case 'apple_music':
      return `music://music.apple.com/playlist/${playlistId}`;
    default:
      return webUrl;
  }
}

/**
 * Check if a music app is installed
 */
export async function isMusicAppInstalled(platform: MusicPlatform): Promise<boolean> {
  const config = MUSIC_PLATFORMS[platform];
  try {
    return await Linking.canOpenURL(config.urlScheme);
  } catch {
    return false;
  }
}

/**
 * Get playlists for a run
 */
export async function getRunPlaylists(runId: string): Promise<RunPlaylist[]> {
  try {
    const { data, error } = await supabase
      .from('run_playlists')
      .select(`
        *,
        user:users(id, name, avatar_url)
      `)
      .eq('run_id', runId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id,
      runId: row.run_id,
      userId: row.user_id,
      platform: row.platform,
      playlistId: row.playlist_id,
      playlistUrl: row.playlist_url,
      playlistName: row.playlist_name,
      playlistImage: row.playlist_image,
      description: row.description,
      createdAt: row.created_at,
      user: row.user,
    }));
  } catch (error) {
    console.error('Error fetching run playlists:', error);
    return [];
  }
}

/**
 * Add a playlist to a run
 */
export async function addPlaylistToRun(
  runId: string,
  userId: string,
  playlistData: {
    platform: MusicPlatform;
    playlistUrl: string;
    playlistName: string;
    playlistImage?: string;
    description?: string;
  }
): Promise<RunPlaylist | null> {
  try {
    const { platform, playlistId } = parsePlaylistUrl(playlistData.playlistUrl);
    
    if (!platform || !playlistId) {
      throw new Error('Invalid playlist URL');
    }

    const { data, error } = await supabase
      .from('run_playlists')
      .insert({
        run_id: runId,
        user_id: userId,
        platform: playlistData.platform,
        playlist_id: playlistId,
        playlist_url: playlistData.playlistUrl,
        playlist_name: playlistData.playlistName,
        playlist_image: playlistData.playlistImage,
        description: playlistData.description,
      })
      .select(`
        *,
        user:users(id, name, avatar_url)
      `)
      .single();

    if (error) throw error;
    const row = data as any;
    return {
      id: row.id,
      runId: row.run_id,
      userId: row.user_id,
      platform: row.platform,
      playlistId: row.playlist_id,
      playlistUrl: row.playlist_url,
      playlistName: row.playlist_name,
      playlistImage: row.playlist_image,
      description: row.description,
      createdAt: row.created_at,
      user: row.user,
    };
  } catch (error) {
    console.error('Error adding playlist to run:', error);
    throw error;
  }
}

/**
 * Remove a playlist from a run
 */
export async function removePlaylistFromRun(
  playlistId: string,
  userId: string
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('run_playlists')
      .delete()
      .eq('id', playlistId)
      .eq('user_id', userId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error removing playlist from run:', error);
    return false;
  }
}

/**
 * Get user's music profile
 */
export async function getUserMusicProfile(userId: string): Promise<UserMusicProfile[]> {
  try {
    const { data, error } = await supabase
      .from('user_music_profiles')
      .select('*')
      .eq('user_id', userId);

    if (error) throw error;
    return (data || []) as UserMusicProfile[];
  } catch (error) {
    console.error('Error fetching music profile:', error);
    return [];
  }
}

/**
 * Save user's music profile for a platform
 */
export async function saveUserMusicProfile(
  userId: string,
  platform: MusicPlatform,
  profileData: {
    username?: string;
    profileUrl?: string;
    isConnected: boolean;
  }
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('user_music_profiles')
      .upsert({
        user_id: userId,
        platform,
        username: profileData.username,
        profile_url: profileData.profileUrl,
        is_connected: profileData.isConnected,
        connected_at: profileData.isConnected ? new Date().toISOString() : null,
      }, {
        onConflict: 'user_id,platform',
      });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error saving music profile:', error);
    return false;
  }
}

/**
 * Disconnect a music platform
 */
export async function disconnectMusicPlatform(
  userId: string,
  platform: MusicPlatform
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('user_music_profiles')
      .update({
        is_connected: false,
        username: null,
        profile_url: null,
        connected_at: null,
      })
      .eq('user_id', userId)
      .eq('platform', platform);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error disconnecting music platform:', error);
    return false;
  }
}

/**
 * Get recent playlists shared by the user
 */
export async function getUserSharedPlaylists(userId: string, limit = 10): Promise<RunPlaylist[]> {
  try {
    const { data, error } = await supabase
      .from('run_playlists')
      .select(`
        *,
        run:runs(id, format, start_time, facility:facilities(name))
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id,
      runId: row.run_id,
      userId: row.user_id,
      platform: row.platform,
      playlistId: row.playlist_id,
      playlistUrl: row.playlist_url,
      playlistName: row.playlist_name,
      playlistImage: row.playlist_image,
      description: row.description,
      createdAt: row.created_at,
      user: row.user,
    }));
  } catch (error) {
    console.error('Error fetching user shared playlists:', error);
    return [];
  }
}

/**
 * Validate a playlist URL
 */
export function validatePlaylistUrl(url: string): {
  isValid: boolean;
  platform: MusicPlatform | null;
  error?: string;
} {
  if (!url || !url.trim()) {
    return { isValid: false, platform: null, error: 'Please enter a URL' };
  }

  const { platform, playlistId } = parsePlaylistUrl(url);

  if (!platform) {
    return {
      isValid: false,
      platform: null,
      error: 'Unsupported platform. Use Spotify, Audiomack, or Apple Music',
    };
  }

  if (!playlistId) {
    return {
      isValid: false,
      platform,
      error: 'Could not find playlist ID in URL',
    };
  }

  return { isValid: true, platform };
}

/**
 * Get platform info
 */
export function getPlatformInfo(platform: MusicPlatform) {
  return MUSIC_PLATFORMS[platform];
}

/**
 * Format platform name
 */
export function formatPlatformName(platform: MusicPlatform): string {
  return MUSIC_PLATFORMS[platform]?.name || platform;
}

/**
 * Get all available platforms
 */
export function getAvailablePlatforms(): MusicPlatform[] {
  return Object.keys(MUSIC_PLATFORMS) as MusicPlatform[];
}

/**
 * Share playlist to social media
 */
export async function sharePlaylist(playlist: RunPlaylist): Promise<boolean> {
  const platformName = formatPlatformName(playlist.platform);
  const message = `Check out this game day playlist on ${platformName}: "${playlist.playlistName}" 🎵🏀\n\n${playlist.playlistUrl}\n\n#PullUp #GameDay`;
  
  try {
    const Share = await import('react-native').then(m => m.Share);
    await Share.share({
      message,
      url: playlist.playlistUrl,
    });
    return true;
  } catch (error) {
    console.error('Error sharing playlist:', error);
    return false;
  }
}
