import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Run } from '../../types';
import { User } from '../../types';
import { WaitlistParticipant, RunTagSuggestion } from '../../types';
import { RunPlaylist } from '../../services/musicIntegration';
import { WeatherAlert, WeatherAtTime } from '../../services/weather';
import { MusicPlaylistCard } from '../MusicPlaylistCard';
import { WeatherBadge } from '../WeatherBadge';
import { RainCheckAlertCard } from '../RainCheckBadge';
import { FillProbabilityBadge } from '../FillProbabilityBadge';
import { openDirections } from '../../utils/directions';
import { showAppError } from '../../utils/appAlert';
import { REMINDER_MINUTE_OPTIONS } from '../../constants/reminders';
import { CHECK_IN_DISTANCE_NEAR_THRESHOLD_MILES } from '../../constants/checkIn';
import { Colors } from '../../styles/typography';

interface StatusInfo {
  label: string;
  color: string;
  icon: string;
}

interface TimeUntil {
  totalSeconds: number;
  hours: number;
  minutes: number;
  seconds: number;
}

interface CountdownDisplay {
  progress: number;
  text: string;
}

export interface RunDetailsTabProps {
  run: Run;
  user: User | null;
  isPostRun: boolean;
  isJoined: boolean;
  checkedIn: boolean;
  friendsGoing: User[];
  friendsNotGoing: User[];
  statusInfo: StatusInfo;
  status: string;
  countdown: string | null;
  timeUntil: TimeUntil | null;
  countdownDisplay: CountdownDisplay | null;
  spotsLeftMessage: string | null;
  waitlistList: WaitlistParticipant[];
  waitlistStatus: WaitlistParticipant | null;
  playerCount: number;
  distance: number | null;
  canCheckIn: boolean;
  weatherAlert: WeatherAlert | null;
  weatherAlertDismissed: boolean;
  weatherData: WeatherAtTime | null;
  tagDetails: RunTagSuggestion[];
  toolsExpanded: boolean;
  calendarEventId: string | null;
  calendarLoading: boolean;
  runReminderMinutes: number[];
  savingRunReminders: boolean;
  playlists: RunPlaylist[];
  onShareRun: () => void;
  onSetActiveTab: (tab: 'details' | 'people' | 'discussion') => void;
  onToggleTools: () => void;
  onAddToCalendar: () => void;
  onRemoveFromCalendar: () => void;
  onToggleReminderMinute: (m: number) => void;
  onSaveReminders: () => void;
  onClearReminders: () => void;
  onRemovePlaylist: (playlistId: string) => void;
  onOpenAddPlaylist: () => void;
  onDismissWeatherAlert: () => void;
  formatDate: (d: string) => string;
  formatTime: (d: string) => string;
}

export function RunDetailsTab({
  run,
  user,
  isPostRun,
  isJoined,
  checkedIn,
  friendsGoing,
  friendsNotGoing,
  statusInfo,
  status,
  countdown,
  timeUntil,
  countdownDisplay,
  spotsLeftMessage,
  waitlistList,
  waitlistStatus,
  playerCount,
  distance,
  canCheckIn,
  weatherAlert,
  weatherAlertDismissed,
  weatherData,
  tagDetails,
  toolsExpanded,
  calendarEventId,
  calendarLoading,
  runReminderMinutes,
  savingRunReminders,
  playlists,
  onShareRun,
  onSetActiveTab,
  onToggleTools,
  onAddToCalendar,
  onRemoveFromCalendar,
  onToggleReminderMinute,
  onSaveReminders,
  onClearReminders,
  onRemovePlaylist,
  onOpenAddPlaylist,
  onDismissWeatherAlert,
  formatDate,
  formatTime,
}: RunDetailsTabProps) {
  const router = useRouter();

  return (
    <>
      {/* Post-Run Recap CTA */}
      {isPostRun && isJoined && (
        <View style={styles.postRunCard}>
          <LinearGradient
            colors={['rgba(52,199,89,0.15)', 'rgba(27,122,66,0.08)']}
            style={styles.postRunGradient}
          >
            <View style={styles.postRunIconWrap}>
              <Ionicons name="trophy" size={28} color="#34C759" />
            </View>
            <Text style={styles.postRunTitle}>Game Complete!</Text>
            <Text style={styles.postRunSubtitle}>
              Rate your teammates and see how the game went
            </Text>
            <View style={styles.postRunActions}>
              <TouchableOpacity
                style={styles.postRunBtn}
                onPress={() => onSetActiveTab('discussion')}
              >
                <Ionicons name="star" size={16} color="#fff" />
                <Text style={styles.postRunBtnText}>Rate Players</Text>
              </TouchableOpacity>
              {run.id && (
                <>
                  <TouchableOpacity
                    style={styles.postRunBtn}
                    onPress={() =>
                      router.push({ pathname: '/create-run', params: { rematchRunId: run.id } })
                    }
                  >
                    <Ionicons name="refresh" size={16} color="#fff" />
                    <Text style={styles.postRunBtnText}>Quick Rematch</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.postRunBtnSecondary}
                    onPress={() =>
                      router.push({ pathname: '/run-recap', params: { runId: run.id } })
                    }
                  >
                    <Ionicons name="stats-chart" size={16} color="#34C759" />
                    <Text style={styles.postRunBtnSecondaryText}>View Recap</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </LinearGradient>
        </View>
      )}

      {/* Friends Going Callout */}
      {friendsGoing.length > 0 ? (
        <View style={styles.friendsGoingCard}>
          <View style={styles.friendsGoingHeader}>
            <Ionicons name="people" size={16} color="#34C759" />
            <Text style={styles.friendsGoingTitle}>
              {friendsGoing.length} {friendsGoing.length === 1 ? 'Friend' : 'Friends'} Going
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.friendsGoingScroll}
          >
            {friendsGoing.map((friend) => (
              <TouchableOpacity
                key={friend.id}
                style={styles.friendGoingChip}
                onPress={() => router.push(`/player/${friend.id}`)}
              >
                {friend.avatar_url ? (
                  <Image
                    source={{ uri: friend.avatar_url }}
                    style={styles.friendGoingAvatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.friendGoingAvatarPlaceholder}>
                    <Text style={styles.friendGoingInitial}>
                      {(friend.name || '?')[0].toUpperCase()}
                    </Text>
                  </View>
                )}
                <Text style={styles.friendGoingName} numberOfLines={1}>
                  {friend.name?.split(' ')[0] || 'Friend'}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {friendsNotGoing.length > 0 && (
            <TouchableOpacity style={styles.inviteFriendsBtn} onPress={onShareRun}>
              <Ionicons name="person-add-outline" size={14} color="#34C759" />
              <Text style={styles.inviteFriendsBtnText}>
                Invite {friendsNotGoing.length} more
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : friendsNotGoing.length > 0 && isJoined ? (
        <TouchableOpacity style={styles.inviteFriendsCardEmpty} onPress={onShareRun}>
          <Ionicons name="people-outline" size={20} color="#667" />
          <View style={{ flex: 1 }}>
            <Text style={styles.inviteFriendsEmptyTitle}>No friends in this game yet</Text>
            <Text style={styles.inviteFriendsEmptySubtitle}>
              Invite {friendsNotGoing.length} friends to join!
            </Text>
          </View>
          <Ionicons name="share-outline" size={18} color="#34C759" />
        </TouchableOpacity>
      ) : null}

      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Ionicons name={statusInfo.icon as any} size={16} color={statusInfo.color} />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
          <View style={styles.summaryTopRight}>
            {run.template_id ? (
              <View style={styles.templateBadge}>
                <Ionicons name="repeat" size={14} color="#AF52DE" />
                <Text style={styles.templateBadgeText}>Recurring</Text>
              </View>
            ) : null}
            {isJoined ? (
              <View style={styles.joinedPill}>
                <Ionicons name="checkmark-circle" size={14} color="#34C759" />
                <Text style={styles.joinedPillText}>
                  {checkedIn ? 'Checked in' : 'In Game'}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {(status === 'upcoming' || status === 'confirmed') &&
          countdown &&
          timeUntil &&
          timeUntil.totalSeconds > 0 ? (
          <View style={styles.summaryLineRow}>
            <Ionicons name="time-outline" size={16} color="#5ac8fa" />
            <Text style={styles.summaryLineText}>{`Starts in ${countdown}`}</Text>
          </View>
        ) : null}

        {spotsLeftMessage ? (
          <View style={styles.summaryLineRow}>
            <Ionicons name="warning" size={16} color="#FF9500" />
            <Text style={styles.summaryLineText}>{spotsLeftMessage}</Text>
          </View>
        ) : null}

        {status === 'full' && waitlistList.length > 0 && (
          <View style={styles.summaryLineRow}>
            <Ionicons name="people-outline" size={16} color="#FF9500" />
            <Text style={styles.summaryLineText}>
              {waitlistList.length === 1
                ? '1 person on waitlist'
                : `${waitlistList.length} people on waitlist`}
              {waitlistStatus ? ` • You're #${waitlistStatus.position}` : ''}
            </Text>
          </View>
        )}

        {(run.price_cents ?? 500) > 0 && (
          <View style={styles.entryFeeBanner}>
            <Ionicons name="card" size={22} color="#34C759" />
            <View style={styles.entryFeeContent}>
              <Text style={styles.entryFeeLabel}>Entry fee</Text>
              <Text style={styles.entryFeeAmount}>
                ${((run.price_cents ?? 500) / 100).toFixed(2)}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.summaryGrid}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryKicker}>When</Text>
            <Text style={styles.summaryValue}>
              {`${formatDate(run.start_time)} • ${formatTime(run.start_time)}`}
            </Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryKicker}>Game</Text>
            <Text style={styles.summaryValue}>
              {`${run.format} • ${playerCount}/${run.max_players}`}
            </Text>
          </View>
        </View>

        <FillProbabilityBadge runId={run.id} variant="full" />

        {run.duration_minutes ? (
          <View style={styles.summaryLineRow}>
            <Ionicons name="hourglass-outline" size={16} color="#5ac8fa" />
            <Text style={styles.summaryLineText}>
              {`${
                run.duration_minutes >= 60
                  ? `${Math.floor(run.duration_minutes / 60)}h${
                      run.duration_minutes % 60 > 0 ? ` ${run.duration_minutes % 60}m` : ''
                    }`
                  : `${run.duration_minutes}m`
              } • Ends ~${new Date(
                new Date(run.start_time).getTime() + run.duration_minutes * 60000
              ).toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              })}`}
            </Text>
          </View>
        ) : null}

        {tagDetails.length > 0 && (
          <View style={styles.tagsContainer}>
            {tagDetails.map((tag) => (
              <View
                key={tag.tag_name}
                style={[styles.tagBadge, { backgroundColor: tag.color + '20', borderColor: tag.color }]}
              >
                {tag.icon && (
                  <Ionicons name={tag.icon as any} size={12} color={tag.color} />
                )}
                <Text style={[styles.tagBadgeText, { color: tag.color }]}>
                  {tag.display_name}
                </Text>
              </View>
            ))}
          </View>
        )}

        {distance !== null ? (
          <TouchableOpacity
            style={styles.summaryLineRow}
            activeOpacity={0.8}
            onPress={async () => {
              if (!run.facility) return;
              const ok = await openDirections({
                latitude: run.facility.latitude,
                longitude: run.facility.longitude,
                address: run.facility.address,
                label: run.facility.name,
              });
              if (!ok) showAppError(undefined, 'Could not open directions');
            }}
          >
            <Ionicons name="location-outline" size={16} color="#666" />
            <Text style={styles.summaryLineText}>
              {distance < CHECK_IN_DISTANCE_NEAR_THRESHOLD_MILES
                ? `${Math.round(distance * 5280)} ft away`
                : `${distance.toFixed(2)} mi away`}
              {'  '}•{'  '}
              <Text style={styles.directionsLinkText}>Get directions</Text>
            </Text>
          </TouchableOpacity>
        ) : null}

        {isJoined && !checkedIn ? (
          <View style={styles.summaryHintRow}>
            <Ionicons
              name={canCheckIn ? 'checkmark-circle' : 'information-circle-outline'}
              size={16}
              color={canCheckIn ? '#34C759' : '#999'}
            />
            <Text style={styles.summaryHintText}>
              {canCheckIn
                ? "You're close enough to check in. Use Leave below if you can't make it."
                : "Check-in unlocks within 0.06 mi (100m). Use Leave below if you can't make it."}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Weather Alert (Rain Check) */}
      {weatherAlert && !weatherAlertDismissed && (status === 'upcoming' || status === 'confirmed') && (
        <View style={styles.section}>
          <RainCheckAlertCard
            alert={weatherAlert}
            weather={weatherData || undefined}
            facilityName={run.facility?.name}
            onDismiss={onDismissWeatherAlert}
          />
        </View>
      )}

      {/* Options: Weather + Calendar + Reminders + Playlist */}
      <View style={styles.section}>
        <TouchableOpacity
          style={styles.toolsHeaderRow}
          activeOpacity={0.9}
          onPress={onToggleTools}
        >
          <View style={styles.toolsHeaderLeft}>
            <Ionicons name="options-outline" size={16} color="#666" />
            <Text style={styles.label}>Options</Text>
          </View>
          <View style={styles.toolsHeaderRight}>
            <Text style={styles.toolsHintText}>Weather • Calendar • Reminders • Playlist</Text>
            <Ionicons
              name={toolsExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color="#999"
            />
          </View>
        </TouchableOpacity>

        {toolsExpanded ? (
          <View style={styles.toolsBody}>
            {/* Weather */}
            {run.facility ? (
              <View style={styles.toolsBlock}>
                <Text style={styles.toolsBlockTitle}>Weather</Text>
                <View style={styles.weatherRow}>
                  <WeatherBadge
                    lat={run.facility.latitude}
                    lon={run.facility.longitude}
                    timeISO={run.start_time}
                    size="md"
                    showPrecip
                  />
                  <Text style={styles.weatherHint}>Forecast for around start time</Text>
                </View>
              </View>
            ) : null}

            {/* Calendar */}
            {isJoined ? (
              <View style={styles.toolsBlock}>
                <Text style={styles.toolsBlockTitle}>Calendar</Text>
                <TouchableOpacity
                  style={[styles.chatButton, styles.calendarButton]}
                  onPress={calendarEventId ? onRemoveFromCalendar : onAddToCalendar}
                  disabled={calendarLoading}
                >
                  {calendarLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="calendar" size={20} color="#fff" />
                      <Text style={styles.chatButtonText}>
                        {calendarEventId ? 'Remove from Calendar' : 'Add to Calendar'}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color="rgba(255,255,255,0.6)"
                      />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Reminders */}
            {isJoined ? (
              <View style={styles.toolsBlock}>
                <Text style={styles.toolsBlockTitle}>Reminders</Text>
                <Text style={styles.reminderHintText}>
                  Set reminders for this run (overrides your default settings).
                </Text>
                <View style={styles.reminderChipsRow}>
                  {REMINDER_MINUTE_OPTIONS.map((m) => {
                    const selected = runReminderMinutes.includes(m);
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[styles.reminderChip, selected && styles.reminderChipActive]}
                        onPress={() => onToggleReminderMinute(m)}
                        disabled={savingRunReminders}
                      >
                        <Ionicons
                          name="notifications-outline"
                          size={14}
                          color={selected ? '#fff' : '#999'}
                        />
                        <Text
                          style={[
                            styles.reminderChipText,
                            selected && styles.reminderChipTextActive,
                          ]}
                        >
                          {m >= 60 ? '1h' : `${m}m`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.reminderButtonsRow}>
                  <TouchableOpacity
                    style={styles.reminderSecondaryBtn}
                    onPress={onClearReminders}
                    disabled={savingRunReminders}
                  >
                    <Text style={styles.reminderSecondaryText}>Use Default</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.reminderPrimaryBtn}
                    onPress={onSaveReminders}
                    disabled={savingRunReminders}
                  >
                    {savingRunReminders ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.reminderPrimaryText}>Save</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <Text style={styles.toolsSignedOutHint}>
                Join this run to use Calendar & Reminders.
              </Text>
            )}

            {/* Game Day Music */}
            <View style={styles.toolsBlock}>
              <View style={styles.musicHeader}>
                <View style={styles.musicHeaderLeft}>
                  <Ionicons name="musical-notes" size={18} color="#1DB954" />
                  <Text style={styles.toolsBlockTitle}>Game Day Music</Text>
                </View>
                {isJoined && (
                  <TouchableOpacity style={styles.addPlaylistBtn} onPress={onOpenAddPlaylist}>
                    <Ionicons name="add" size={18} color="#34C759" />
                    <Text style={styles.addPlaylistBtnText}>Add</Text>
                  </TouchableOpacity>
                )}
              </View>
              {playlists.length > 0 ? (
                <View style={styles.playlistsList}>
                  {playlists.map((playlist) => (
                    <MusicPlaylistCard
                      key={playlist.id}
                      playlist={playlist}
                      isOwner={playlist.userId === user?.id}
                      onRemove={() => onRemovePlaylist(playlist.id)}
                      compact
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.noPlaylistsContainer}>
                  <Ionicons name="musical-notes-outline" size={32} color="#ccc" />
                  <Text style={styles.noPlaylistsText}>No playlists shared yet</Text>
                  {isJoined && (
                    <Text style={styles.noPlaylistsHint}>
                      Share your game day playlist from Spotify or Audiomack!
                    </Text>
                  )}
                </View>
              )}
            </View>
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  label: { fontSize: 14, fontWeight: '700', color: '#667', marginBottom: 4 },
  postRunCard: {
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.2)',
  },
  postRunGradient: { padding: 20, alignItems: 'center' },
  postRunIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  postRunTitle: { fontSize: 18, fontWeight: '900', color: Colors.textLight, marginBottom: 4 },
  postRunSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#667',
    textAlign: 'center',
    marginBottom: 14,
  },
  postRunActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  postRunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#34C759',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  postRunBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  postRunBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.3)',
    backgroundColor: 'rgba(52,199,89,0.08)',
  },
  postRunBtnSecondaryText: { fontSize: 14, fontWeight: '700', color: '#34C759' },
  friendsGoingCard: {
    marginBottom: 16,
    borderRadius: 14,
    padding: 14,
    backgroundColor: 'rgba(52,199,89,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.15)',
  },
  friendsGoingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  friendsGoingTitle: { fontSize: 14, fontWeight: '800', color: '#34C759' },
  friendsGoingScroll: { flexDirection: 'row', gap: 10, paddingBottom: 4 },
  friendGoingChip: { alignItems: 'center', gap: 4, width: 60 },
  friendGoingAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  friendGoingAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(52,199,89,0.3)',
  },
  friendGoingInitial: { fontSize: 15, fontWeight: '800', color: '#34C759' },
  friendGoingName: { fontSize: 11, fontWeight: '700', color: Colors.textGreenMid, textAlign: 'center' },
  inviteFriendsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  inviteFriendsBtnText: { fontSize: 12, fontWeight: '700', color: '#34C759' },
  inviteFriendsCardEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    borderRadius: 14,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  inviteFriendsEmptyTitle: { fontSize: 14, fontWeight: '700', color: Colors.textGreenMid },
  inviteFriendsEmptySubtitle: { fontSize: 12, fontWeight: '600', color: '#667', marginTop: 2 },
  summaryCard: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 16,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  summaryTopRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  joinedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.18)',
  },
  joinedPillText: { fontSize: 12, fontWeight: '800', color: '#34C759' },
  summaryLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  summaryLineText: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.textGreenMid },
  entryFeeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.35)',
  },
  entryFeeContent: { flex: 1 },
  entryFeeLabel: { fontSize: 13, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  entryFeeAmount: { fontSize: 24, fontWeight: '800', color: '#34C759' },
  summaryGrid: { flexDirection: 'row', gap: 12, marginTop: 6, marginBottom: 10 },
  summaryCell: { flex: 1 },
  summaryKicker: { fontSize: 12, fontWeight: '700', color: '#667', marginBottom: 4 },
  summaryValue: { fontSize: 14, fontWeight: '900', color: Colors.textLight },
  summaryHintRow: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryHintText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#667' },
  directionsLinkText: { color: '#34C759', fontWeight: '800' },
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 8 },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  tagBadgeText: { fontSize: 11, fontWeight: '700' },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  statusText: { fontSize: 14, fontWeight: '700' },
  templateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(175,82,222,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  templateBadgeText: { fontSize: 12, fontWeight: '700', color: '#AF52DE' },
  toolsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  toolsHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolsHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolsHintText: { fontSize: 12, color: '#667', fontWeight: '600' },
  toolsBody: {
    marginTop: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  toolsBlock: { marginBottom: 14 },
  toolsBlockTitle: { fontSize: 13, fontWeight: '800', color: Colors.textGreenMid, marginBottom: 8 },
  toolsSignedOutHint: { marginTop: 4, fontSize: 12, color: '#667', fontWeight: '600' },
  weatherRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  weatherHint: { flex: 1, textAlign: 'right', fontSize: 12, color: '#667' },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#34C759',
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  calendarButton: { backgroundColor: '#5ac8fa' },
  chatButtonText: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
  reminderHintText: { fontSize: 12, color: '#667', marginTop: 4, marginBottom: 10 },
  reminderChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  reminderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  reminderChipActive: { backgroundColor: '#34C759', borderColor: '#34C759' },
  reminderChipText: { fontSize: 12, fontWeight: '700', color: '#667' },
  reminderChipTextActive: { color: '#fff' },
  reminderButtonsRow: { flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  reminderSecondaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  reminderSecondaryText: { color: Colors.textGreenMid, fontSize: 14, fontWeight: '700' },
  reminderPrimaryBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#34C759',
  },
  reminderPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  musicHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  musicHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 16,
  },
  addPlaylistBtnText: { fontSize: 13, fontWeight: '600', color: '#34C759' },
  playlistsList: { gap: 8 },
  noPlaylistsContainer: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  noPlaylistsText: { fontSize: 14, fontWeight: '600', color: '#667', marginTop: 8 },
  noPlaylistsHint: { fontSize: 12, color: '#556', marginTop: 4, textAlign: 'center' },
});
