import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Facility, Run, WaitlistParticipant } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { getRunStatus, getRunStatusInfo, getSpotsLeftMessage, formatCountdown } from '../utils/runStatus';
import { useCountdown } from '../hooks/useCountdown';
import { mediumHaptic, successHaptic } from '../utils/haptics';
import { isUserOnWaitlist, joinWaitlist, leaveWaitlist } from '../services/runWaitlist';
import { supabase } from '../services/supabase';
import { cancelAllRunNotifications, scheduleRunReminderNotifications } from '../services/notifications';
import {
  syncProactiveAlertsForJoinedRun,
  notifyWaitlistSpotOpenedLocal,
} from '../services/proactiveNotifications';
import { getUserReminderMinutes } from '../services/runReminders';
import { shareRun } from '../utils/shareRun';
import { WeatherBadge } from './WeatherBadge';
import { FillProbabilityBadge } from './FillProbabilityBadge';
import { FillBar } from './FillBar';

interface FacilityRunCardProps {
  item: Run;
  facility: Facility | null;
  onJoinOrLeave: () => void;
}

export function FacilityRunCard({ item, facility, onJoinOrLeave }: FacilityRunCardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [isJoined, setIsJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [waitlistStatus, setWaitlistStatus] = useState<WaitlistParticipant | null>(null);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const wasRunFullForWaitlistRef = useRef<boolean | null>(null);
  const playerCount = item.participants?.length || 0;
  const start = new Date(item.start_time);
  const time = start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const dateLabel = start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const status = getRunStatus(item);
  const statusInfo = getRunStatusInfo(status);
  const spotsLeftMessage = getSpotsLeftMessage(item);
  const timeUntil = useCountdown(item.start_time);
  const countdown = timeUntil ? formatCountdown(timeUntil) : null;

  useEffect(() => {
    if (user && item.participants) {
      const participant = item.participants.find((p: any) => p.user_id === user.id);
      setIsJoined(!!participant);
    }
  }, [user, item.participants]);

  useEffect(() => {
    if (user && item.id) {
      isUserOnWaitlist(item.id, user.id).then(setWaitlistStatus).catch(() => {
        setWaitlistStatus(null);
      });
    }
  }, [user, item.id]);

  useEffect(() => {
    if (!user || !waitlistStatus || !facility) {
      wasRunFullForWaitlistRef.current = null;
      return;
    }
    if (status === 'cancelled') {
      wasRunFullForWaitlistRef.current = null;
      return;
    }
    const max = item.max_players;
    const isFull = playerCount >= max;

    if (wasRunFullForWaitlistRef.current === true && !isFull) {
      notifyWaitlistSpotOpenedLocal({
        runId: item.id,
        facilityName: facility.name || 'the venue',
        format: item.format,
      }).catch(() => {});
    }
    wasRunFullForWaitlistRef.current = isFull;
  }, [
    user,
    waitlistStatus,
    facility,
    item.id,
    item.format,
    item.max_players,
    playerCount,
    status,
  ]);

  const handleJoin = async () => {
    if (!user || !item) return;
    if (isJoined) return;
    if (status === 'full' || status === 'cancelled') return;

    const priceCents = (item as any).price_cents ?? 500;
    const isCreator = (item as any).created_by === user.id;
    if (priceCents > 0 && !isCreator) {
      router.push({ pathname: '/run-details', params: { runId: item.id, showPayment: '1' } });
      return;
    }

    setJoining(true);
    mediumHaptic();
    try {
      const { error } = await supabase.from('run_participants').insert({
        run_id: item.id,
        user_id: user.id,
        checked_in: false,
      });
      if (error) throw error;

      setIsJoined(true);
      successHaptic();

      if (waitlistStatus) {
        await leaveWaitlist(item.id, user.id);
        setWaitlistStatus(null);
      }

      onJoinOrLeave();

      if (facility) {
        const startTime = new Date(item.start_time);
        const runTitle = `${facility.name} - ${item.format}`;
        const minutes = await getUserReminderMinutes(user.id);
        await cancelAllRunNotifications(item.id);
        await scheduleRunReminderNotifications(item.id, runTitle, startTime, minutes);
        await syncProactiveAlertsForJoinedRun({
          runId: item.id,
          facility,
          format: item.format,
          startTime,
        });
      }
    } catch (e: any) {
      console.error('Error joining run:', e);
      Alert.alert('Error', e.message || 'Failed to join game');
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (!user || !item) return;
    if (!isJoined) return;

    Alert.alert(
      'Leave this game?',
      'Your spot will open for someone else.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Leave Game',
          style: 'destructive',
          onPress: async () => {
            setJoining(true);
            mediumHaptic();
            try {
              const { error } = await supabase
                .from('run_participants')
                .delete()
                .eq('run_id', item.id)
                .eq('user_id', user.id);
              if (error) throw error;

              setIsJoined(false);
              successHaptic();
              onJoinOrLeave();
              await cancelAllRunNotifications(item.id);
            } catch (e: any) {
              console.error('Error leaving run:', e);
              Alert.alert('Error', e.message || 'Failed to leave game');
            } finally {
              setJoining(false);
            }
          },
        },
      ]
    );
  };

  const handleJoinWaitlist = async () => {
    if (!user || !item) return;
    if (waitlistStatus) return;

    setWaitlistLoading(true);
    mediumHaptic();
    try {
      const waitlistEntry = await joinWaitlist(item.id, user.id);
      setWaitlistStatus(waitlistEntry);
      successHaptic();
      Alert.alert(
        'Added to Waitlist',
        `You're #${waitlistEntry.position} on the waitlist. You'll be notified if a spot opens up!`
      );
    } catch (e: any) {
      console.error('Error joining waitlist:', e);
      Alert.alert('Error', e.message || 'Failed to join waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!user || !item || !waitlistStatus) return;

    setWaitlistLoading(true);
    mediumHaptic();
    try {
      await leaveWaitlist(item.id, user.id);
      setWaitlistStatus(null);
      successHaptic();
    } catch (e: any) {
      console.error('Error leaving waitlist:', e);
      Alert.alert('Error', e.message || 'Failed to leave waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleShare = async () => {
    if (!facility) return;
    try {
      await shareRun({
        run: item,
        facilityName: facility.name || 'Unknown Facility',
        address: facility.address || undefined,
      });
      mediumHaptic();
    } catch (error: any) {
      console.error('Error sharing run:', error);
      Alert.alert('Error', 'Failed to share run.');
    }
  };

  return (
    <View style={styles.runCard}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => router.push({ pathname: '/run-details', params: { runId: item.id } })}
      >
        <View style={styles.runTop}>
          <View style={styles.runTopLeft}>
            <View style={styles.runFormatRow}>
              <Text style={styles.runFormat}>{item.format}</Text>
              {item.template_id && (
                <View style={styles.templateBadge}>
                  <Ionicons name="repeat" size={10} color="#AF52DE" />
                  <Text style={styles.templateBadgeText}>Recurring</Text>
                </View>
              )}
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
              <Ionicons name={statusInfo.icon as any} size={12} color={statusInfo.color} />
              <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
            </View>
          </View>
          <View style={styles.runTopRight}>
            <TouchableOpacity onPress={handleShare} style={styles.shareRunButton}>
              <Ionicons name="share-outline" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.runTime}>
          {dateLabel} • {time}
        </Text>

        <FillBar current={playerCount} max={item.max_players} showLabel style={styles.runFillBar} />
        <FillProbabilityBadge runId={item.id} variant="compact" />

        {((item as any).price_cents ?? 500) > 0 && (
          <View style={styles.feeRow}>
            <Ionicons name="card" size={18} color="#34C759" />
            <Text style={styles.feeRowLabel}>Entry fee</Text>
            <Text style={styles.feeRowAmount}>${(((item as any).price_cents ?? 500) / 100).toFixed(0)}</Text>
          </View>
        )}

        {facility ? (
          <View style={styles.weatherBadgeRow}>
            <WeatherBadge lat={facility.latitude} lon={facility.longitude} timeISO={item.start_time} size="sm" showPrecip />
          </View>
        ) : null}

        {(status === 'upcoming' || status === 'confirmed') && countdown && timeUntil && timeUntil.totalSeconds > 0 && (
          <View style={styles.countdownContainer}>
            <Ionicons name="time-outline" size={14} color="#5ac8fa" />
            <Text style={styles.countdownText}>Starts in {countdown}</Text>
          </View>
        )}
        {spotsLeftMessage && (
          <View style={styles.warningContainer}>
            <Ionicons name="warning" size={14} color="#FF9500" />
            <Text style={styles.warningText}>{spotsLeftMessage}</Text>
          </View>
        )}
      </TouchableOpacity>

      {user && (
        <View style={styles.joinButtonContainer}>
          {isJoined ? (
            <TouchableOpacity
              style={[styles.joinButton, styles.leaveButton]}
              onPress={handleLeave}
              disabled={joining || status === 'cancelled'}
            >
              {joining ? (
                <ActivityIndicator color="#FF8A80" size="small" />
              ) : (
                <>
                  <Ionicons name="exit-outline" size={18} color="#FF8A80" />
                  <Text style={[styles.joinButtonText, styles.leaveButtonText]}>Leave Game</Text>
                </>
              )}
            </TouchableOpacity>
          ) : status === 'full' ? (
            waitlistStatus ? (
              <TouchableOpacity
                style={[styles.joinButton, styles.waitlistButton]}
                onPress={handleLeaveWaitlist}
                disabled={waitlistLoading}
              >
                {waitlistLoading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="time-outline" size={16} color="#fff" />
                    <Text style={styles.joinButtonText}>Waitlist #{waitlistStatus.position}</Text>
                    <Ionicons name="close-circle" size={16} color="#fff" />
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.joinButton, styles.waitlistButton]}
                onPress={handleJoinWaitlist}
                disabled={waitlistLoading}
              >
                {waitlistLoading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="time-outline" size={16} color="#fff" />
                    <Text style={styles.joinButtonText}>Join Waitlist</Text>
                  </>
                )}
              </TouchableOpacity>
            )
          ) : status === 'cancelled' ? (
            <View style={[styles.joinButton, styles.cancelledButton]}>
              <Ionicons name="close-circle" size={18} color="#fff" />
              <Text style={styles.joinButtonText}>Cancelled</Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.joinButton} onPress={handleJoin} disabled={joining}>
              {joining ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="add-circle" size={18} color="#fff" />
                  <Text style={styles.joinButtonText}>
                    {((item as any).price_cents ?? 500) > 0 && (item as any).created_by !== user?.id
                      ? `Pay $${(((item as any).price_cents ?? 500) / 100).toFixed(0)} & Join`
                      : 'Join Game'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  runCard: { marginRight: 16, marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', borderLeftWidth: 3, borderLeftColor: '#34C759' },
  joinButtonContainer: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  joinButton: { backgroundColor: '#34C759', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  leaveButton: {
    backgroundColor: 'rgba(255,59,48,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,59,48,0.28)',
  },
  leaveButtonText: { color: '#FF8A80' },
  waitlistButton: { backgroundColor: '#FF9500' },
  cancelledButton: { backgroundColor: 'rgba(255,59,48,0.3)' },
  joinButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  runTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  runTopLeft: { flex: 1, marginRight: 8 },
  runTopRight: { alignItems: 'flex-end', gap: 8 },
  shareRunButton: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  runFormatRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 },
  runFormat: { color: '#fff', fontSize: 16, fontWeight: '800' },
  templateBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#AF52DE20', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, gap: 4 },
  templateBadgeText: { fontSize: 10, fontWeight: '700', color: '#AF52DE' },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(52,199,89,0.15)', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, marginTop: 10, borderWidth: 1, borderColor: 'rgba(52,199,89,0.35)' },
  feeRowLabel: { fontSize: 14, color: 'rgba(255,255,255,0.9)', fontWeight: '600' },
  feeRowAmount: { fontSize: 20, fontWeight: '800', color: '#34C759', marginLeft: 'auto' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, gap: 4 },
  statusText: { fontSize: 11, fontWeight: '700' },
  runTime: { color: 'rgba(255,255,255,0.75)', marginTop: 6 },
  runFillBar: { marginTop: 8, marginBottom: 8 },
  weatherBadgeRow: { marginTop: 8, alignItems: 'flex-start' },
  countdownContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  countdownText: { color: '#5ac8fa', fontSize: 12, fontWeight: '600' },
  warningContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4, backgroundColor: 'rgba(255,149,0,0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
  warningText: { color: '#FF9500', fontSize: 12, fontWeight: '700' },
});
