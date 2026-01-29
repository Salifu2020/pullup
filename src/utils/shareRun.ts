import { Share } from 'react-native';
import * as Linking from 'expo-linking';
import { Run } from '../types';
import {
  generateRunShareContent,
  generateCheckInShareContent,
  ShareContent,
  SocialPlatform,
  shareToplatform,
} from '../services/socialShare';

export interface ShareRunOptions {
  run: Run;
  facilityName: string;
  address?: string | null;
  playerCount?: number;
  isHost?: boolean;
}

/**
 * Legacy share function - uses native share sheet
 */
export async function shareRun({ run, facilityName, address, playerCount, isHost }: ShareRunOptions) {
  const content = generateRunShareContent({
    run,
    facilityName,
    address,
    playerCount,
    isHost,
  });

  return Share.share({
    title: content.title,
    message: content.message,
    url: content.url,
  });
}

/**
 * Get share content for a run (used with ShareSheet component)
 */
export function getRunShareContent(options: ShareRunOptions): ShareContent {
  return generateRunShareContent(options);
}

/**
 * Share run to a specific platform
 */
export async function shareRunToPlatform(
  options: ShareRunOptions,
  platform: SocialPlatform
): Promise<{ success: boolean; error?: string }> {
  const content = generateRunShareContent(options);
  return shareToplatform(platform, content);
}

/**
 * Get share content for a check-in
 */
export function getCheckInShareContent(
  run: Run,
  facilityName: string,
  sportType: string
): ShareContent {
  return generateCheckInShareContent({
    run,
    facilityName,
    sportType,
  });
}

/**
 * Share check-in to a specific platform
 */
export async function shareCheckIn(
  run: Run,
  facilityName: string,
  sportType: string,
  platform: SocialPlatform = 'native'
): Promise<{ success: boolean; error?: string }> {
  const content = generateCheckInShareContent({
    run,
    facilityName,
    sportType,
  });
  return shareToplatform(platform, content);
}
