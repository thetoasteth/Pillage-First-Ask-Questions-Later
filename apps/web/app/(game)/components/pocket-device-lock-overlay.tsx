import { use, useState, useSyncExternalStore } from 'react';
import { LuDownload, LuLaptop, LuLock, LuRefreshCw } from 'react-icons/lu';
import { RxExit } from 'react-icons/rx';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { env } from '@pillage-first/utils/env';
import { PocketSaveTimes } from 'app/(game)/components/pocket-save-times';
import { ApiContext } from 'app/(game)/providers/api-context';
import { closeApiWorker } from 'app/(game)/providers/utils/api-worker-manager';
import { Button } from 'app/components/ui/button';
import {
  getPocketSyncState,
  setPendingWorldOpenAction,
  subscribePocketSyncState,
} from 'app/utils/pocket-sync';

const triggerSqliteDownload = (bytes: Uint8Array, slug: string): void => {
  const copy = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([copy], { type: 'application/vnd.sqlite3' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}-local-backup.sqlite3`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Full-screen blocking overlay shown whenever another device takes over the
 * active session for this game world. Enforces one active device at a time so
 * local and server states never silently diverge.
 */
export const PocketDeviceLockOverlay = () => {
  if (!env.SERVER_WORLD_STORAGE) {
    return null;
  }

  return <PocketDeviceLockOverlayInner />;
};

const PocketDeviceLockOverlayInner = () => {
  const { exportLocalBackup, resumeSession, serverSlug, syncNow } =
    use(ApiContext);
  const navigate = useNavigate();
  const [busyAction, setBusyAction] = useState<
    'backup' | 'leave' | 'overwrite' | 'takeover' | null
  >(null);

  const syncState = useSyncExternalStore(
    (onStoreChange) => subscribePocketSyncState(serverSlug, onStoreChange),
    () => getPocketSyncState(serverSlug),
    () => getPocketSyncState(serverSlug),
  );

  if (syncState.status !== 'conflict') {
    return null;
  }

  const isBusy = busyAction !== null;
  const activeOtherDeviceName = syncState.conflictLease?.deviceName;
  const otherDeviceName = activeOtherDeviceName ?? syncState.conflictDeviceName;
  const hasUnsyncedChanges =
    syncState.mode === 'local' && syncState.hasUnsyncedLocalChanges === true;
  const heading = hasUnsyncedChanges
    ? 'Choose which save to use'
    : activeOtherDeviceName
      ? 'Playing on another device'
      : otherDeviceName
        ? 'Updated on another device'
        : 'Newer save on Pocket server';
  const handlePlayHere = async () => {
    if (isBusy) {
      return;
    }
    setBusyAction('takeover');
    try {
      if (syncState.mode === 'server' && !hasUnsyncedChanges && resumeSession) {
        const ok = await resumeSession();
        if (!ok) {
          toast.error('Unable to switch session to this device');
        }
        setBusyAction(null);
        return;
      }
      setPendingWorldOpenAction(
        serverSlug,
        hasUnsyncedChanges
          ? {
              expectedVersion: syncState.conflictServerVersion,
              forceCheckout: true,
              preferMode: syncState.mode,
              resolution: 'use-server',
            }
          : {
              preferMode: syncState.mode,
            },
      );
      await closeApiWorker(serverSlug, { skipFinalSync: true });
      window.location.reload();
    } catch (error) {
      setBusyAction(null);
      toast.error('Unable to switch session to this device', {
        description:
          error instanceof Error ? error.message : 'Unexpected error.',
      });
    }
  };

  const handleOverwriteServer = async () => {
    if (!syncNow || isBusy) {
      return;
    }
    setBusyAction('overwrite');
    try {
      const ok = await syncNow({ force: true });
      if (ok) {
        toast.success('This device is now active and synced to your Pocket');
      } else {
        toast.error(
          'Could not upload local save. Check the latest save before retrying.',
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadBackup = async () => {
    if (!exportLocalBackup || isBusy) {
      return;
    }
    setBusyAction('backup');
    try {
      const bytes = await exportLocalBackup();
      triggerSqliteDownload(bytes, serverSlug);
      toast.success('Downloaded local backup');
    } catch (error) {
      toast.error('Unable to export local backup', {
        description:
          error instanceof Error ? error.message : 'Unexpected error.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReturnToWorlds = async () => {
    if (isBusy) {
      return;
    }
    setBusyAction('leave');
    try {
      await closeApiWorker(serverSlug, { skipFinalSync: true });
      await navigate('/game-worlds');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pocket-device-lock-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/85 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-full overflow-y-auto w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <LuLock className="size-5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="pocket-device-lock-title"
                className="text-lg font-semibold leading-tight text-foreground"
              >
                {heading}
              </h2>
            </div>
            <p className="text-sm text-muted-foreground">
              {activeOtherDeviceName ? (
                <>
                  Paused here while active on{' '}
                  <strong className="font-medium text-foreground">
                    {activeOtherDeviceName}
                  </strong>
                  . Switch back anytime — your latest progress will sync
                  automatically.
                </>
              ) : otherDeviceName ? (
                <>
                  This world was updated on{' '}
                  <strong className="font-medium text-foreground">
                    {otherDeviceName}
                  </strong>
                  .
                </>
              ) : (
                'A newer save exists on your Pocket server.'
              )}
            </p>
          </div>
        </div>

        <PocketSaveTimes
          slug={serverSlug}
          version={syncState.conflictServerVersion}
          savedAt={syncState.conflictLease?.lastSyncedAt}
        />
        {hasUnsyncedChanges && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            This device has unsynced local changes from before{' '}
            {otherDeviceName ?? 'the other device'} took over. Download a backup
            first if you want to keep a copy, or choose which progress to use.
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <Button
            className="w-full"
            disabled={isBusy}
            onClick={() => void handlePlayHere()}
          >
            {busyAction === 'takeover' ? (
              <LuRefreshCw className="size-4 animate-spin" />
            ) : (
              <LuLaptop className="size-4" />
            )}
            {busyAction === 'takeover'
              ? 'Syncing to this device…'
              : hasUnsyncedChanges
                ? 'Use latest from server'
                : 'Resume on this device'}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {hasUnsyncedChanges
              ? 'Replaces this browser’s unsynced local copy with the latest save from your Pocket server.'
              : `Syncs the latest save from ${otherDeviceName ?? 'your Pocket server'} and pauses the other session.`}
          </p>

          {hasUnsyncedChanges && (
            <div className="mt-1 flex flex-col gap-2 border-t border-border pt-3">
              {exportLocalBackup && (
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => void handleDownloadBackup()}
                >
                  <LuDownload className="size-4" />
                  {busyAction === 'backup'
                    ? 'Exporting backup…'
                    : 'Download local backup'}
                </Button>
              )}
              {syncNow && (
                <Button
                  className="w-full"
                  variant="destructive"
                  disabled={isBusy}
                  onClick={() => void handleOverwriteServer()}
                >
                  {busyAction === 'overwrite'
                    ? 'Uploading this device…'
                    : 'Keep this device’s save'}
                </Button>
              )}
              <p className="text-center text-xs text-muted-foreground">
                Pocket automatically keeps a rolling backup before replacing the
                server save.
              </p>
            </div>
          )}

          <Button
            className="mt-1 w-full"
            variant="outline"
            disabled={isBusy}
            onClick={() => void handleReturnToWorlds()}
          >
            <RxExit className="size-4" />
            Return to Game worlds
          </Button>
        </div>
      </div>
    </div>
  );
};
