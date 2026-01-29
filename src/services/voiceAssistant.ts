import * as Linking from 'expo-linking';
import { Platform, Alert } from 'react-native';
import { supabase } from './supabase';

// Voice command types supported by the app
export type VoiceCommandType = 
  | 'find_games'
  | 'upcoming_runs'
  | 'check_in'
  | 'create_run'
  | 'view_facility'
  | 'view_friends'
  | 'view_notifications';

export interface VoiceShortcut {
  id: string;
  type: VoiceCommandType;
  phrase: string;
  title: string;
  description: string;
  icon: string;
  deepLink: string;
  isEnabled: boolean;
}

// Available shortcuts that can be added to Siri/Google Assistant
export const AVAILABLE_SHORTCUTS: Omit<VoiceShortcut, 'id' | 'isEnabled'>[] = [
  {
    type: 'find_games',
    phrase: 'Find pickup games',
    title: 'Find Games Near Me',
    description: 'Search for pickup games happening nearby',
    icon: 'basketball-outline',
    deepLink: 'pullup://home?action=find_games',
  },
  {
    type: 'upcoming_runs',
    phrase: 'Show my upcoming runs',
    title: 'My Upcoming Runs',
    description: 'View your upcoming scheduled games',
    icon: 'calendar-outline',
    deepLink: 'pullup://bookings',
  },
  {
    type: 'check_in',
    phrase: 'Check in to my game',
    title: 'Check In',
    description: 'Check in to your current or next game',
    icon: 'location-outline',
    deepLink: 'pullup://checkin',
  },
  {
    type: 'create_run',
    phrase: 'Create a new run',
    title: 'Create a Run',
    description: 'Start organizing a new pickup game',
    icon: 'add-circle-outline',
    deepLink: 'pullup://create-run',
  },
  {
    type: 'view_facility',
    phrase: 'Find nearby courts',
    title: 'Nearby Courts',
    description: 'Browse sports facilities near you',
    icon: 'map-outline',
    deepLink: 'pullup://home?action=facilities',
  },
  {
    type: 'view_friends',
    phrase: 'Show my sports friends',
    title: 'My Friends',
    description: 'View your friends and their activity',
    icon: 'people-outline',
    deepLink: 'pullup://friends',
  },
  {
    type: 'view_notifications',
    phrase: 'Check my notifications',
    title: 'Notifications',
    description: 'View your latest notifications',
    icon: 'notifications-outline',
    deepLink: 'pullup://notifications',
  },
];

// Siri-specific phrases that sound natural
export const SIRI_SUGGESTED_PHRASES: Record<VoiceCommandType, string[]> = {
  find_games: [
    'Find pickup games',
    'Show me games nearby',
    'Find basketball near me',
    'What games are happening today',
  ],
  upcoming_runs: [
    'Show my upcoming runs',
    'What games am I playing',
    'My scheduled games',
    'When is my next game',
  ],
  check_in: [
    'Check in to my game',
    'I arrived at my game',
    'Check in on PullUp',
  ],
  create_run: [
    'Create a new run',
    'Start a pickup game',
    'Organize a game',
  ],
  view_facility: [
    'Find nearby courts',
    'Show basketball courts',
    'Where can I play',
  ],
  view_friends: [
    'Show my sports friends',
    'Who are my teammates',
    'My PullUp friends',
  ],
  view_notifications: [
    'Check my notifications',
    'Any game updates',
    'PullUp notifications',
  ],
};

/**
 * Get the deep link URL for the app
 */
export function getAppDeepLink(path: string): string {
  return Linking.createURL(path);
}

/**
 * Parse incoming deep link and extract action
 */
export function parseDeepLink(url: string): {
  action: VoiceCommandType | null;
  params: Record<string, string>;
} {
  try {
    const parsed = Linking.parse(url);
    const path = parsed.path || '';
    const params = (parsed.queryParams || {}) as Record<string, string>;
    
    // Map paths to actions
    let action: VoiceCommandType | null = null;
    
    if (path.includes('home') && params.action === 'find_games') {
      action = 'find_games';
    } else if (path.includes('home') && params.action === 'facilities') {
      action = 'view_facility';
    } else if (path.includes('bookings')) {
      action = 'upcoming_runs';
    } else if (path.includes('checkin')) {
      action = 'check_in';
    } else if (path.includes('create-run')) {
      action = 'create_run';
    } else if (path.includes('friends')) {
      action = 'view_friends';
    } else if (path.includes('notifications')) {
      action = 'view_notifications';
    }
    
    return { action, params };
  } catch (error) {
    console.error('Error parsing deep link:', error);
    return { action: null, params: {} };
  }
}

/**
 * Generate Siri Shortcut configuration for iOS
 * This creates the data needed for the Shortcuts app
 */
export function generateSiriShortcutConfig(shortcut: Omit<VoiceShortcut, 'id' | 'isEnabled'>) {
  return {
    activityType: `com.pullup.app.${shortcut.type}`,
    title: shortcut.title,
    suggestedInvocationPhrase: shortcut.phrase,
    userInfo: {
      type: shortcut.type,
      deepLink: shortcut.deepLink,
    },
    isEligibleForSearch: true,
    isEligibleForPrediction: true,
    persistentIdentifier: `pullup-${shortcut.type}`,
    description: shortcut.description,
  };
}

/**
 * Generate Android App Shortcut configuration
 */
export function generateAndroidShortcutConfig(shortcut: Omit<VoiceShortcut, 'id' | 'isEnabled'>) {
  return {
    id: `pullup_${shortcut.type}`,
    shortLabel: shortcut.title,
    longLabel: shortcut.description,
    intent: {
      action: 'android.intent.action.VIEW',
      data: shortcut.deepLink,
    },
  };
}

/**
 * Instructions for adding Siri Shortcuts manually
 */
export function getSiriSetupInstructions(shortcut: Omit<VoiceShortcut, 'id' | 'isEnabled'>): string {
  return `To add "${shortcut.title}" to Siri:

1. Open the Shortcuts app on your iPhone
2. Tap the "+" button to create a new shortcut
3. Search for "Open URL" action and add it
4. Enter the URL: ${shortcut.deepLink}
5. Tap the shortcut name at the top
6. Choose "Add to Siri"
7. Record your phrase: "${shortcut.phrase}"
8. Tap "Done"

Now you can say "Hey Siri, ${shortcut.phrase}" to open PullUp!`;
}

/**
 * Instructions for adding Google Assistant routines
 */
export function getGoogleAssistantSetupInstructions(shortcut: Omit<VoiceShortcut, 'id' | 'isEnabled'>): string {
  return `To add "${shortcut.title}" to Google Assistant:

1. Open the Google app on your Android device
2. Tap your profile picture → Settings → Google Assistant
3. Tap "Routines" then the "+" button
4. Under "When", add a voice command: "${shortcut.phrase}"
5. Under "Then", choose "Open app" and select "PullUp"
6. Save the routine

Now you can say "Hey Google, ${shortcut.phrase}" to open PullUp!`;
}

/**
 * Show setup instructions based on platform
 */
export function showVoiceSetupInstructions(shortcut: Omit<VoiceShortcut, 'id' | 'isEnabled'>) {
  const instructions = Platform.OS === 'ios' 
    ? getSiriSetupInstructions(shortcut)
    : getGoogleAssistantSetupInstructions(shortcut);
  
  Alert.alert(
    Platform.OS === 'ios' ? 'Add to Siri' : 'Add to Google Assistant',
    instructions,
    [
      { text: 'Copy URL', onPress: () => copyToClipboard(shortcut.deepLink) },
      { text: 'OK' },
    ]
  );
}

/**
 * Copy text to clipboard
 */
async function copyToClipboard(text: string) {
  try {
    const Clipboard = await import('expo-clipboard');
    await Clipboard.setStringAsync(text);
    Alert.alert('Copied', 'Deep link URL copied to clipboard');
  } catch (error) {
    console.error('Error copying to clipboard:', error);
  }
}

/**
 * Get user's saved voice shortcuts preferences
 */
export async function getUserVoiceShortcuts(userId: string): Promise<VoiceShortcut[]> {
  try {
    const { data, error } = await supabase
      .from('user_voice_shortcuts')
      .select('*')
      .eq('user_id', userId);

    if (error) throw error;

    // Merge with available shortcuts
    return AVAILABLE_SHORTCUTS.map((shortcut, index) => {
      const saved = data?.find(s => s.shortcut_type === shortcut.type);
      return {
        ...shortcut,
        id: saved?.id || `temp-${index}`,
        isEnabled: saved?.is_enabled ?? false,
        phrase: saved?.custom_phrase || shortcut.phrase,
      };
    });
  } catch (error) {
    console.error('Error fetching voice shortcuts:', error);
    // Return defaults if fetch fails
    return AVAILABLE_SHORTCUTS.map((shortcut, index) => ({
      ...shortcut,
      id: `temp-${index}`,
      isEnabled: false,
    }));
  }
}

/**
 * Save user's voice shortcut preference
 */
export async function saveVoiceShortcut(
  userId: string,
  shortcutType: VoiceCommandType,
  isEnabled: boolean,
  customPhrase?: string
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('user_voice_shortcuts')
      .upsert({
        user_id: userId,
        shortcut_type: shortcutType,
        is_enabled: isEnabled,
        custom_phrase: customPhrase,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,shortcut_type',
      });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error saving voice shortcut:', error);
    return false;
  }
}

/**
 * Check if voice assistant features are available on this device
 */
export function isVoiceAssistantAvailable(): boolean {
  // Voice features are available on iOS 12+ and Android 7+
  // For now, we'll assume it's available on mobile platforms
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

/**
 * Get the voice assistant name for the current platform
 */
export function getVoiceAssistantName(): string {
  return Platform.OS === 'ios' ? 'Siri' : 'Google Assistant';
}

/**
 * Get all phrase suggestions for a shortcut type
 */
export function getPhraseSuggestions(type: VoiceCommandType): string[] {
  return SIRI_SUGGESTED_PHRASES[type] || [];
}

/**
 * Donate a shortcut to Siri (iOS only)
 * This helps Siri learn about the app's capabilities
 * Note: In a production app, this would use native modules
 */
export async function donateShortcutToSiri(type: VoiceCommandType): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  
  // In a production app with native modules, this would call:
  // NativeModules.SiriShortcuts.donateShortcut(config)
  
  console.log(`[Siri] Donating shortcut: ${type}`);
  return true;
}

/**
 * Handle incoming voice command
 */
export interface VoiceCommandHandler {
  (command: VoiceCommandType, params: Record<string, string>): void;
}

let commandHandler: VoiceCommandHandler | null = null;

export function setVoiceCommandHandler(handler: VoiceCommandHandler) {
  commandHandler = handler;
}

export function handleVoiceCommand(command: VoiceCommandType, params: Record<string, string>) {
  if (commandHandler) {
    commandHandler(command, params);
  } else {
    console.warn('No voice command handler registered');
  }
}
