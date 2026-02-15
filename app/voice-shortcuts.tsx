import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useAuth } from '../src/contexts/AuthContext';
import { VoiceShortcutsManager } from '../src/components/VoiceShortcutsManager';
import { getVoiceAssistantName } from '../src/services/voiceAssistant';
import { Colors, FontSize, FontWeight } from '../src/styles/typography';

export default function VoiceShortcutsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const assistantName = getVoiceAssistantName();

  if (!user) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={`${assistantName} Shortcuts`} />
        <View style={styles.signInPrompt}>
          <Ionicons name="mic-outline" size={48} color={Colors.textMuted} />
          <Text style={styles.signInText}>Sign in to set up voice shortcuts</Text>
          <TouchableOpacity
            style={styles.signInButton}
            onPress={() => router.push('/(auth)/login')}
          >
            <Text style={styles.signInButtonText}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title={`${assistantName} Shortcuts`} />
      
      <VoiceShortcutsManager userId={user.id} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  signInPrompt: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  signInText: {
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.semiBold,
    color: Colors.textSecondary,
    marginTop: 16,
    marginBottom: 24,
  },
  signInButton: {
    backgroundColor: Colors.accent,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 14,
  },
  signInButtonText: {
    color: '#fff',
    fontSize: FontSize.cardTitle,
    fontWeight: FontWeight.bold,
  },
});
