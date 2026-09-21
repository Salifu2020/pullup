import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Run, User, WaitlistParticipant } from '../../types';
import { CarpoolSection } from '../CarpoolSection';
import { getSkillLevelColor, getSkillLevelIcon, getSkillLevelLabel } from '../../services/skillLevel';
import { Colors, FontWeight } from '../../styles/typography';
import { mediumHaptic } from '../../utils/haptics';

export interface RunPeopleTabProps {
  run: Run;
  user: User | null;
  friendsGoing: User[];
  waitlistList: WaitlistParticipant[];
  waitlistStatus: WaitlistParticipant | null;
  isJoined: boolean;
  onShareRun: () => void;
  invitingFriends?: boolean;
  onUpdate: () => void;
}

export function RunPeopleTab({
  run,
  user,
  friendsGoing,
  waitlistList,
  isJoined,
  onShareRun,
  invitingFriends = false,
  onUpdate,
}: RunPeopleTabProps) {
  const router = useRouter();
  const [showMore, setShowMore] = useState(false);

  const participantCount = run.participants?.length ?? 0;
  const canShowCarpool = participantCount > 0;
  const canShowTeamBalancer = participantCount >= 2;
  const hasMoreTools = canShowCarpool || canShowTeamBalancer;

  return (
    <>
      {isJoined ? (
        <TouchableOpacity
          style={styles.shareAllRow}
          onPress={onShareRun}
          activeOpacity={0.8}
          disabled={invitingFriends}
          accessibilityRole="button"
          accessibilityLabel="Share this game with all friends"
        >
          {invitingFriends ? (
            <ActivityIndicator size="small" color="#34C759" />
          ) : (
            <Ionicons name="people-outline" size={16} color="#34C759" />
          )}
          <Text style={styles.shareAllText}>
            {invitingFriends ? 'Sharing with friends…' : 'Share with all friends'}
          </Text>
          {!invitingFriends ? (
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.35)" />
          ) : null}
        </TouchableOpacity>
      ) : null}

      {friendsGoing.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.label}>Friends going</Text>
          <View style={styles.friendsList}>
            {friendsGoing.map((friend) => (
              <TouchableOpacity
                key={friend.id}
                style={styles.friendItem}
                onPress={() => router.push(`/player/${friend.id}`)}
              >
                {friend.avatar_url ? (
                  <Image
                    source={{ uri: friend.avatar_url }}
                    style={styles.friendAvatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.friendAvatarPlaceholder}>
                    <Ionicons name="person" size={16} color="#666" />
                  </View>
                )}
                <Text style={styles.friendName}>{friend.name || 'Anonymous'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}

      {run.participants && run.participants.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.label}>Participants</Text>
          <View style={styles.participantsList}>
            {run.participants.map((participant) => {
              const participantUser = participant.user;
              const isCurrentUser = participant.user_id === user?.id;
              return (
                <TouchableOpacity
                  key={participant.id}
                  style={styles.participantCard}
                  onPress={() => {
                    if (!isCurrentUser) router.push(`/player/${participant.user_id}`);
                    else router.push('/(tabs)/profile');
                  }}
                >
                  <View style={styles.participantAvatar}>
                    {participantUser?.avatar_url ? (
                      <Image
                        source={{ uri: participantUser.avatar_url }}
                        style={styles.participantAvatarImage}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons
                        name="person"
                        size={24}
                        color={isCurrentUser ? '#34C759' : '#666'}
                      />
                    )}
                  </View>
                  <View style={styles.participantInfo}>
                    <View style={styles.participantNameRow}>
                      <Text style={styles.participantName}>
                        {`${participantUser?.name || 'Anonymous'}${isCurrentUser ? ' (You)' : ''}`}
                      </Text>
                      {participantUser?.skill_level ? (
                        <View
                          style={[
                            styles.skillBadge,
                            {
                              backgroundColor:
                                getSkillLevelColor(participantUser.skill_level) + '20',
                            },
                          ]}
                        >
                          <Ionicons
                            name={getSkillLevelIcon(participantUser.skill_level) as any}
                            size={10}
                            color={getSkillLevelColor(participantUser.skill_level)}
                          />
                          <Text
                            style={[
                              styles.skillBadgeText,
                              { color: getSkillLevelColor(participantUser.skill_level) },
                            ]}
                          >
                            {getSkillLevelLabel(participantUser.skill_level)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.participantMeta}>
                      {participant.checked_in ? (
                        <View style={styles.checkedInBadge}>
                          <Ionicons name="checkmark-circle" size={14} color="#34C759" />
                          <Text style={styles.checkedInText}>Checked in</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {!isCurrentUser ? (
                    <Ionicons name="chevron-forward" size={20} color="#999" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.label}>Participants</Text>
          <Text style={styles.emptyText}>No one has joined yet.</Text>
        </View>
      )}

      {waitlistList.length > 0 && (
        <View style={styles.section}>
          <View style={styles.waitlistHeader}>
            <Text style={styles.label}>Waitlist</Text>
            <View style={styles.waitlistCountBadge}>
              <Ionicons name="time-outline" size={14} color="#FF9500" />
              <Text style={styles.waitlistCountText}>{waitlistList.length} waiting</Text>
            </View>
          </View>
          <Text style={styles.waitlistHint}>
            Players are automatically added when spots open up, in position order.
          </Text>
          <View style={styles.waitlistListContainer}>
            {waitlistList.map((entry) => {
              const isCurrentUser = entry.user_id === user?.id;
              return (
                <TouchableOpacity
                  key={entry.id}
                  style={[
                    styles.waitlistCard,
                    isCurrentUser && styles.waitlistCardHighlighted,
                  ]}
                  onPress={() => {
                    if (!isCurrentUser) router.push(`/player/${entry.user_id}`);
                    else router.push('/(tabs)/profile');
                  }}
                >
                  <View style={styles.waitlistPositionBadge}>
                    <Text style={styles.waitlistPositionText}>#{entry.position}</Text>
                  </View>
                  <View style={styles.waitlistUserAvatar}>
                    {entry.user?.avatar_url ? (
                      <Image
                        source={{ uri: entry.user.avatar_url }}
                        style={styles.waitlistAvatarImage}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons
                        name="person"
                        size={20}
                        color={isCurrentUser ? '#FF9500' : '#666'}
                      />
                    )}
                  </View>
                  <View style={styles.waitlistUserInfo}>
                    <Text
                      style={[
                        styles.waitlistUserName,
                        isCurrentUser && styles.waitlistUserNameHighlighted,
                      ]}
                    >
                      {`${entry.user?.name || 'Anonymous'}${isCurrentUser ? ' (You)' : ''}`}
                    </Text>
                    <Text style={styles.waitlistJoinedTime}>
                      {`Joined ${new Date(entry.created_at).toLocaleDateString()}`}
                    </Text>
                  </View>
                  {!isCurrentUser && (
                    <Ionicons name="chevron-forward" size={18} color="#999" />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {hasMoreTools ? (
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.moreToggle}
            onPress={() => {
              mediumHaptic();
              setShowMore((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityLabel={showMore ? 'Hide more tools' : 'Show more tools'}
          >
            <Text style={styles.moreToggleText}>{showMore ? 'Less' : 'More'}</Text>
            <Ionicons
              name={showMore ? 'chevron-up' : 'chevron-down'}
              size={14}
              color="rgba(255,255,255,0.45)"
            />
          </TouchableOpacity>

          {showMore ? (
            <View style={styles.moreBody}>
              {canShowCarpool ? (
                <CarpoolSection
                  runId={run.id}
                  participants={run.participants || []}
                  currentUserId={user?.id}
                  isJoined={isJoined}
                  onUpdate={onUpdate}
                />
              ) : null}

              {canShowTeamBalancer ? (
                <TouchableOpacity
                  style={styles.moreToolRow}
                  onPress={() =>
                    router.push({ pathname: '/team-balancer', params: { runId: run.id } })
                  }
                  activeOpacity={0.8}
                >
                  <Ionicons name="git-branch-outline" size={18} color="rgba(255,255,255,0.55)" />
                  <View style={styles.moreToolCopy}>
                    <Text style={styles.moreToolTitle}>Balance teams</Text>
                    <Text style={styles.moreToolHint}>Split players into fair sides</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.25)" />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  shareAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 20,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52,199,89,0.25)',
  },
  shareAllText: {
    flex: 1,
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  section: { marginBottom: 24 },
  label: { fontSize: 14, fontWeight: '700', color: '#667', marginBottom: 4 },
  emptyText: { fontSize: 13, color: '#667' },
  friendsList: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 6,
  },
  friendAvatar: { width: 24, height: 24, borderRadius: 12 },
  friendAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  friendName: { fontSize: 14, color: '#34C759', fontWeight: '600' },
  participantsList: { marginTop: 8, gap: 8 },
  participantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  participantAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  participantAvatarImage: { width: 44, height: 44, borderRadius: 22 },
  participantInfo: { flex: 1 },
  participantNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  participantName: { fontSize: 16, fontWeight: '600', color: Colors.textLight, marginBottom: 4 },
  participantMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  skillBadgeText: { fontSize: 10, fontWeight: '700' },
  checkedInBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  checkedInText: { fontSize: 12, color: '#34C759', fontWeight: '600' },
  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
  },
  moreToggleText: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 13,
    fontWeight: FontWeight.semiBold,
  },
  moreBody: { gap: 12, marginTop: 4 },
  moreToolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  moreToolCopy: { flex: 1 },
  moreToolTitle: { color: '#fff', fontSize: 15, fontWeight: FontWeight.semiBold },
  moreToolHint: { color: 'rgba(255,255,255,0.45)', fontSize: 12, marginTop: 2 },
  waitlistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  waitlistCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,149,0,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  waitlistCountText: { fontSize: 12, fontWeight: '700', color: '#FF9500' },
  waitlistHint: { fontSize: 12, color: '#667', marginBottom: 12 },
  waitlistListContainer: { gap: 8 },
  waitlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  waitlistCardHighlighted: {
    backgroundColor: 'rgba(255,149,0,0.08)',
    borderColor: '#FF9500',
  },
  waitlistPositionBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FF9500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitlistPositionText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  waitlistUserAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  waitlistAvatarImage: { width: 40, height: 40, borderRadius: 20 },
  waitlistUserInfo: { flex: 1 },
  waitlistUserName: { fontSize: 15, fontWeight: '600', color: Colors.textLight, marginBottom: 2 },
  waitlistUserNameHighlighted: { color: '#FF9500' },
  waitlistJoinedTime: { fontSize: 12, color: '#667' },
});
