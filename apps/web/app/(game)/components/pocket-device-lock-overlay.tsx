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
  const { exportLocalBackup, serverSlug, syncNow } = use(ApiContext);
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
  const heading = activeOtherDeviceName
    ? 'Playing on another device'
    : otherDeviceName
      ? 'Updated on another device'
      : 'Newer save on Pocket server';
  const handlePlayHere = async () => {
    if (isBusy) {
      return;
    }
    if (
      hasUnsyncedChanges &&
      !window.confirm(
        'Replace this device’s local save? Unsynced edits will be lost.',
      )
    ) {
      return;
    }
    setBusyAction('takeover');
    try {
      setPendingWorldOpenAction(serverSlug, {
        forceCheckout: true,
        expectedVersion: hasUnsyncedChanges
          ? syncState.conflictServerVersion
          : undefined,
        preferMode: syncState.mode,
        resolution: 'use-server',
      });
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
    if (
      !window.confirm(
        'Overwrite the Pocket server save and take over this world?',
      )
    ) {
      return;
    }
    setBusyAction('overwrite');
    try {
      const ok = await syncNow({ force: true });
      if (ok) {
        toast.success('This device is now active and synced to your Pocket');
      } else {
        toast.error(
          'Overwrite was not confirmed. Check the latest save before retrying.',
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
                  This world is currently active on{' '}
                  <strong className="font-medium text-foreground">
                    {activeOtherDeviceName}
                  </strong>
                  .
                </>
              ) : otherDeviceName ? (
                <>
                  This world was last played on{' '}
                  <strong className="font-medium text-foreground">
                    {otherDeviceName}
                  </strong>
                  .
                </>
              ) : (
                'A newer save exists on your Pocket server.'
              )}{' '}
              Only one device can play a world at a time so your stats and
              progress stay in sync.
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
              ? 'Switching to this device…'
              : hasUnsyncedChanges
                ? 'Play here with latest from server'
                : 'Play on this device'}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Locks the session on {otherDeviceName ?? 'the other device'} and
            loads the latest save from your Pocket server.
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
                    : 'Overwrite server with this device'}
                </Button>
              )}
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
