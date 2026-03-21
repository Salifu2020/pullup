import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Run, User, WaitlistParticipant } from '../../types';
import { CarpoolSection } from '../CarpoolSection';
import { getSkillLevelColor, getSkillLevelIcon, getSkillLevelLabel } from '../../services/skillLevel';
import { Colors } from '../../styles/typography';

export interface RunPeopleTabProps {
  run: Run;
  user: User | null;
  friendsGoing: User[];
  waitlistList: WaitlistParticipant[];
  waitlistStatus: WaitlistParticipant | null;
  isJoined: boolean;
  onShareRun: () => void;
  onUpdate: () => void;
}

export function RunPeopleTab({
  run,
  user,
  friendsGoing,
  waitlistList,
  waitlistStatus,
  isJoined,
  onShareRun,
  onUpdate,
}: RunPeopleTabProps) {
  const router = useRouter();

  return (
    <>
      {friendsGoing.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.label}>Friends Going</Text>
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

      {/* Carpool / Ride Share */}
      {run.participants && run.participants.length > 0 && (
        <CarpoolSection
          runId={run.id}
          participants={run.participants}
          currentUserId={user?.id}
          isJoined={isJoined}
          onUpdate={onUpdate}
        />
      )}

      {/* Team Balancer */}
      {run.participants && run.participants.length >= 2 && (
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.teamBalancerButton}
            onPress={() =>
              router.push({ pathname: '/team-balancer', params: { runId: run.id } })
            }
          >
            <Ionicons name="git-branch-outline" size={20} color="#fff" />
            <Text style={styles.teamBalancerButtonText}>Balance Teams</Text>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
        </View>
      )}

      {/* Waitlist */}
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
    </>
  );
}

const styles = StyleSheet.create({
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
  teamBalancerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#34C759',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 10,
  },
  teamBalancerButtonText: { color: '#fff', fontSize: 15, fontWeight: '700', flex: 1 },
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
