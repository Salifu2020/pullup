import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../services/supabase';
import { SkillLevel } from '../types';
import {
  getUserReminderMinutes,
  updateUserReminderMinutes,
} from '../services/runReminders';
import { DEFAULT_REMINDER_MINUTES } from '../constants/reminders';
import { TABLES } from '../constants/supabaseTables';
import {
  isBiometricAvailable,
  isBiometricLoginEnabled,
  clearBiometricCredentials,
  getBiometricLabel,
  getBiometricIcon,
} from '../services/biometricAuth';
import { updateSkillLevel } from '../services/skillLevel';
import { lightHaptic, mediumHaptic, successHaptic } from '../utils/haptics';
import { useAppAlert } from './useAppAlert';

export function useSettingsScreen() {
  const router = useRouter();
  const { user: authUser, signOut, isAdmin } = useAuth();
  const { showError, showAlert } = useAppAlert();

  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [savingSkillLevel, setSavingSkillLevel] = useState(false);
  const [reminderMinutes, setReminderMinutes] = useState<number[]>(DEFAULT_REMINDER_MINUTES);
  const [savingReminders, setSavingReminders] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometrics');
  const [biometricIcon, setBiometricIcon] = useState('finger-print-outline');
  const [togglingBiometric, setTogglingBiometric] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    if (!authUser) return;
    try {
      const { data } = await supabase.from(TABLES.users).select('skill_level').eq('id', authUser.id).single();
      if (data?.skill_level) setSkillLevel(data.skill_level as SkillLevel);
    } catch {
      /* ignore */
    }
  }, [authUser]);

  const fetchReminders = useCallback(async () => {
    if (!authUser) return;
    try {
      const mins = await getUserReminderMinutes(authUser.id);
      setReminderMinutes(mins);
    } catch {
      /* ignore */
    }
  }, [authUser]);

  const fetchBiometrics = useCallback(async () => {
    try {
      const available = await isBiometricAvailable();
      setBiometricAvailable(available);
      if (available) {
        const enabled = await isBiometricLoginEnabled();
        setBiometricEnabled(enabled);
        const label = await getBiometricLabel();
        setBiometricLabel(label);
        const icon = await getBiometricIcon();
        setBiometricIcon(icon);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (authUser) {
      Promise.all([fetchProfile(), fetchReminders(), fetchBiometrics()]).finally(() => setLoading(false));
    }
  }, [authUser, fetchProfile, fetchReminders, fetchBiometrics]);

  const handleToggleBiometric = (value: boolean) => {
    if (!value) {
      Alert.alert(
        `Disable ${biometricLabel}?`,
        'You will need to enter your email and password to log in next time.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Disable',
            style: 'destructive',
            onPress: async () => {
              setTogglingBiometric(true);
              try {
                await clearBiometricCredentials();
                setBiometricEnabled(false);
                successHaptic();
              } catch {
                showError(undefined, `Failed to disable ${biometricLabel}`);
              } finally {
                setTogglingBiometric(false);
              }
            },
          },
        ]
      );
    } else {
      Alert.alert(
        `Enable ${biometricLabel}`,
        'To enable biometric login, please sign out and log back in with your email and password. You will be prompted to save biometrics during login.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleChangePassword = () => {
    Alert.alert(
      'Change Password',
      'We will send a password reset link to your email address.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send Reset Link',
          onPress: async () => {
            if (!authUser?.email) return;
            try {
              const { error } = await supabase.auth.resetPasswordForEmail(authUser.email);
              if (error) throw error;
              successHaptic();
              Alert.alert('Email Sent', 'Check your inbox for the password reset link.');
            } catch (e: unknown) {
              const msg = e instanceof Error ? e.message : undefined;
              showError(msg, 'Failed to send reset email.');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This action is permanent and cannot be undone. All your data, runs, messages, and achievements will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete My Account',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Are you absolutely sure?',
              'Type DELETE to confirm. This cannot be reversed.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Yes, Delete Everything',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      if (authUser) {
                        await supabase.from(TABLES.users).delete().eq('id', authUser.id);
                      }
                      await signOut();
                      router.replace('/(auth)/login');
                    } catch (e: unknown) {
                      const msg = e instanceof Error ? e.message : undefined;
                      showError(msg, 'Failed to delete account. Please contact support.');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const saveReminders = async () => {
    if (!authUser) return;
    setSavingReminders(true);
    try {
      await updateUserReminderMinutes(authUser.id, reminderMinutes);
      successHaptic();
      Alert.alert('Saved', 'Reminder settings updated.');
    } catch {
      showError(undefined, 'Failed to save reminder settings.');
    } finally {
      setSavingReminders(false);
    }
  };

  const selectSkillLevel = async (level: SkillLevel) => {
    if (skillLevel === level || !authUser) return;
    setSavingSkillLevel(true);
    mediumHaptic();
    try {
      await updateSkillLevel(authUser.id, level);
      setSkillLevel(level);
      successHaptic();
    } catch {
      showError(undefined, 'Failed to update skill level');
    } finally {
      setSavingSkillLevel(false);
    }
  };

  return {
    authUser,
    isAdmin,
    router,
    loading,
    skillLevel,
    savingSkillLevel,
    reminderMinutes,
    setReminderMinutes,
    savingReminders,
    biometricAvailable,
    biometricEnabled,
    biometricLabel,
    biometricIcon,
    togglingBiometric,
    handleToggleBiometric,
    handleChangePassword,
    handleDeleteAccount,
    handleSignOut,
    saveReminders,
    selectSkillLevel,
    lightHaptic,
  };
}
