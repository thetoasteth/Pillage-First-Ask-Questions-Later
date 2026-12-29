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
import { Link } from 'react-router';
import { toast } from 'sonner';
import { env } from '@pillage-first/utils/env';
import { flushPendingVillageLayoutSync } from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import { SectionContent } from 'app/(game)/(village-slug)/components/building-layout';
import { ApiContext } from 'app/(game)/providers/api-context';
import {
  closeApiWorker,
  finishWorldSession,
} from 'app/(game)/providers/utils/api-worker-manager';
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
import { backupUrl, listWorldBackups } from 'app/utils/server-worlds-api';
import { flushPendingTavernSync } from './tavern/tavern-storage';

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

const labels = {
  initializing: 'Opening',
  synced: 'Saved',
  server: 'Server',
  dirty: 'Pending',
  syncing: 'Saving',
  offline: 'Offline',
  conflict: 'Conflict',
  error: 'Save error',
};

export const PocketSyncHud = () =>
  env.SERVER_WORLD_STORAGE ? <SyncHud /> : null;

const SyncHud = () => {
  const { serverSlug } = use(ApiContext);
  const { status, lastError } = useSyncExternalStore(
    (listener) => subscribePocketSyncState(serverSlug, listener),
    () => getPocketSyncState(serverSlug),
    () => getPocketSyncState(serverSlug),
  );
  const Icon =
    status === 'offline'
      ? LuCloudOff
      : status === 'conflict' || status === 'error'
        ? LuTriangleAlert
        : status === 'syncing' || status === 'dirty'
          ? LuRefreshCw
          : LuCloud;
  return (
    <Link
      to="preferences"
      aria-label={`Pocket sync · ${labels[status]}. Open Preferences`}
      title={lastError ?? labels[status]}
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
        status === 'error' || status === 'conflict'
          ? 'text-destructive'
          : status === 'offline' || status === 'dirty'
            ? 'text-amber-700 dark:text-amber-300'
            : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <Icon
        className={clsx('size-3.5', status === 'syncing' && 'animate-spin')}
      />
      <span className="hidden lg:inline">{labels[status]}</span>
    </Link>
  );
};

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

  if (syncState.status === 'conflict' || syncState.status === 'error') {
    return (
      <span
        role="img"
        aria-label={labels[syncState.status]}
        className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-destructive ring-2 ring-card"
      />
    );
  }

  if (syncState.status === 'offline') {
    return (
      <span
        role="img"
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
  const [history, setHistory] = useState<Awaited<
    ReturnType<typeof listWorldBackups>
  > | null>(null);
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
      } else {
        toast.warning(
          'Save still pending. Check the sync status before switching devices.',
        );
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
    if (
      isBusy ||
      (syncState.hasUnsyncedLocalChanges &&
        !window.confirm(
          'Replace this device’s local save with the Pocket server copy? Unsynced edits will be lost.',
        ))
    ) {
      return;
    }
    setIsBusy(true);
    await closeApiWorker(serverSlug, { skipFinalSync: true });
    setPendingWorldOpenAction(serverSlug, {
      expectedVersion: syncState.hasUnsyncedLocalChanges
        ? (syncState.version ?? undefined)
        : undefined,
      preferMode: 'local',
      resolution: 'use-server',
    });
    window.location.reload();
  };

  const finish = async (
    action: 'handoff' | 'switch' | 'restore',
    preference?: PocketPlayModePreference,
    backupId?: string,
  ) => {
    if (isBusy) {
      return;
    }
    if (preference && preference === syncState.mode) {
      setPocketPlayModePreference(preference);
      return;
    }
    if (
      action === 'restore' &&
      (!backupId ||
        !history ||
        !window.confirm(
          'Restore this backup? Your current world will be saved as a rolling backup first.',
        ))
    ) {
      return;
    }
    setIsBusy(true);
    try {
      if (!(await flushPendingTavernSync())) {
        throw new Error(
          'Tavern changes are still pending. Reconnect and try again.',
        );
      }
      if (!(await flushPendingVillageLayoutSync())) {
        throw new Error(
          'Village layout changes are still pending. Reconnect and try again.',
        );
      }
      await finishWorldSession(
        serverSlug,
        backupId && history
          ? { id: backupId, version: history.version }
          : undefined,
      );
      if (preference) {
        setPocketPlayModePreference(preference);
      }
      if (action === 'handoff') {
        window.location.assign('/game-worlds');
      } else {
        window.location.reload();
      }
    } catch (error) {
      setIsBusy(false);
      toast.error('Could not finish saving', {
        description:
          error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  const refreshBackups = async () => {
    setIsBusy(true);
    try {
      setHistory(await listWorldBackups(serverSlug));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Unable to load backups.',
      );
    } finally {
      setIsBusy(false);
    }
  };

  const statusBadge = (() => {
    switch (syncState.status) {
      case 'error':
      case 'conflict':
        return {
          className: 'border-destructive/50 bg-destructive/15 text-destructive',
          icon: <LuTriangleAlert className="size-3.5 shrink-0" />,
          label: labels[syncState.status],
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
          ? `Playing locally on this device and syncing snapshots to your Pocket a few seconds after actions and every 2 minutes (last synced ${formatRelativeSyncTime(syncState.lastSyncedAt, now)}).`
          : 'Playing directly on your Pocket server.'}{' '}
        Switching devices syncs automatically; use Save &amp; switch device
        anytime to hand off manually.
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

      {syncState.lastError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs"
        >
          {syncState.lastError}{' '}
          {syncState.status === 'offline' && syncState.mode === 'local'
            ? 'Local play can continue. Sync retries automatically.'
            : 'Check the save before switching devices.'}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={isBusy || syncState.status === 'conflict'}
          onClick={() => void finish('handoff')}
        >
          <LuLaptop className="size-4" />
          Save &amp; switch device
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isBusy}
          onClick={() => void refreshBackups()}
        >
          {history ? 'Refresh backups' : 'Recover a backup'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Save &amp; switch device waits for confirmation, releases this session
        and returns to Game worlds.
      </p>
      {history && (
        <section className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Rolling server backups</h3>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setHistory(null)}
            >
              Close
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Pocket keeps up to five copies made before snapshot replacements.
            Times show when each backup was created.
          </p>
          {!history.backups.length && (
            <p className="text-sm">No backups yet.</p>
          )}
          {history.backups.map((backup) => (
            <div
              key={backup.id}
              className="flex flex-wrap items-center gap-3 border-t pt-2 text-xs"
            >
              <time className="mr-auto tabular-nums">
                {new Date(backup.createdAt).toLocaleString()}
              </time>
              <a
                className="underline"
                href={backupUrl(serverSlug, backup.id)}
                download
              >
                Download
              </a>
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => void finish('restore', undefined, backup.id)}
              >
                Restore
              </Button>
            </div>
          ))}
        </section>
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
                onClick={() => void finish('switch', id)}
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
