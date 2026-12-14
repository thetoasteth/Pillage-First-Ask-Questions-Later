import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { use, useEffect, useState, useSyncExternalStore } from 'react';
import {
  LuCloud,
  LuCloudOff,
  LuDownload,
  LuLaptop,
  LuRefreshCw,
  LuTriangleAlert,
} from 'react-icons/lu';
import { toast } from 'sonner';
import { env } from '@pillage-first/utils/env';
import { SectionContent } from 'app/(game)/(village-slug)/components/building-layout';
import { ApiContext } from 'app/(game)/providers/api-context';
import { closeApiWorker } from 'app/(game)/providers/utils/api-worker-manager';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Separator } from 'app/components/ui/separator';
import { clearPreloadedAssetsMarker } from 'app/utils/pocket-asset-preloader';
import {
  formatSyncTimestamp,
  getPocketPlayModePreference,
  getPocketSyncState,
  isBrowserLocalPlaySupported,
  type PocketPlayModePreference,
  setPendingWorldOpenAction,
  setPocketPlayModePreference,
  subscribePocketPlayModePreference,
  subscribePocketSyncState,
} from 'app/utils/pocket-sync';

const formatRelativeSyncTime = (
  timestamp: number | null,
  now: number,
): string => {
  if (!timestamp) {
    return 'not yet synced';
  }

  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 15) {
    return 'just now';
  }
  if (diffSec < 60) {
    return `${diffSec}s ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  return `${diffHours}h ago`;
};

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
 * Unobtrusive alert dot rendered on the Preferences icon only when sync is
 * offline or in conflict, plus a one-time toast notification if a conflict
 * happens mid-session.
 */
export const PocketSyncStatusDot = () => {
  if (!env.SERVER_WORLD_STORAGE) {
    return null;
  }

  return <PocketSyncStatusDotInner />;
};

const PocketSyncStatusDotInner = () => {
  const { serverSlug } = use(ApiContext);

  const syncState = useSyncExternalStore(
    (onStoreChange) => subscribePocketSyncState(serverSlug, onStoreChange),
    () => getPocketSyncState(serverSlug),
    () => getPocketSyncState(serverSlug),
  );

  if (syncState.status === 'conflict') {
    return (
      <span
        aria-label="Sync conflict"
        className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-destructive ring-2 ring-card"
      />
    );
  }

  if (syncState.status === 'offline') {
    return (
      <span
        aria-label="Sync offline"
        className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-amber-500 ring-2 ring-card"
      />
    );
  }

  return null;
};

/**
 * Full Pocket sync & local-play controls rendered at the top of Preferences.
 */
export const PocketSyncSettingsSection = () => {
  if (!env.SERVER_WORLD_STORAGE) {
    return null;
  }

  return (
    <>
      <PocketSyncSettingsSectionInner />
      <Separator orientation="horizontal" />
    </>
  );
};

const PocketSyncSettingsSectionInner = () => {
  const { exportLocalBackup, serverSlug, syncNow } = use(ApiContext);
  const queryClient = useQueryClient();
  const [isBusy, setIsBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const syncState = useSyncExternalStore(
    (onStoreChange) => subscribePocketSyncState(serverSlug, onStoreChange),
    () => getPocketSyncState(serverSlug),
    () => getPocketSyncState(serverSlug),
  );

  const modePreference = useSyncExternalStore(
    subscribePocketPlayModePreference,
    getPocketPlayModePreference,
    () => 'auto' as PocketPlayModePreference,
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const localSupported = isBrowserLocalPlaySupported();

  const handleManualSync = async () => {
    if (!syncNow || isBusy) {
      return;
    }
    setIsBusy(true);
    try {
      const ok = await syncNow();
      if (ok) {
        toast.success('Synced world to Pocket server');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleForceUpload = async () => {
    if (!syncNow || isBusy) {
      return;
    }
    setIsBusy(true);
    try {
      const ok = await syncNow({ force: true });
      if (ok) {
        toast.success('Uploaded this session to Pocket server');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (!exportLocalBackup || isBusy) {
      return;
    }
    setIsBusy(true);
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
      setIsBusy(false);
    }
  };

  const handleReloadFromServer = async () => {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    try {
      setPendingWorldOpenAction(serverSlug, {
        forceCheckout: true,
        preferMode: 'local',
        resolution: 'use-server',
      });
      await closeApiWorker(serverSlug, { skipFinalSync: true });
      await queryClient.resetQueries({ queryKey: ['api-worker', serverSlug] });
      window.location.reload();
    } finally {
      setIsBusy(false);
    }
  };

  const handleSwitchMode = async (nextPref: PocketPlayModePreference) => {
    if (isBusy) {
      return;
    }
    setPocketPlayModePreference(nextPref);

    const targetMode =
      nextPref === 'local'
        ? 'local'
        : nextPref === 'server'
          ? 'server'
          : undefined;

    if (targetMode && targetMode === syncState.mode) {
      return;
    }

    setIsBusy(true);
    try {
      if (targetMode) {
        setPendingWorldOpenAction(serverSlug, {
          forceCheckout: true,
          preferMode: targetMode,
        });
      }
      await closeApiWorker(serverSlug);
      await queryClient.resetQueries({ queryKey: ['api-worker', serverSlug] });
      window.location.reload();
    } catch (error) {
      setIsBusy(false);
      toast.error('Failed to switch play mode', {
        description:
          error instanceof Error ? error.message : 'Unexpected error.',
      });
    }
  };

  const statusBadge = (() => {
    switch (syncState.status) {
      case 'conflict':
        return {
          className:
            'border-destructive/50 bg-destructive/15 text-destructive',
          icon: <LuTriangleAlert className="size-3.5 shrink-0" />,
          label: 'Sync conflict',
        };
      case 'offline':
        return {
          className:
            'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300',
          icon: <LuCloudOff className="size-3.5 shrink-0" />,
          label: 'Offline · retrying',
        };
      case 'syncing':
        return {
          className:
            'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
          icon: <LuRefreshCw className="size-3.5 shrink-0 animate-spin" />,
          label: 'Syncing…',
        };
      case 'dirty':
        return {
          className:
            'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
          icon: <LuLaptop className="size-3.5 shrink-0" />,
          label: 'Local · pending sync',
        };
      case 'synced':
        return {
          className:
            'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
          icon: <LuLaptop className="size-3.5 shrink-0" />,
          label: `Local · synced ${formatRelativeSyncTime(syncState.lastSyncedAt, now)}`,
        };
      default:
        return {
          className: 'border-border bg-muted text-muted-foreground',
          icon: <LuCloud className="size-3.5 shrink-0" />,
          label: 'Pocket server',
        };
    }
  })();

  return (
    <SectionContent>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text
          as="h2"
          className="transition-colors"
        >
          Pocket sync &amp; local play
        </Text>
        <div className="flex items-center gap-1.5">
          <span
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
              statusBadge.className,
            )}
          >
            {statusBadge.icon}
            <span>{statusBadge.label}</span>
          </span>
          {(() => {
            const formattedTime = formatSyncTimestamp(
              syncState.lastSyncedAt,
              now,
            );
            if (!formattedTime) {
              return null;
            }
            return (
              <Badge
                variant="secondary"
                className="font-mono text-2xs tabular-nums"
                title={
                  syncState.lastSyncedAt
                    ? new Date(syncState.lastSyncedAt).toLocaleString()
                    : undefined
                }
              >
                {formattedTime}
              </Badge>
            );
          })()}
        </div>
      </div>

      <Text className="text-sm text-muted-foreground">
        {syncState.mode === 'local'
          ? `Playing locally on this device and syncing snapshots to your Pocket ~10s after actions and every 2 minutes (last synced ${formatRelativeSyncTime(syncState.lastSyncedAt, now)}).`
          : 'Playing directly on your Pocket server.'}{' '}
        Only one device can play a world at a time — opening it elsewhere locks
        this device automatically.
        {syncState.latencyMs !== null && (
          <>
            {' '}
            Measured Pocket latency:{' '}
            <span className="font-mono text-foreground">
              {syncState.latencyMs} ms
            </span>
            .
          </>
        )}
      </Text>

      {syncState.status === 'conflict' && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <div className="font-semibold text-destructive">
            Another device took over this world
          </div>
          <p className="text-foreground/90 text-xs">
            {syncState.conflictLease?.deviceName
              ? `${syncState.conflictLease.deviceName} is now editing this world`
              : 'A newer save exists on the Pocket server'}
            {(() => {
              const conflictTime = formatSyncTimestamp(
                syncState.conflictLease?.lastSyncedAt ??
                  syncState.conflictLease?.acquiredAt,
                now,
              );
              return conflictTime ? ` (${conflictTime}).` : '.';
            })()}{' '}
            Your local progress is still safe in this browser.
          </p>
          <div className="flex flex-wrap gap-2">
            {exportLocalBackup && (
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={handleDownloadBackup}
              >
                <LuDownload className="size-3.5" />
                Download local backup
              </Button>
            )}
            <Button
              size="sm"
              variant="destructive"
              disabled={isBusy}
              onClick={handleForceUpload}
            >
              Overwrite server with this session
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={handleReloadFromServer}
            >
              Reload latest from server
            </Button>
          </div>
        </div>
      )}

      {syncState.status === 'offline' && syncState.lastError && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          Sync paused ({syncState.lastError}). You can keep playing — progress
          is saved locally and will sync automatically once reconnected.
        </div>
      )}

        {syncState.mode === 'local' && syncState.status !== 'conflict' && (
          <div className="flex flex-wrap gap-2">
            {syncNow && (
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy || syncState.status === 'syncing'}
                onClick={handleManualSync}
              >
                <LuRefreshCw
                  className={clsx(
                    'size-3.5',
                    (isBusy || syncState.status === 'syncing') && 'animate-spin',
                  )}
                />
                Sync now
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy || syncState.status === 'syncing'}
              onClick={handleReloadFromServer}
            >
              <LuCloud className="size-3.5" />
              Reload from server
            </Button>
            {exportLocalBackup && (
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={handleDownloadBackup}
              >
                <LuDownload className="size-3.5" />
                Download backup
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                clearPreloadedAssetsMarker();
                window.location.reload();
              }}
            >
              <LuRefreshCw className="size-3.5" />
              Re-download local assets
            </Button>
          </div>
        )}

      <div className="flex flex-col gap-1.5 pt-1">
        <div className="text-sm font-semibold text-foreground">
          Play mode on this browser
        </div>
        <div className="grid max-w-sm grid-cols-3 gap-1.5">
          {(
            [
              { id: 'auto', label: 'Auto' },
              { id: 'local', label: 'This device' },
              { id: 'server', label: 'Server' },
            ] as const
          ).map(({ id, label }) => {
            const disabled = isBusy || (id === 'local' && !localSupported);
            const selected = modePreference === id;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => void handleSwitchMode(id)}
                className={clsx(
                  'rounded-md border px-2.5 py-1.5 text-center text-xs font-medium transition-colors',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:bg-accent',
                  disabled && 'opacity-50 cursor-not-allowed',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        {!localSupported && (
          <div className="text-xs text-muted-foreground">
            Local play requires HTTPS (secure browser storage).
          </div>
        )}
      </div>
    </SectionContent>
  );
};
