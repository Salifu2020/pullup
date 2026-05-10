import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { 
  SportPosition, 
  UserPositionWithDetails, 
  PreferenceLevel 
} from '../types';
import {
  getSportTypesWithPositions,
  getPositionsForSport,
  getUserPositions,
  setUserPositionsForSport,
  getPreferenceLevelLabel,
  getPreferenceLevelColor,
  groupPositionsBySport,
} from '../services/positions';
import { mediumHaptic, successHaptic } from '../utils/haptics';

interface PositionSelectorProps {
  userId: string;
  onPositionsChange?: (positions: UserPositionWithDetails[]) => void;
}

interface SelectedPosition {
  position: SportPosition;
  preferenceLevel: PreferenceLevel;
}

export function PositionSelector({ userId, onPositionsChange }: PositionSelectorProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sportTypes, setSportTypes] = useState<string[]>([]);
  const [userPositions, setUserPositions] = useState<UserPositionWithDetails[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [sportPositions, setSportPositions] = useState<SportPosition[]>([]);
  const [selectedPositions, setSelectedPositions] = useState<Map<string, PreferenceLevel>>(new Map());

  useEffect(() => {
    fetchData();
  }, [userId]);

  const fetchData = async () => {
    try {
      const [sports, positions] = await Promise.all([
        getSportTypesWithPositions(),
        getUserPositions(userId),
      ]);
      setSportTypes(sports);
      setUserPositions(positions);
      onPositionsChange?.(positions);
    } catch (err) {
      console.error('Error fetching position data:', err);
    } finally {
      setLoading(false);
    }
  };

  const openSportModal = async (sport: string) => {
    mediumHaptic();
    setSelectedSport(sport);
    
    // Get positions for this sport
    const positions = await getPositionsForSport(sport);
    setSportPositions(positions);
    
    // Set current selections
    const currentForSport = userPositions.filter(p => p.sport_type === sport);
    const selectionMap = new Map<string, PreferenceLevel>();
    currentForSport.forEach(p => {
      selectionMap.set(p.position_id, p.preference_level);
    });
    setSelectedPositions(selectionMap);
    
    setModalVisible(true);
  };

  const togglePosition = (positionId: string) => {
    mediumHaptic();
    setSelectedPositions(prev => {
      const newMap = new Map(prev);
      if (newMap.has(positionId)) {
        newMap.delete(positionId);
      } else {
        newMap.set(positionId, 1); // Default to primary
      }
      return newMap;
    });
  };

  const cyclePreferenceLevel = (positionId: string) => {
    mediumHaptic();
    setSelectedPositions(prev => {
      const newMap = new Map(prev);
      const currentLevel = newMap.get(positionId) || 1;
      const nextLevel = currentLevel >= 3 ? 1 : (currentLevel + 1) as PreferenceLevel;
      newMap.set(positionId, nextLevel);
      return newMap;
    });
  };

  const handleSave = async () => {
    if (!selectedSport) return;
    
    setSaving(true);
    try {
      const positionsToSave = Array.from(selectedPositions.entries()).map(([positionId, level]) => ({
        positionId,
        preferenceLevel: level,
      }));
      
      await setUserPositionsForSport(userId, selectedSport, positionsToSave);
      
      // Refresh positions
      const updatedPositions = await getUserPositions(userId);
      setUserPositions(updatedPositions);
      onPositionsChange?.(updatedPositions);
      
      successHaptic();
      setModalVisible(false);
    } catch (err) {
      console.error('Error saving positions:', err);
    } finally {
      setSaving(false);
    }
  };

  const groupedPositions = groupPositionsBySport(userPositions);

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Ionicons name="football" size={20} color="#34C759" />
          <Text style={styles.title}>Preferred Positions</Text>
        </View>
        <ActivityIndicator size="small" color="#34C759" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="football" size={20} color="#34C759" />
        <Text style={styles.title}>Preferred Positions</Text>
      </View>

      {/* Sport selection buttons */}
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sportButtonsContainer}
      >
        {sportTypes.map(sport => {
          const hasPositions = groupedPositions[sport];
          return (
            <TouchableOpacity
              key={sport}
              style={[styles.sportButton, hasPositions && styles.sportButtonActive]}
              onPress={() => openSportModal(sport)}
            >
              <Text style={[styles.sportButtonText, hasPositions && styles.sportButtonTextActive]}>
                {sport}
              </Text>
              {hasPositions && (
                <View style={styles.sportBadge}>
                  <Text style={styles.sportBadgeText}>
                    {hasPositions.primary.length + hasPositions.secondary.length + hasPositions.canPlay.length}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Current positions display */}
      {Object.entries(groupedPositions).length > 0 ? (
        <View style={styles.positionsDisplay}>
          {Object.entries(groupedPositions).map(([sport, positions]) => (
            <TouchableOpacity 
              key={sport} 
              style={styles.sportSection}
              onPress={() => openSportModal(sport)}
            >
              <Text style={styles.sportLabel}>{sport}</Text>
              <View style={styles.positionTags}>
                {positions.primary.map(pos => (
                  <View key={pos.id} style={[styles.positionTag, { backgroundColor: '#E8F5E9' }]}>
                    <Text style={[styles.positionTagText, { color: '#34C759' }]}>
                      {pos.position_code}
                    </Text>
                  </View>
                ))}
                {positions.secondary.map(pos => (
                  <View key={pos.id} style={[styles.positionTag, { backgroundColor: '#E3F2FD' }]}>
                    <Text style={[styles.positionTagText, { color: '#34C759' }]}>
                      {pos.position_code}
                    </Text>
                  </View>
                ))}
                {positions.canPlay.map(pos => (
                  <View key={pos.id} style={[styles.positionTag, { backgroundColor: '#FFF3E0' }]}>
                    <Text style={[styles.positionTagText, { color: '#FF9500' }]}>
                      {pos.position_code}
                    </Text>
                  </View>
                ))}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyText}>Tap a sport above to set your positions</Text>
      )}

      {/* Position Selection Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedSport} Positions</Text>
                  <TouchableOpacity onPress={() => setModalVisible(false)}>
                    <Ionicons name="close" size={24} color="#666" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.modalSubtitle}>
                  Tap to select, tap again to cycle: Primary → Secondary → Can Play
                </Text>

                {/* Legend */}
                <View style={styles.legend}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#34C759' }]} />
                    <Text style={styles.legendText}>Primary</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#34C759' }]} />
                    <Text style={styles.legendText}>Secondary</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#FF9500' }]} />
                    <Text style={styles.legendText}>Can Play</Text>
                  </View>
                </View>

                <ScrollView style={styles.positionsList}>
                  {sportPositions.map(position => {
                    const isSelected = selectedPositions.has(position.id);
                    const level = selectedPositions.get(position.id);
                    const levelColor = level ? getPreferenceLevelColor(level) : '#999';
                    
                    return (
                      <TouchableOpacity
                        key={position.id}
                        style={[
                          styles.positionItem,
                          isSelected && { borderColor: levelColor, backgroundColor: `${levelColor}10` }
                        ]}
                        onPress={() => isSelected ? cyclePreferenceLevel(position.id) : togglePosition(position.id)}
                        onLongPress={() => isSelected && togglePosition(position.id)}
                      >
                        <View style={styles.positionItemLeft}>
                          <View style={[
                            styles.positionCode,
                            isSelected && { backgroundColor: levelColor }
                          ]}>
                            <Text style={[
                              styles.positionCodeText,
                              isSelected && { color: '#fff' }
                            ]}>
                              {position.position_code}
                            </Text>
                          </View>
                          <View style={styles.positionInfo}>
                            <Text style={styles.positionName}>{position.position_name}</Text>
                            {position.description && (
                              <Text style={styles.positionDescription}>{position.description}</Text>
                            )}
                          </View>
                        </View>
                        {isSelected && (
                          <View style={[styles.levelBadge, { backgroundColor: levelColor }]}>
                            <Text style={styles.levelBadgeText}>
                              {getPreferenceLevelLabel(level!)}
                            </Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <View style={styles.modalFooter}>
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => setModalVisible(false)}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.saveButtonText}>Save</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  sportButtonsContainer: {
    paddingHorizontal: 12,
    gap: 8,
  },
  sportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    marginHorizontal: 4,
  },
  sportButtonActive: {
    backgroundColor: '#E5F1FF',
  },
  sportButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
  },
  sportButtonTextActive: {
    color: '#34C759',
  },
  sportBadge: {
    marginLeft: 6,
    backgroundColor: '#34C759',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sportBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
  },
  positionsDisplay: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  sportSection: {
    marginBottom: 12,
  },
  sportLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
    marginBottom: 6,
  },
  positionTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  positionTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  positionTagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 13,
    color: '#999',
    textAlign: 'center',
    marginTop: 16,
    fontStyle: 'italic',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  modalSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  positionsList: {
    padding: 16,
  },
  positionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  positionItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  positionCode: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  positionCodeText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  positionInfo: {
    flex: 1,
  },
  positionName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  positionDescription: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 2,
  },
  levelBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  levelBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  saveButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#34C759',
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
});
