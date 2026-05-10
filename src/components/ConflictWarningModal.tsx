import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { 
  RunConflict, 
  formatConflictTime, 
  getConflictSeverityColor,
  getConflictIcon,
} from '../services/conflictDetection';

interface ConflictWarningModalProps {
  visible: boolean;
  conflicts: RunConflict[];
  targetRunFormat: string;
  onJoinAnyway: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export function ConflictWarningModal({
  visible,
  conflicts,
  targetRunFormat,
  onJoinAnyway,
  onCancel,
  loading = false,
}: ConflictWarningModalProps) {
  const hasExactConflict = conflicts.some(c => c.overlapType === 'exact');
  const hasOverlappingConflict = conflicts.some(c => c.overlapType === 'overlapping');
  
  // Determine overall severity
  const severity = hasExactConflict ? 'high' : hasOverlappingConflict ? 'medium' : 'low';
  const severityColor = severity === 'high' ? '#FF3B30' : severity === 'medium' ? '#FF9500' : '#FFCC00';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <TouchableWithoutFeedback onPress={onCancel}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.modal}>
              {/* Header */}
              <View style={[styles.header, { borderBottomColor: severityColor }]}>
                <View style={[styles.iconContainer, { backgroundColor: `${severityColor}20` }]}>
                  <Ionicons name="calendar" size={28} color={severityColor} />
                </View>
                <Text style={styles.title}>Schedule Conflict</Text>
                <Text style={styles.subtitle}>
                  {conflicts.length === 1 
                    ? 'This run overlaps with another run you\'ve joined'
                    : `This run overlaps with ${conflicts.length} other runs you've joined`
                  }
                </Text>
              </View>

              {/* Conflicts List */}
              <ScrollView style={styles.conflictsList} showsVerticalScrollIndicator={false}>
                {conflicts.map((conflict, index) => {
                  const color = getConflictSeverityColor(conflict.overlapType);
                  const icon = getConflictIcon(conflict.overlapType);
                  
                  return (
                    <View 
                      key={conflict.run.id} 
                      style={[styles.conflictCard, { borderLeftColor: color }]}
                    >
                      <View style={styles.conflictHeader}>
                        <Ionicons name={icon as any} size={20} color={color} />
                        <Text style={[styles.conflictType, { color }]}>
                          {conflict.overlapType === 'exact' 
                            ? 'Same Time' 
                            : conflict.overlapType === 'overlapping' 
                              ? 'Overlapping' 
                              : 'Too Close'
                          }
                        </Text>
                      </View>
                      
                      <Text style={styles.conflictRunName}>
                        {conflict.run.format}
                        {conflict.run.facility?.name && ` at ${conflict.run.facility.name}`}
                      </Text>
                      
                      <View style={styles.conflictTimeRow}>
                        <Ionicons name="time-outline" size={14} color="#666" />
                        <Text style={styles.conflictTime}>
                          {formatConflictTime(conflict.run.start_time)}
                        </Text>
                      </View>
                      
                      <Text style={styles.conflictMessage}>{conflict.message}</Text>
                    </View>
                  );
                })}
              </ScrollView>

              {/* Warning Message */}
              {hasExactConflict && (
                <View style={styles.warningBox}>
                  <Ionicons name="warning" size={16} color="#FF3B30" />
                  <Text style={styles.warningText}>
                    You cannot be in two places at once. Make sure you can attend both runs.
                  </Text>
                </View>
              )}

              {/* Actions */}
              <View style={styles.actions}>
                <TouchableOpacity 
                  style={styles.cancelButton} 
                  onPress={onCancel}
                  disabled={loading}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[styles.joinButton, loading && styles.joinButtonDisabled]}
                  onPress={onJoinAnyway}
                  disabled={loading}
                >
                  <Ionicons name="checkmark" size={18} color="#fff" />
                  <Text style={styles.joinButtonText}>
                    {loading ? 'Joining...' : 'Join Anyway'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: '#1c1c1e',
    borderRadius: 16,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  header: {
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 3,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 20,
  },
  conflictsList: {
    padding: 16,
    maxHeight: 300,
  },
  conflictCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
  },
  conflictHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  conflictType: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  conflictRunName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 6,
  },
  conflictTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  conflictTime: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
  },
  conflictMessage: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF5F5',
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    color: '#FF3B30',
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  joinButton: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  joinButtonDisabled: {
    opacity: 0.7,
  },
  joinButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
});
