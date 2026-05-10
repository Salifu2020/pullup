import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Platform,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  VoiceShortcut,
  VoiceCommandType,
  AVAILABLE_SHORTCUTS,
  getUserVoiceShortcuts,
  saveVoiceShortcut,
  getVoiceAssistantName,
  isVoiceAssistantAvailable,
  getPhraseSuggestions,
  showVoiceSetupInstructions,
} from '../services/voiceAssistant';

interface VoiceShortcutsManagerProps {
  userId: string;
  onClose?: () => void;
}

export function VoiceShortcutsManager({ userId, onClose }: VoiceShortcutsManagerProps) {
  const [shortcuts, setShortcuts] = useState<VoiceShortcut[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [editingShortcut, setEditingShortcut] = useState<VoiceShortcut | null>(null);
  const [customPhrase, setCustomPhrase] = useState('');

  const assistantName = getVoiceAssistantName();
  const isAvailable = isVoiceAssistantAvailable();

  useEffect(() => {
    loadShortcuts();
  }, [userId]);

  const loadShortcuts = async () => {
    try {
      setLoading(true);
      const data = await getUserVoiceShortcuts(userId);
      setShortcuts(data);
    } catch (error) {
      console.error('Error loading shortcuts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (shortcut: VoiceShortcut, enabled: boolean) => {
    setSaving(shortcut.type);
    
    // Optimistic update
    setShortcuts(prev => 
      prev.map(s => s.type === shortcut.type ? { ...s, isEnabled: enabled } : s)
    );

    const success = await saveVoiceShortcut(userId, shortcut.type, enabled, shortcut.phrase);
    
    if (!success) {
      // Revert on failure
      setShortcuts(prev => 
        prev.map(s => s.type === shortcut.type ? { ...s, isEnabled: !enabled } : s)
      );
      Alert.alert('Error', 'Failed to save shortcut preference');
    } else if (enabled) {
      // Show setup instructions when enabling
      const shortcutInfo = AVAILABLE_SHORTCUTS.find(s => s.type === shortcut.type);
      if (shortcutInfo) {
        showVoiceSetupInstructions(shortcutInfo);
      }
    }
    
    setSaving(null);
  };

  const handleEditPhrase = (shortcut: VoiceShortcut) => {
    setEditingShortcut(shortcut);
    setCustomPhrase(shortcut.phrase);
  };

  const handleSavePhrase = async () => {
    if (!editingShortcut) return;
    
    setSaving(editingShortcut.type);
    
    const success = await saveVoiceShortcut(
      userId, 
      editingShortcut.type, 
      editingShortcut.isEnabled,
      customPhrase.trim() || editingShortcut.phrase
    );
    
    if (success) {
      setShortcuts(prev => 
        prev.map(s => s.type === editingShortcut.type 
          ? { ...s, phrase: customPhrase.trim() || s.phrase } 
          : s
        )
      );
      setEditingShortcut(null);
    } else {
      Alert.alert('Error', 'Failed to save custom phrase');
    }
    
    setSaving(null);
  };

  const handleShowInstructions = (shortcut: VoiceShortcut) => {
    const shortcutInfo = AVAILABLE_SHORTCUTS.find(s => s.type === shortcut.type);
    if (shortcutInfo) {
      showVoiceSetupInstructions({ ...shortcutInfo, phrase: shortcut.phrase });
    }
  };

  if (!isAvailable) {
    return (
      <View style={styles.container}>
        <View style={styles.unavailableContainer}>
          <Ionicons name="mic-off-outline" size={48} color="#999" />
          <Text style={styles.unavailableTitle}>Voice Assistant Not Available</Text>
          <Text style={styles.unavailableText}>
            Voice shortcuts are not available on this device.
          </Text>
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#34C759" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header Info */}
      <View style={styles.headerInfo}>
        <View style={styles.headerIconContainer}>
          <Ionicons 
            name={Platform.OS === 'ios' ? 'logo-apple' : 'logo-google'} 
            size={32} 
            color="#34C759" 
          />
        </View>
        <Text style={styles.headerTitle}>{assistantName} Shortcuts</Text>
        <Text style={styles.headerDescription}>
          Use voice commands to quickly access PullUp features. Say "{Platform.OS === 'ios' ? 'Hey Siri' : 'Hey Google'}" followed by your custom phrase.
        </Text>
      </View>

      {/* Shortcuts List */}
      <View style={styles.shortcutsList}>
        {shortcuts.map((shortcut) => (
          <View key={shortcut.type} style={styles.shortcutCard}>
            <View style={styles.shortcutHeader}>
              <View style={styles.shortcutIconContainer}>
                <Ionicons name={shortcut.icon as any} size={24} color="#34C759" />
              </View>
              <View style={styles.shortcutInfo}>
                <Text style={styles.shortcutTitle}>{shortcut.title}</Text>
                <Text style={styles.shortcutDescription}>{shortcut.description}</Text>
              </View>
              {saving === shortcut.type ? (
                <ActivityIndicator size="small" color="#34C759" />
              ) : (
                <Switch
                  value={shortcut.isEnabled}
                  onValueChange={(enabled) => handleToggle(shortcut, enabled)}
                  trackColor={{ false: '#e0e0e0', true: '#34C759' }}
                  thumbColor="#fff"
                />
              )}
            </View>

            {/* Phrase Section */}
            <View style={styles.phraseSection}>
              <View style={styles.phraseRow}>
                <Ionicons name="mic-outline" size={16} color="#666" />
                <Text style={styles.phraseText}>"{shortcut.phrase}"</Text>
              </View>
              <View style={styles.phraseActions}>
                <TouchableOpacity 
                  style={styles.phraseActionBtn}
                  onPress={() => handleEditPhrase(shortcut)}
                >
                  <Ionicons name="pencil-outline" size={16} color="#34C759" />
                  <Text style={styles.phraseActionText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.phraseActionBtn}
                  onPress={() => handleShowInstructions(shortcut)}
                >
                  <Ionicons name="help-circle-outline" size={16} color="#34C759" />
                  <Text style={styles.phraseActionText}>Setup</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}
      </View>

      {/* Help Section */}
      <View style={styles.helpSection}>
        <Text style={styles.helpTitle}>How it works</Text>
        <View style={styles.helpStep}>
          <View style={styles.helpStepNumber}>
            <Text style={styles.helpStepNumberText}>1</Text>
          </View>
          <Text style={styles.helpStepText}>
            Enable the shortcuts you want to use
          </Text>
        </View>
        <View style={styles.helpStep}>
          <View style={styles.helpStepNumber}>
            <Text style={styles.helpStepNumberText}>2</Text>
          </View>
          <Text style={styles.helpStepText}>
            Follow the setup instructions to add them to {assistantName}
          </Text>
        </View>
        <View style={styles.helpStep}>
          <View style={styles.helpStepNumber}>
            <Text style={styles.helpStepNumberText}>3</Text>
          </View>
          <Text style={styles.helpStepText}>
            Say "{Platform.OS === 'ios' ? 'Hey Siri' : 'Hey Google'}, [your phrase]" to use them
          </Text>
        </View>
      </View>

      {/* Edit Phrase Modal */}
      <Modal
        visible={!!editingShortcut}
        animationType="slide"
        transparent
        onRequestClose={() => setEditingShortcut(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Voice Phrase</Text>
              <TouchableOpacity onPress={() => setEditingShortcut(null)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            {editingShortcut && (
              <>
                <Text style={styles.modalSubtitle}>{editingShortcut.title}</Text>
                
                <Text style={styles.inputLabel}>Custom Phrase</Text>
                <TextInput
                  style={styles.phraseInput}
                  value={customPhrase}
                  onChangeText={setCustomPhrase}
                  placeholder="Enter your custom phrase"
                  placeholderTextColor="#999"
                  autoFocus
                />

                <Text style={styles.suggestionsLabel}>Suggestions</Text>
                <View style={styles.suggestionsContainer}>
                  {getPhraseSuggestions(editingShortcut.type).map((phrase, index) => (
                    <TouchableOpacity
                      key={index}
                      style={styles.suggestionChip}
                      onPress={() => setCustomPhrase(phrase)}
                    >
                      <Text style={styles.suggestionText}>{phrase}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setEditingShortcut(null)}
                  >
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalSaveBtn}
                    onPress={handleSavePhrase}
                    disabled={saving === editingShortcut.type}
                  >
                    {saving === editingShortcut.type ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={styles.modalSaveText}>Save</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unavailableContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  unavailableTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginTop: 16,
    marginBottom: 8,
  },
  unavailableText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
  },
  headerInfo: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  headerIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(52,199,89,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#fff',
    marginBottom: 8,
  },
  headerDescription: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 20,
  },
  shortcutsList: {
    gap: 12,
    marginBottom: 24,
  },
  shortcutCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  shortcutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  shortcutIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  shortcutInfo: {
    flex: 1,
  },
  shortcutTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 2,
  },
  shortcutDescription: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
  },
  phraseSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  phraseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  phraseText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    fontStyle: 'italic',
  },
  phraseActions: {
    flexDirection: 'row',
    gap: 16,
  },
  phraseActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  phraseActionText: {
    fontSize: 13,
    color: '#34C759',
    fontWeight: '600',
  },
  helpSection: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  helpTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 16,
  },
  helpStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  helpStepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#34C759',
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpStepNumberText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#fff',
  },
  helpStepText: {
    flex: 1,
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    lineHeight: 20,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#fff',
  },
  modalSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 8,
  },
  phraseInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 20,
  },
  suggestionsLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 8,
  },
  suggestionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  suggestionChip: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  suggestionText: {
    fontSize: 13,
    color: '#fff',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#34C759',
    borderRadius: 12,
  },
  modalSaveText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});
