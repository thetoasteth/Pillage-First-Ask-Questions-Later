import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import {
  use,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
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
import { ApiContext } from 'app/(game)/providers/api-context';
import { closeApiWorker } from 'app/(game)/providers/utils/api-worker-manager';
import { Button } from 'app/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Separator } from 'app/components/ui/separator';
import { clearPreloadedAssetsMarker } from 'app/utils/pocket-asset-preloader';
import {
  getPocketPlayModePreference,
  getPocketSyncState,
  isBrowserLocalPlaySupported,
  type PocketPlayModePreference,
  setPendingWorldOpenAction,
  setPocketPlayModePreference,
  subscribePocketPlayModePreference,
  subscribePocketSyncState,
} from 'app/utils/pocket-sync';

const formatRelativeSyncTime = (timestamp: number | null, now: number): string => {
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

export const PocketSyncIndicator = () => {
  if (!env.SERVER_WORLD_STORAGE) {
    return null;
  }

  return <PocketSyncIndicatorInner />;
};

const PocketSyncIndicatorInner = () => {
  const { exportLocalBackup, serverSlug, syncNow } = use(ApiContext);
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const notifiedConflictRef = useRef(false);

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

  useEffect(() => {
    if (syncState.status === 'conflict' && !notifiedConflictRef.current) {
      notifiedConflictRef.current = true;
      toast.error('World sync conflict', {
        description:
          syncState.conflictLease?.deviceName
            ? `${syncState.conflictLease.deviceName} took over this world. Click the sync status pill to resolve.`
            : 'Another device modified this world. Click the sync status pill to resolve.',
      });
    } else if (syncState.status !== 'conflict') {
      notifiedConflictRef.current = false;
    }
  }, [syncState.conflictLease?.deviceName, syncState.status]);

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
    setIsOpen(false);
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
    setIsOpen(false);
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

  const pill = (() => {
    switch (syncState.status) {
      case 'conflict':
        return {
          className:
            'border-destructive/60 bg-destructive/15 text-destructive hover:bg-destructive/20',
          icon: <LuTriangleAlert className="size-3.5 shrink-0" />,
          label: 'Sync conflict',
        };
      case 'offline':
        return {
          className:
            'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15',
          icon: <LuCloudOff className="size-3.5 shrink-0" />,
          label: 'Offline',
        };
      case 'syncing':
        return {
          className:
            'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/15',
          icon: <LuRefreshCw className="size-3.5 shrink-0 animate-spin" />,
          label: 'Syncing…',
        };
      case 'dirty':
        return {
          className:
            'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15',
          icon: <LuLaptop className="size-3.5 shrink-0" />,
          label: 'Local · pending sync',
        };
      case 'synced':
        return {
          className:
            'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15',
          icon: <LuLaptop className="size-3.5 shrink-0" />,
          label: `Local · ${formatRelativeSyncTime(syncState.lastSyncedAt, now)}`,
        };
      case 'initializing':
        return {
          className:
            'border-border bg-card text-muted-foreground hover:bg-accent',
          icon: <LuRefreshCw className="size-3.5 shrink-0 animate-spin" />,
          label: 'Loading…',
        };
      default:
        return {
          className:
            'border-border bg-card/80 text-muted-foreground hover:bg-accent hover:text-foreground',
          icon: <LuCloud className="size-3.5 shrink-0" />,
          label: 'Pocket server',
        };
    }
  })();

  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
              pill.className,
            )}
          >
            {pill.icon}
            <span className="truncate max-w-44">{pill.label}</span>
          </button>
        }
      />
      <PopoverContent
        align="start"
        className="w-80 rounded-lg p-3 shadow-xl"
        side="bottom"
      >
        <div className="flex flex-col gap-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-semibold text-foreground">
                {syncState.mode === 'local'
                  ? 'Playing locally on this device'
                  : 'Playing live on Pocket server'}
              </div>
              <div className="text-muted-foreground mt-0.5">
                {syncState.mode === 'local'
                  ? `Syncs to Pocket every 2 min · last synced ${formatRelativeSyncTime(syncState.lastSyncedAt, now)}`
                  : 'Every action runs directly on your Pocket server.'}
              </div>
            </div>
            {syncState.version !== null && (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
                v{syncState.version}
              </span>
            )}
          </div>

          {syncState.latencyMs !== null && (
            <div className="text-muted-foreground">
              Pocket latency: <span className="font-mono">{syncState.latencyMs} ms</span>
            </div>
          )}

          {syncState.status === 'conflict' && (
            <div className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-destructive">
              <div className="font-semibold">Another device took over</div>
              <p className="text-foreground/90">
                {syncState.conflictLease?.deviceName
                  ? `${syncState.conflictLease.deviceName} is now editing this world`
                  : 'A newer snapshot exists on the Pocket server'}
                {syncState.conflictServerVersion
                  ? ` (server v${syncState.conflictServerVersion}).`
                  : '.'}{' '}
                Your local progress is still safe in this browser.
              </p>
              <div className="flex flex-col gap-1.5">
                {exportLocalBackup && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={handleDownloadBackup}
                  >
                    <LuDownload className="size-3.5" />
                    Download local backup (.sqlite3)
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
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-800 dark:text-amber-200">
              Sync paused ({syncState.lastError}). You can keep playing — progress
              is saved locally and will sync automatically when reconnected.
            </div>
          )}

          {syncState.mode === 'local' && syncState.status !== 'conflict' && (
            <div className="flex flex-wrap gap-1.5">
              {syncNow && (
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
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
              {exportLocalBackup && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={handleDownloadBackup}
                  title="Download a local .sqlite3 backup"
                >
                  <LuDownload className="size-3.5" />
                  Backup
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="w-full text-muted-foreground"
                disabled={isBusy}
                onClick={() => {
                  clearPreloadedAssetsMarker();
                  window.location.reload();
                }}
              >
                Re-download local assets
              </Button>
            </div>
          )}

          <Separator />

          <div className="flex flex-col gap-1.5">
            <div className="font-medium text-foreground">
              Play mode on this browser
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'local', label: 'This device' },
                  { id: 'server', label: 'Server' },
                ] as const
              ).map(({ id, label }) => {
                const disabled =
                  isBusy || (id === 'local' && !localSupported);
                const selected = modePreference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleSwitchMode(id)}
                    className={clsx(
                      'rounded-md border px-2 py-1 text-center text-xs font-medium transition-colors',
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
              <div className="text-muted-foreground">
                Local play requires HTTPS (secure browser storage).
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
