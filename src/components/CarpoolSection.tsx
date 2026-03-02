import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import type { RunParticipant, User } from '../types';
import { setCarpoolRole } from '../services/carpool';
import { mediumHaptic, successHaptic } from '../utils/haptics';

interface CarpoolSectionProps {
  runId: string;
  participants: RunParticipant[];
  currentUserId: string | undefined;
  isJoined: boolean;
  onUpdate: () => void;
}

const SEAT_OPTIONS = [1, 2, 3, 4, 5, 6];

export function CarpoolSection({
  runId,
  participants,
  currentUserId,
  isJoined,
  onUpdate,
}: CarpoolSectionProps) {
  const drivers = participants.filter((p) => p.carpool_role === 'driver');
  const passengers = participants.filter((p) => p.carpool_role === 'passenger');
  const currentParticipant = participants.find((p) => p.user_id === currentUserId);
  const myRole = currentParticipant?.carpool_role ?? null;
  const mySeats = currentParticipant?.carpool_seats ?? 0;

  const [showDriverModal, setShowDriverModal] = useState(false);
  const [driverSeats, setDriverSeats] = useState(myRole === 'driver' ? (mySeats || 3) : 3);
  const [driverNotes, setDriverNotes] = useState(currentParticipant?.carpool_notes || '');
  const [saving, setSaving] = useState(false);

  const handleSetRole = async (role: 'driver' | 'passenger' | null, options?: { seats?: number; notes?: string }) => {
    if (!currentUserId) return;
    mediumHaptic();
    setSaving(true);
    try {
      const { error } = await setCarpoolRole(runId, currentUserId, role, options);
      if (error) throw error;
      successHaptic();
      onUpdate();
      setShowDriverModal(false);
    } catch (err: unknown) {
      console.error('Error setting carpool role:', err);
      Alert.alert('Error', 'Failed to update. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const renderPerson = (p: RunParticipant, roleLabel: string) => {
    const u = p.user;
    return (
      <View key={p.id} style={styles.carpoolPerson}>
        {u?.avatar_url ? (
          <Image source={{ uri: u.avatar_url }} style={styles.carpoolAvatar} contentFit="cover" />
        ) : (
          <View style={styles.carpoolAvatarPlaceholder}>
            <Ionicons name="person" size={18} color="#666" />
          </View>
        )}
        <View style={styles.carpoolPersonInfo}>
          <Text style={styles.carpoolPersonName}>
            {`${u?.name || 'Anonymous'}${p.user_id === currentUserId ? ' (You)' : ''}`}
          </Text>
          {p.carpool_role === 'driver' && p.carpool_seats != null && (
            <Text style={styles.carpoolSeatsText}>{`${p.carpool_seats} seat${p.carpool_seats !== 1 ? 's' : ''} available`}</Text>
          )}
          {p.carpool_notes ? (
            <Text style={styles.carpoolNotesText}>{p.carpool_notes}</Text>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Ionicons name="car-sport" size={18} color="#34C759" />
        <Text style={styles.label}>Carpool / Ride Share</Text>
      </View>
      <Text style={styles.hint}>Coordinate rides in the chat. Who's driving? Who needs a ride?</Text>

      {isJoined && currentUserId ? (
        <View style={styles.roleChips}>
          <TouchableOpacity
            style={[styles.roleChip, myRole === 'driver' && styles.roleChipActive]}
            onPress={() => {
              if (myRole === 'driver') {
                setDriverSeats(mySeats || 3);
                setDriverNotes(currentParticipant?.carpool_notes || '');
                setShowDriverModal(true);
              } else {
                setDriverSeats(3);
                setDriverNotes('');
                setShowDriverModal(true);
              }
            }}
            disabled={saving}
          >
            <Ionicons name="car" size={16} color={myRole === 'driver' ? '#fff' : '#34C759'} />
            <Text style={[styles.roleChipText, myRole === 'driver' && styles.roleChipTextActive]}>
              {myRole === 'driver' ? `I'm driving (${mySeats || 0} seats)` : "I'm driving"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleChip, myRole === 'passenger' && styles.roleChipActive]}
            onPress={() => handleSetRole('passenger')}
            disabled={saving}
          >
            <Ionicons name="person" size={16} color={myRole === 'passenger' ? '#fff' : '#5ac8fa'} />
            <Text style={[styles.roleChipText, myRole === 'passenger' && styles.roleChipTextActive]}>
              I need a ride
            </Text>
          </TouchableOpacity>
          {(myRole === 'driver' || myRole === 'passenger') && (
            <TouchableOpacity
              style={styles.roleChip}
              onPress={() => handleSetRole(null)}
              disabled={saving}
            >
              <Text style={styles.roleChipText}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {drivers.length > 0 ? (
        <View style={styles.group}>
          <Text style={styles.groupLabel}>
            <Ionicons name="car" size={14} color="#34C759" /> Drivers ({drivers.length})
          </Text>
          {drivers.map((p) => renderPerson(p, 'driver'))}
        </View>
      ) : null}

      {passengers.length > 0 ? (
        <View style={styles.group}>
          <Text style={styles.groupLabel}>
            <Ionicons name="person" size={14} color="#5ac8fa" /> Need a ride ({passengers.length})
          </Text>
          {passengers.map((p) => renderPerson(p, 'passenger'))}
        </View>
      ) : null}

      {drivers.length === 0 && passengers.length === 0 && (
        <Text style={styles.emptyText}>No one has set their carpool status yet.</Text>
      )}

      <Modal
        visible={showDriverModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDriverModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDriverModal(false)}
        >
          <TouchableOpacity activeOpacity={1} onPress={(e) => e.stopPropagation()} style={styles.modalContent}>
            <Text style={styles.modalTitle}>I'm driving</Text>
            <Text style={styles.modalSubtitle}>How many passengers can you take?</Text>
            <View style={styles.seatsRow}>
              {SEAT_OPTIONS.map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[styles.seatChip, driverSeats === n && styles.seatChipActive]}
                  onPress={() => setDriverSeats(n)}
                >
                  <Text style={[styles.seatChipText, driverSeats === n && styles.seatChipTextActive]}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.modalSubtitle}>Optional: Pickup note</Text>
            <TextInput
              style={styles.notesInput}
              placeholder="e.g. Picking up near Main St"
              placeholderTextColor="#666"
              value={driverNotes}
              onChangeText={setDriverNotes}
              maxLength={100}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setShowDriverModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirm}
                onPress={() => handleSetRole('driver', { seats: driverSeats, notes: driverNotes || undefined })}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.modalConfirmText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  hint: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
    lineHeight: 18,
  },
  roleChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  roleChipActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  roleChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.9)',
  },
  roleChipTextActive: {
    color: '#fff',
  },
  group: {
    marginBottom: 12,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 8,
  },
  carpoolPerson: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 10,
  },
  carpoolAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  carpoolAvatarPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carpoolPersonInfo: {
    flex: 1,
  },
  carpoolPersonName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  carpoolSeatsText: {
    fontSize: 12,
    color: '#34C759',
    marginTop: 2,
  },
  carpoolNotesText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 2,
    fontStyle: 'italic',
  },
  emptyText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#1a2a1f',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 8,
    marginTop: 12,
  },
  seatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  seatChip: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatChipActive: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  seatChipText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.9)',
  },
  seatChipTextActive: {
    color: '#fff',
  },
  notesInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 20,
  },
  modalCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.7)',
  },
  modalConfirm: {
    backgroundColor: '#34C759',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    minWidth: 80,
    alignItems: 'center',
  },
  modalConfirmText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
});
