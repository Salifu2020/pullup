import { supabase } from './supabase';
import {
  ReferralCode,
  Referral,
  ReferralReward,
  ReferralMilestone,
  UserReferralStats,
  ReferralStatus,
} from '../types';
import * as Clipboard from 'expo-clipboard';
import { Share, Platform } from 'react-native';

// Deep link base URL (update this to your app's scheme/domain)
const APP_SCHEME = 'pullup://';
const WEB_URL = 'https://pullup.app'; // Replace with actual domain

/**
 * Ensure user has a referral code (creates one if missing)
 */
export async function ensureUserReferralCode(userId: string): Promise<ReferralCode> {
  const { data, error } = await supabase.rpc('ensure_user_referral_code', {
    p_user_id: userId,
  });

  if (error) {
    console.error('Error ensuring referral code:', error);
    throw error;
  }

  return data;
}

/**
 * Get the current user's referral code
 */
export async function getUserReferralCode(userId: string): Promise<ReferralCode | null> {
  // First ensure the user has a code
  try {
    return await ensureUserReferralCode(userId);
  } catch (error) {
    // Fallback to direct query if RPC fails
    const { data, error: queryError } = await supabase
      .from('referral_codes')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (queryError) {
      if (queryError.code === 'PGRST116') return null; // Not found
      console.error('Error fetching referral code:', queryError);
      throw queryError;
    }

    return data;
  }
}

/**
 * Get user's referral stats from the view
 */
export async function getUserReferralStats(userId: string): Promise<UserReferralStats | null> {
  // First ensure the user has a referral code
  await ensureUserReferralCode(userId);
  
  const { data, error } = await supabase
    .from('user_referral_stats')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    console.error('Error fetching referral stats:', error);
    throw error;
  }

  return data;
}

/**
 * Get all referrals made by a user
 */
export async function getUserReferrals(userId: string): Promise<Referral[]> {
  const { data, error } = await supabase
    .from('referrals')
    .select('*')
    .eq('referrer_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching user referrals:', error);
    throw error;
  }

  return data || [];
}

/**
 * Get all rewards for a user
 */
export async function getUserRewards(userId: string): Promise<ReferralReward[]> {
  const { data, error } = await supabase
    .from('referral_rewards')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching user rewards:', error);
    throw error;
  }

  return data || [];
}

/**
 * Get unclaimed rewards for a user
 */
export async function getUnclaimedRewards(userId: string): Promise<ReferralReward[]> {
  const { data, error } = await supabase
    .from('referral_rewards')
    .select('*')
    .eq('user_id', userId)
    .eq('is_claimed', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching unclaimed rewards:', error);
    throw error;
  }

  return data || [];
}

/**
 * Claim a reward
 */
export async function claimReward(rewardId: string): Promise<ReferralReward> {
  const { data, error } = await supabase
    .from('referral_rewards')
    .update({
      is_claimed: true,
      claimed_at: new Date().toISOString(),
    })
    .eq('id', rewardId)
    .select()
    .single();

  if (error) {
    console.error('Error claiming reward:', error);
    throw error;
  }

  return data;
}

/**
 * Get all milestones
 */
export async function getMilestones(): Promise<ReferralMilestone[]> {
  const { data, error } = await supabase
    .from('referral_milestones')
    .select('*')
    .eq('is_active', true)
    .order('referral_count', { ascending: true });

  if (error) {
    console.error('Error fetching milestones:', error);
    throw error;
  }

  return data || [];
}

/**
 * Apply a referral code for the current user
 */
export async function applyReferralCode(
  userId: string,
  code: string
): Promise<{ success: boolean; message: string; referrer_id?: string }> {
  const { data, error } = await supabase.rpc('apply_referral_code', {
    p_referred_user_id: userId,
    p_referral_code: code.toUpperCase(),
  });

  if (error) {
    console.error('Error applying referral code:', error);
    throw error;
  }

  return data;
}

/**
 * Look up a referral code (to validate before applying)
 */
export async function lookupReferralCode(code: string): Promise<ReferralCode | null> {
  const { data, error } = await supabase
    .from('referral_codes')
    .select('*')
    .eq('code', code.toUpperCase())
    .eq('is_active', true)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    console.error('Error looking up referral code:', error);
    throw error;
  }

  return data;
}

/**
 * Check if the current user was referred by someone
 */
export async function getUserReferrer(userId: string): Promise<Referral | null> {
  const { data, error } = await supabase
    .from('referrals')
    .select('*')
    .eq('referred_id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    console.error('Error fetching user referrer:', error);
    throw error;
  }

  return data;
}

/**
 * Generate referral share link
 */
export function getReferralLink(code: string): string {
  return `${WEB_URL}/join?ref=${code}`;
}

/**
 * Generate deep link for app
 */
export function getReferralDeepLink(code: string): string {
  return `${APP_SCHEME}join?ref=${code}`;
}

/**
 * Copy referral code to clipboard
 */
export async function copyReferralCode(code: string): Promise<void> {
  await Clipboard.setStringAsync(code);
}

/**
 * Copy referral link to clipboard
 */
export async function copyReferralLink(code: string): Promise<void> {
  const link = getReferralLink(code);
  await Clipboard.setStringAsync(link);
}

/**
 * Share referral code via native share sheet
 */
export async function shareReferralCode(
  code: string,
  username?: string
): Promise<boolean> {
  const link = getReferralLink(code);
  const message = username
    ? `Join me on PullUp! Use my referral code ${code} to sign up and we both get rewards. ${link}`
    : `Join PullUp and find pickup games near you! Use code ${code} when you sign up. ${link}`;

  try {
    const result = await Share.share(
      Platform.OS === 'ios'
        ? { message, url: link }
        : { message }
    );

    return result.action === Share.sharedAction;
  } catch (error) {
    console.error('Error sharing referral code:', error);
    return false;
  }
}

/**
 * Get reward type display info
 */
export function getRewardTypeInfo(type: string): { label: string; icon: string; color: string } {
  switch (type) {
    case 'referrer_bonus':
      return { label: 'Referral Bonus', icon: 'gift-outline', color: '#34C759' };
    case 'referee_bonus':
      return { label: 'Welcome Bonus', icon: 'star-outline', color: '#5856D6' };
    case 'milestone_bonus':
      return { label: 'Milestone Reward', icon: 'trophy-outline', color: '#FF9500' };
    default:
      return { label: 'Reward', icon: 'gift-outline', color: '#007AFF' };
  }
}

/**
 * Get status display info
 */
export function getReferralStatusInfo(status: ReferralStatus): { label: string; color: string; icon: string } {
  switch (status) {
    case 'pending':
      return { label: 'Pending', color: '#FF9500', icon: 'time-outline' };
    case 'completed':
      return { label: 'Completed', color: '#34C759', icon: 'checkmark-circle-outline' };
    case 'rewarded':
      return { label: 'Rewarded', color: '#007AFF', icon: 'gift-outline' };
    case 'expired':
      return { label: 'Expired', color: '#8E8E93', icon: 'close-circle-outline' };
    default:
      return { label: status, color: '#8E8E93', icon: 'help-circle-outline' };
  }
}

/**
 * Format reward value for display
 */
export function formatRewardValue(value: number): string {
  return `${value} pts`;
}

/**
 * Calculate progress to next milestone
 */
export function getNextMilestone(
  currentCount: number,
  milestones: ReferralMilestone[]
): { milestone: ReferralMilestone | null; progress: number } {
  const nextMilestone = milestones.find(m => m.referral_count > currentCount);
  
  if (!nextMilestone) {
    return { milestone: null, progress: 100 };
  }

  const prevMilestone = milestones
    .filter(m => m.referral_count <= currentCount)
    .pop();
  
  const start = prevMilestone?.referral_count || 0;
  const end = nextMilestone.referral_count;
  const progress = ((currentCount - start) / (end - start)) * 100;

  return { milestone: nextMilestone, progress: Math.min(100, Math.max(0, progress)) };
}
