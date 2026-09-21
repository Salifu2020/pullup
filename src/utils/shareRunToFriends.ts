import { getOrCreateConversation, sendMessage } from '../services/directMessages';
import { getUserReferralCode } from '../services/referrals';
import { getRunShareWebUrl } from './shareLinks';

export interface ShareRunToFriendsResult {
  sent: number;
  failed: number;
}

/**
 * DM a run share link to each friend (one tap from run details).
 * Sends sequentially so notification triggers stay gentle.
 */
export async function shareRunToFriends(options: {
  userId: string;
  runId: string;
  friendIds: string[];
}): Promise<ShareRunToFriendsResult> {
  const { userId, runId, friendIds } = options;
  if (friendIds.length === 0) {
    return { sent: 0, failed: 0 };
  }

  let content = getRunShareWebUrl(runId);
  try {
    const ref = await getUserReferralCode(userId);
    if (ref?.code) {
      content = getRunShareWebUrl(runId, ref.code);
    }
  } catch {
    // Link without referral is fine
  }

  let sent = 0;
  let failed = 0;

  for (const friendId of friendIds) {
    try {
      const conversation = await getOrCreateConversation(userId, friendId);
      await sendMessage(conversation.id, userId, content);
      sent += 1;
    } catch {
      failed += 1;
    }
  }

  return { sent, failed };
}
