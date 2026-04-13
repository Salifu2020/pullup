import React from 'react';
import { ShareSheet } from '../ShareSheet';
import { ConflictWarningModal } from '../ConflictWarningModal';
import { PayToJoinModal } from '../PayToJoinModal';
import { AddPlaylistModal } from '../AddPlaylistModal';
import { ShareContent } from '../../services/socialShare';
import { RunConflict } from '../../services/conflictDetection';
import { Run } from '../../types';

interface RunDetailsOverlaysProps {
  shareContent: ShareContent | null;
  showShareSheet: boolean;
  onCloseShareSheet: () => void;
  conflictWarningVisible: boolean;
  conflicts: RunConflict[];
  targetRunFormat: string;
  onJoinAnyway: () => Promise<void>;
  onCancelConflict: () => void;
  joining: boolean;
  run: Run | null;
  showPayModal: boolean;
  onClosePayModal: () => void;
  onPaySuccess: () => Promise<void>;
  showAddPlaylistModal: boolean;
  onCloseAddPlaylistModal: () => void;
  runId?: string;
  userId?: string;
  onPlaylistAdded: () => Promise<void>;
}

export function RunDetailsOverlays({
  shareContent,
  showShareSheet,
  onCloseShareSheet,
  conflictWarningVisible,
  conflicts,
  targetRunFormat,
  onJoinAnyway,
  onCancelConflict,
  joining,
  run,
  showPayModal,
  onClosePayModal,
  onPaySuccess,
  showAddPlaylistModal,
  onCloseAddPlaylistModal,
  runId,
  userId,
  onPlaylistAdded,
}: RunDetailsOverlaysProps) {
  return (
    <>
      {shareContent && (
        <ShareSheet
          visible={showShareSheet}
          onClose={onCloseShareSheet}
          content={shareContent}
          title="Share Run"
          onShareComplete={(platform, success) => {
            if (success) {
              console.log(`Shared run to ${platform}`);
            }
          }}
        />
      )}

      <ConflictWarningModal
        visible={conflictWarningVisible}
        conflicts={conflicts}
        targetRunFormat={targetRunFormat}
        onJoinAnyway={onJoinAnyway}
        onCancel={onCancelConflict}
        loading={joining}
      />

      {run && (
        <PayToJoinModal
          visible={showPayModal}
          onClose={onClosePayModal}
          runId={run.id}
          priceCents={run.price_cents ?? 500}
          facilityName={run.facility?.name}
          onSuccess={onPaySuccess}
        />
      )}

      {userId && runId && (
        <AddPlaylistModal
          visible={showAddPlaylistModal}
          onClose={onCloseAddPlaylistModal}
          runId={runId}
          userId={userId}
          onPlaylistAdded={onPlaylistAdded}
        />
      )}
    </>
  );
}
