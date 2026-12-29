import { toast } from 'sonner';
import ApiWorker from '@pillage-first/api?worker&url';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { RequestContext } from '@pillage-first/types/api-request';
import type { Server } from '@pillage-first/types/models/server';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { env } from '@pillage-first/utils/env';
import { deserializeError } from '@pillage-first/utils/errors';
import { isFileSystemLockError } from '@pillage-first/utils/opfs-lock-retry';
import {
  isDatabaseInitializationErrorNotificationMessageEvent,
  isDatabaseInitializationSuccessNotificationMessageEvent,
  isEventResolvedSuccessfullyNotificationMessageEvent,
} from 'app/(game)/providers/guards/api-notification-event-guards';
import {
  createWorkerFetcher,
  type Fetcher,
} from 'app/(game)/providers/utils/worker-fetch';
import { setServerClockOffsetMs } from 'app/(game)/utils/timer';
import { acquireGameWorldLock } from 'app/utils/middleware';
import {
  ensureTribeBackdropsReady,
  getCachedWorldTribe,
  preloadPocketAssetsIfNeeded,
  setCachedWorldTribe,
} from 'app/utils/pocket-asset-preloader';
import {
  consumePendingSyncToast,
  consumePendingWorldOpenAction,
  type EffectivePlayMode,
  hasOpfsWorldDatabase,
  LocalDirtyConflictError,
  loadLocalWorldSyncMeta,
  loadPocketDeviceIdentity,
  POCKET_ACTION_SYNC_DEBOUNCE_MS,
  POCKET_HIDDEN_YIELD_DELAY_MS,
  POCKET_LOCAL_SYNC_INTERVAL_MS,
  POCKET_OFFLINE_RETRY_DELAYS_MS,
  resolveEffectivePlayMode,
  setLocalWorldSyncMeta,
  setPendingSyncToast,
  sha256Hex,
  stageSnapshotInOpfs,
  updatePocketSyncState,
} from 'app/utils/pocket-sync';
import { randomUuid } from 'app/utils/random-uuid';
import {
  checkinServerWorld,
  checkoutServerWorld,
  createServerWorldEventsSource,
  createServerWorldLeaseEventsSource,
  downloadServerWorldSnapshot,
  fetchServerWorld,
  type HandoffRequestEvent,
  heartbeatServerWorld,
  isPocketNetworkError,
  type LeaseStreamEvent,
  openServerWorld,
  type PublicWorldLease,
  restoreWorldBackup,
  rpcServerWorld,
  uploadServerWorldSnapshot,
  WorldCheckedOutError,
  WorldSyncConflictError,
} from 'app/utils/server-worlds-api';

type WorkerNotificationListener = (event: MessageEvent) => void;

type RestoreRequest = { id: string; version: number };

const isWrite = (method: string) => !['GET', 'HEAD', 'QUERY'].includes(method);

const failureStatus = (error: unknown) =>
  isPocketNetworkError(error) ? ('offline' as const) : ('error' as const);

/**
 * Retries with backoff while the Pocket server is unreachable. The browser's
 * `online` event only covers the device's own connection, not a restarting
 * server or a single dropped request.
 */
const createOfflineRetry = (retry: () => void) => {
  let timer: number | null = null;
  let attempt = 0;

  const cancel = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  return {
    /** Drop the pending attempt but keep the current backoff. */
    cancel,
    /** Drop the pending attempt and start the backoff over. */
    reset: () => {
      cancel();
      attempt = 0;
    },
    schedule: () => {
      if (timer !== null) {
        return;
      }
      const delay =
        POCKET_OFFLINE_RETRY_DELAYS_MS[
          Math.min(attempt, POCKET_OFFLINE_RETRY_DELAYS_MS.length - 1)
        ];
      attempt += 1;
      timer = window.setTimeout(() => {
        timer = null;
        retry();
      }, delay);
    },
  };
};

export type ApiWorkerHandle = {
  finishSession?: (restore?: RestoreRequest) => Promise<void>;
  apiWorker: Worker | null;
  closeApiWorker: (options?: { skipFinalSync?: boolean }) => Promise<void>;
  createFetcher: (context: RequestContext) => Fetcher;
  exportLocalBackup?: () => Promise<Uint8Array>;
  playMode: EffectivePlayMode;
  resumeSession?: () => Promise<boolean>;
  subscribeToApiWorkerNotifications: (
    listener: WorkerNotificationListener,
  ) => () => void;
  subscribeToResync: (listener: () => void) => () => void;
  syncNow?: (options?: {
    force?: boolean;
    timeoutMs?: number;
  }) => Promise<boolean>;
  wakeWorld: () => Promise<void>;
};

const apiWorkerHandles = new Map<Server['slug'], Promise<ApiWorkerHandle>>();

const createApiWorkerHandle = (
  serverSlug: Server['slug'],
  worker: Worker,
  notificationPort: MessagePort,
  releaseLock: () => Promise<void>,
): ApiWorkerHandle => {
  let subscriberCount = 0;
  let isClosed = false;
  // Multiple UI paths can request shutdown during navigation/unmount; only send one close request to the worker.
  let closePromise: Promise<void> | null = null;

  const subscribeToApiWorkerNotifications = (
    listener: WorkerNotificationListener,
  ) => {
    notificationPort.addEventListener('message', listener);

    if (subscriberCount === 0) {
      worker.postMessage({ type: 'WORKER_START_NOTIFICATION_POSTING' });
    }

    subscriberCount += 1;

    return () => {
      notificationPort.removeEventListener('message', listener);
      subscriberCount = Math.max(0, subscriberCount - 1);

      if (!isClosed && subscriberCount === 0) {
        worker.postMessage({ type: 'WORKER_STOP_NOTIFICATION_POSTING' });
      }
    };
  };

  const closeApiWorker = () => {
    // Reuse the in-flight close so duplicate callers wait for the same database/OPFS cleanup.
    closePromise ??= new Promise<void>((resolve) => {
      const handleClose = ({ data }: MessageEvent) => {
        if (data?.type !== 'WORKER_CLOSE_SUCCESS') {
          return;
        }

        notificationPort.removeEventListener('message', handleClose);
        isClosed = true;
        subscriberCount = 0;
        notificationPort.close();
        worker.terminate();
        resolve(
          releaseLock().then(() => {
            apiWorkerHandles.delete(serverSlug);
          }),
        );
      };

      notificationPort.addEventListener('message', handleClose);
      worker.postMessage({ type: 'WORKER_CLOSE' });
    });

    return closePromise;
  };

  return {
    apiWorker: worker,
    closeApiWorker,
    createFetcher: (context) => createWorkerFetcher(worker, context),
    playMode: 'local',
    subscribeToApiWorkerNotifications,
    subscribeToResync: () => () => {},
    wakeWorld: async () => {
      if (!isClosed) {
        worker.postMessage({ type: 'WORKER_WAKE' });
      }
    },
  };
};

const attachLeaseEventWatcher = (options: {
  getLeaseId: () => string | null;
  isStopping: () => boolean;
  onHandoffRequested?: (event: HandoffRequestEvent) => void;
  onLeaseLost: (info: {
    deviceName?: string;
    lease?: PublicWorldLease;
    message: string;
    serverVersion: number;
  }) => void;
  onReconnect: () => void;
  serverSlug: Server['slug'];
}): (() => void) => {
  if (typeof EventSource === 'undefined') {
    return () => {};
  }

  let hasConnectedOnce = false;
  let hadError = false;
  let closed = false;

  const source = createServerWorldLeaseEventsSource(options.serverSlug);

  source.addEventListener('open', () => {
    if (closed || options.isStopping()) {
      return;
    }
    if (hasConnectedOnce && hadError) {
      hadError = false;
      options.onReconnect();
    }
    hasConnectedOnce = true;
  });

  source.addEventListener('error', () => {
    if (hasConnectedOnce) {
      hadError = true;
    }
  });

  source.addEventListener('message', (event: MessageEvent) => {
    if (closed || options.isStopping()) {
      return;
    }
    try {
      const parsed = JSON.parse(
        String(event.data),
      ) as Partial<LeaseStreamEvent>;
      const activeLeaseId = options.getLeaseId();
      if (!activeLeaseId) {
        return;
      }

      if (parsed.type === 'handoff-requested') {
        if (parsed.leaseId === activeLeaseId) {
          options.onHandoffRequested?.(parsed as HandoffRequestEvent);
        }
        return;
      }

      if (parsed.type !== 'lease-changed') {
        return;
      }

      // Still actively holding the lease on the server.
      if (parsed.leaseId === activeLeaseId) {
        return;
      }

      // Our own lease simply expired while we were offline/asleep and no other
      // device took over — silently trigger a heartbeat/sync to renew instead
      // of falsely locking the user out.
      if (parsed.leaseId === null && parsed.ownerLeaseId === activeLeaseId) {
        options.onReconnect();
        return;
      }

      // No active or stored owner on the server (e.g. lease was cleared):
      // verify via heartbeat/checkout rather than assuming another device is
      // actively playing.
      if (parsed.leaseId === null && parsed.ownerLeaseId === null) {
        options.onReconnect();
        return;
      }

      // Genuine takeover: another session actively holds the lease, or took
      // over while we were offline.
      const lease = parsed.lease ?? undefined;
      const ownerDeviceName =
        lease?.deviceName ?? parsed.ownerDeviceName ?? undefined;
      const version = typeof parsed.version === 'number' ? parsed.version : 1;
      const message = lease?.deviceName
        ? `${lease.deviceName} is now playing this world.`
        : ownerDeviceName
          ? `This world was last played on ${ownerDeviceName}.`
          : 'This device no longer holds the active session for this world.';
      options.onLeaseLost({
        deviceName: ownerDeviceName,
        lease,
        message,
        serverVersion: version,
      });
    } catch {
      // Ignore malformed SSE frames.
    }
  });

  return () => {
    closed = true;
    source.close();
  };
};

const createServerApiHandle = async (
  serverSlug: Server['slug'],
  options: { force?: boolean; latencyMs: number | null },
): Promise<ApiWorkerHandle> => {
  const { deviceId, deviceName } = await loadPocketDeviceIdentity();
  const requestStartMs = Date.now();
  const opened = await openServerWorld(serverSlug, {
    deviceId,
    deviceName,
    force: options.force,
    handoff: true,
  });
  const requestEndMs = Date.now();

  if (typeof opened.serverTime === 'number') {
    const midpointMs = (requestStartMs + requestEndMs) / 2;
    setServerClockOffsetMs(opened.serverTime - midpointMs);
  } else {
    setServerClockOffsetMs(0);
  }

  const openedTribe = opened.server?.playerConfiguration?.tribe as
    | Tribe
    | undefined;
  if (openedTribe) {
    setCachedWorldTribe(serverSlug, openedTribe);
    void ensureTribeBackdropsReady(openedTribe);
  }

  let leaseId = opened.leaseId ?? null;
  let version = opened.version;
  let hasConflict = false;
  let yieldedWhileHidden = false;
  let isClosed = false;
  let isClosing = false;
  let checkedIn = false;
  let finishing = false;
  const writes = new Set<Promise<unknown>>();
  let lastHeartbeatAt = Date.now();
  let hiddenYieldTimer: number | null = null;
  let resumingPromise: Promise<boolean> | null = null;

  const clearHiddenYieldTimer = () => {
    if (hiddenYieldTimer !== null) {
      window.clearTimeout(hiddenYieldTimer);
      hiddenYieldTimer = null;
    }
  };

  const offlineRetry = createOfflineRetry(() => {
    // A hidden tab reconnects from its visibility handler instead.
    if (
      isClosed ||
      isClosing ||
      hasConflict ||
      document.visibilityState === 'hidden'
    ) {
      return;
    }
    if (finishing) {
      offlineRetry.schedule();
    } else if (yieldedWhileHidden || !leaseId) {
      void resumeSession({ notifyIfChanged: true });
    } else {
      void verifyServerLease();
    }
  });

  const reportFailure = (error: unknown, fallbackMessage: string) => {
    const status = failureStatus(error);
    updatePocketSyncState(serverSlug, {
      lastError: error instanceof Error ? error.message : fallbackMessage,
      status,
    });
    if (status === 'offline' && !isClosing) {
      offlineRetry.schedule();
    }
  };

  updatePocketSyncState(serverSlug, {
    conflictDeviceName: undefined,
    conflictLease: undefined,
    conflictServerVersion: undefined,
    hasUnsyncedLocalChanges: false,
    lastError: null,
    lastSyncedAt: opened.server.savedAt ?? null,
    latencyMs: options.latencyMs,
    mode: 'server',
    status: 'server',
    version,
  });

  const pendingToast = consumePendingSyncToast(serverSlug);
  if (opened.handedOffFrom) {
    toast.info?.(`Synced latest save from ${opened.handedOffFrom}`);
  } else if (pendingToast) {
    toast.info?.(pendingToast);
  }

  const listeners = new Set<WorkerNotificationListener>();
  const resyncListeners = new Set<() => void>();
  let eventSource: EventSource | null = null;
  let closeLeaseWatcher: (() => void) | null = null;

  const enterConflict = (info: {
    deviceName?: string;
    lease?: PublicWorldLease;
    message: string;
    serverVersion: number;
  }) => {
    if (isClosed || isClosing || hasConflict) {
      return;
    }
    clearHiddenYieldTimer();
    offlineRetry.reset();
    yieldedWhileHidden = false;
    hasConflict = true;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (closeLeaseWatcher) {
      closeLeaseWatcher();
      closeLeaseWatcher = null;
    }
    updatePocketSyncState(serverSlug, {
      conflictDeviceName: info.deviceName ?? info.lease?.deviceName,
      conflictLease: info.lease,
      conflictServerVersion: info.serverVersion,
      hasUnsyncedLocalChanges: false,
      lastError: info.message,
      mode: 'server',
      status: 'conflict',
      version,
    });
  };

  const ensureEventSource = () => {
    if (
      isClosed ||
      isClosing ||
      hasConflict ||
      yieldedWhileHidden ||
      eventSource
    ) {
      return;
    }

    let hasConnectedOnce = false;
    let needsResyncOnOpen = false;

    const source = createServerWorldEventsSource(
      serverSlug,
      leaseId ?? undefined,
    );
    source.addEventListener('open', () => {
      if (hasConnectedOnce && needsResyncOnOpen) {
        needsResyncOnOpen = false;
        for (const listener of resyncListeners) {
          listener();
        }
      }
      hasConnectedOnce = true;
    });
    source.addEventListener('error', () => {
      if (hasConnectedOnce) {
        needsResyncOnOpen = true;
      }
    });
    source.addEventListener('message', (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(String(event.data));
        const synthetic = new MessageEvent('message', { data: parsed });
        for (const listener of listeners) {
          listener(synthetic);
        }
      } catch {
        // Ignore malformed SSE frames.
      }
    });
    eventSource = source;
  };

  const startServerLeaseWatcher = () => {
    if (closeLeaseWatcher || isClosed || isClosing || hasConflict) {
      return;
    }
    closeLeaseWatcher = attachLeaseEventWatcher({
      getLeaseId: () => leaseId,
      isStopping: () => isClosed || isClosing || checkedIn,
      onLeaseLost: enterConflict,
      onReconnect: () => {
        void verifyServerLease();
      },
      serverSlug,
    });
  };

  const resumeSession = async (resumeOptions?: {
    notifyIfChanged?: boolean;
  }): Promise<boolean> => {
    if (isClosed || isClosing || finishing) {
      return false;
    }
    if (resumingPromise) {
      return resumingPromise;
    }

    const task = (async () => {
      const wasConflict = hasConflict;
      const previousVersion = version;
      clearHiddenYieldTimer();
      try {
        const started = Date.now();
        const reopened = await openServerWorld(serverSlug, {
          deviceId,
          deviceName,
          handoff: true,
        });
        if (isClosed || isClosing || finishing) {
          return false;
        }
        const ended = Date.now();
        if (typeof reopened.serverTime === 'number') {
          setServerClockOffsetMs(reopened.serverTime - (started + ended) / 2);
        }
        leaseId = reopened.leaseId ?? null;
        version = reopened.version;
        hasConflict = false;
        yieldedWhileHidden = false;
        checkedIn = false;
        lastHeartbeatAt = Date.now();
        offlineRetry.reset();

        startServerLeaseWatcher();
        if (listeners.size > 0) {
          ensureEventSource();
        }

        updatePocketSyncState(serverSlug, {
          conflictDeviceName: undefined,
          conflictLease: undefined,
          conflictServerVersion: undefined,
          hasUnsyncedLocalChanges: false,
          lastError: null,
          lastSyncedAt: reopened.server.savedAt ?? null,
          mode: 'server',
          status: 'server',
          version,
        });

        if (wasConflict || previousVersion !== version) {
          for (const listener of resyncListeners) {
            listener();
          }
          if (reopened.handedOffFrom) {
            toast.info?.(`Synced latest save from ${reopened.handedOffFrom}`);
          } else if (
            resumeOptions?.notifyIfChanged &&
            previousVersion !== version
          ) {
            toast.info?.('Synced latest save from Pocket');
          }
        }
        return true;
      } catch (error) {
        if (!hasConflict && !isClosed && !finishing) {
          reportFailure(error, 'Unable to reconnect to Pocket server.');
        }
        return false;
      }
    })();

    resumingPromise = task;
    try {
      return await task;
    } finally {
      if (resumingPromise === task) {
        resumingPromise = null;
      }
    }
  };

  const tryAutoResumeIfFree = async () => {
    if (isClosed || isClosing || finishing || !hasConflict) {
      return;
    }
    try {
      const world = await fetchServerWorld(serverSlug, { timeoutMs: 8_000 });
      if (isClosed || isClosing || finishing || !hasConflict || !world) {
        return;
      }
      const activeLease =
        world.lease && world.lease.expiresAt > Date.now() ? world.lease : null;
      if (!activeLease || activeLease.deviceId === deviceId) {
        await resumeSession({ notifyIfChanged: true });
      }
    } catch {
      // Stay paused if server is unreachable.
    }
  };

  const verifyServerLease = async (): Promise<boolean> => {
    if (
      isClosed ||
      isClosing ||
      finishing ||
      hasConflict ||
      yieldedWhileHidden ||
      !leaseId
    ) {
      return false;
    }
    lastHeartbeatAt = Date.now();
    try {
      const started = Date.now();
      const hb = await heartbeatServerWorld(serverSlug, leaseId);
      if (hasConflict || isClosed || isClosing || finishing) {
        return false;
      }
      offlineRetry.reset();
      const ended = Date.now();
      const previousVersion = version;
      version = hb.version;
      if (typeof hb.serverTime === 'number') {
        setServerClockOffsetMs(hb.serverTime - (started + ended) / 2);
      }
      updatePocketSyncState(serverSlug, {
        conflictDeviceName: undefined,
        conflictLease: undefined,
        conflictServerVersion: undefined,
        hasUnsyncedLocalChanges: false,
        lastError: null,
        lastSyncedAt: hb.savedAt ?? null,
        mode: 'server',
        status: 'server',
        version,
      });
      if (previousVersion !== version) {
        for (const listener of resyncListeners) {
          listener();
        }
      }
      return true;
    } catch (error) {
      if (error instanceof WorldSyncConflictError) {
        enterConflict({
          deviceName: error.ownerDeviceName,
          lease: error.lease,
          message: error.message,
          serverVersion: error.version,
        });
        return false;
      }
      if (!hasConflict && !isClosed && !finishing) {
        reportFailure(error, 'Lease verification failed.');
      }
      return false;
    }
  };

  startServerLeaseWatcher();

  const heartbeatTimer = window.setInterval(() => {
    if (document.visibilityState === 'hidden' || yieldedWhileHidden) {
      return;
    }
    void verifyServerLease();
  }, POCKET_LOCAL_SYNC_INTERVAL_MS);

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      if (
        !hasConflict &&
        !finishing &&
        !isClosed &&
        !isClosing &&
        leaseId &&
        hiddenYieldTimer === null
      ) {
        hiddenYieldTimer = window.setTimeout(() => {
          hiddenYieldTimer = null;
          if (
            document.visibilityState === 'hidden' &&
            !hasConflict &&
            !finishing &&
            !isClosed &&
            !isClosing &&
            writes.size === 0 &&
            leaseId
          ) {
            const releasing = leaseId;
            leaseId = null;
            yieldedWhileHidden = true;
            if (eventSource) {
              eventSource.close();
              eventSource = null;
            }
            if (closeLeaseWatcher) {
              closeLeaseWatcher();
              closeLeaseWatcher = null;
            }
            void checkinServerWorld(serverSlug, releasing).catch(() => {});
          }
        }, POCKET_HIDDEN_YIELD_DELAY_MS);
      }
      return;
    }

    if (document.visibilityState === 'visible') {
      clearHiddenYieldTimer();
      if (hasConflict) {
        void tryAutoResumeIfFree();
      } else if (yieldedWhileHidden) {
        void resumeSession({ notifyIfChanged: true });
      } else if (Date.now() - lastHeartbeatAt >= 3_000) {
        void verifyServerLease();
      }
    }
  };

  const handleFocus = () => {
    clearHiddenYieldTimer();
    if (hasConflict) {
      void tryAutoResumeIfFree();
    } else if (yieldedWhileHidden) {
      void resumeSession({ notifyIfChanged: true });
    } else if (Date.now() - lastHeartbeatAt >= 15_000) {
      void verifyServerLease();
    }
  };

  const handleOnline = () => {
    offlineRetry.reset();
    if (hasConflict) {
      void tryAutoResumeIfFree();
    } else if (yieldedWhileHidden) {
      void resumeSession({ notifyIfChanged: true });
    } else {
      void verifyServerLease();
    }
  };

  const handlePageHide = () => {
    clearHiddenYieldTimer();
    if (
      !checkedIn &&
      !hasConflict &&
      !finishing &&
      leaseId &&
      writes.size === 0
    ) {
      const releasing = leaseId;
      leaseId = null;
      yieldedWhileHidden = true;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (closeLeaseWatcher) {
        closeLeaseWatcher();
        closeLeaseWatcher = null;
      }
      void checkinServerWorld(serverSlug, releasing, { keepalive: true }).catch(
        () => {},
      );
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleFocus);
  window.addEventListener('online', handleOnline);
  window.addEventListener('pagehide', handlePageHide);

  const subscribeToApiWorkerNotifications = (
    listener: WorkerNotificationListener,
  ) => {
    listeners.add(listener);
    ensureEventSource();

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };
  };

  const subscribeToResync = (listener: () => void) => {
    resyncListeners.add(listener);

    return () => {
      resyncListeners.delete(listener);
    };
  };

  const wakeWorld = async () => {
    if (isClosed || isClosing) {
      return;
    }
    if (hasConflict) {
      await tryAutoResumeIfFree();
      return;
    }
    if (yieldedWhileHidden || !leaseId) {
      await resumeSession({ notifyIfChanged: true });
      return;
    }
    await verifyServerLease();
  };

  const closeApiWorker = async () => {
    if (isClosed) {
      return;
    }
    isClosing = true;
    isClosed = true;
    clearHiddenYieldTimer();
    offlineRetry.reset();
    window.clearInterval(heartbeatTimer);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleFocus);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('pagehide', handlePageHide);
    listeners.clear();
    resyncListeners.clear();
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (closeLeaseWatcher) {
      closeLeaseWatcher();
      closeLeaseWatcher = null;
    }
    setServerClockOffsetMs(0);
    if (!checkedIn && !hasConflict && leaseId) {
      await checkinServerWorld(serverSlug, leaseId).catch(() => {});
    }
    apiWorkerHandles.delete(serverSlug);
  };

  const createFetcher = (context: RequestContext): Fetcher => {
    return async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (isClosed || finishing) {
        throw new Error('World session is closing.');
      }
      if (yieldedWhileHidden && !hasConflict) {
        await resumeSession({ notifyIfChanged: true });
      }
      if (hasConflict && isWrite(method)) {
        throw new WorldSyncConflictError(serverSlug, 'LEASE_LOST', version);
      }
      try {
        const request = rpcServerWorld(serverSlug, {
          body: init?.body,
          context,
          leaseId: leaseId ?? undefined,
          method,
          url,
        });
        if (isWrite(method)) {
          writes.add(request);
        }
        try {
          return await request;
        } finally {
          writes.delete(request);
        }
      } catch (error) {
        if (error instanceof WorldSyncConflictError) {
          enterConflict({
            deviceName: error.ownerDeviceName,
            lease: error.lease,
            message: error.message,
            serverVersion: error.version,
          });
        }
        if (!hasConflict && !isClosed) {
          reportFailure(error, 'Server request failed.');
        }
        throw error;
      }
    };
  };

  const finishSession = async (restore?: RestoreRequest) => {
    if (finishing || isClosed || hasConflict) {
      throw new Error('Session is no longer active.');
    }
    if (yieldedWhileHidden || !leaseId) {
      const resumed = await resumeSession();
      if (!resumed || !leaseId) {
        throw new Error('Session is no longer active.');
      }
    }
    finishing = true;
    try {
      await Promise.all(writes);
      if (restore) {
        await restoreWorldBackup(
          serverSlug,
          leaseId,
          restore.id,
          restore.version,
        );
      } else {
        await checkinServerWorld(serverSlug, leaseId);
      }
      checkedIn = true;
      await closeApiWorker();
    } finally {
      finishing = false;
    }
  };

  return {
    apiWorker: null,
    finishSession,
    closeApiWorker,
    createFetcher,
    playMode: 'server',
    resumeSession: () => resumeSession({ notifyIfChanged: true }),
    subscribeToApiWorkerNotifications,
    subscribeToResync,
    wakeWorld,
  };
};

const createWorkerWithReadySignal = (
  serverSlug: Server['slug'],
  releaseLock: () => Promise<void>,
): Promise<ApiWorkerHandle> => {
  return new Promise((resolve, reject) => {
    const worker = new Worker(ApiWorker, { type: 'module' });
    const { port1, port2 } = new MessageChannel();

    port1.start();

    const failInitialization = (error: Error) => {
      worker.removeEventListener('error', handleWorkerError);
      port1.close();
      worker.terminate();
      reject(error);
    };

    const handleWorkerError = (event: ErrorEvent) => {
      failInitialization(
        new Error(event.message || 'Failed to load API worker'),
      );
    };

    const handleWorkerInitializationMessage = (event: MessageEvent) => {
      if (isDatabaseInitializationSuccessNotificationMessageEvent(event)) {
        port1.removeEventListener('message', handleWorkerInitializationMessage);
        worker.removeEventListener('error', handleWorkerError);
        resolve(createApiWorkerHandle(serverSlug, worker, port1, releaseLock));
      }

      if (isDatabaseInitializationErrorNotificationMessageEvent(event)) {
        port1.removeEventListener('message', handleWorkerInitializationMessage);

        const { error } = event.data;
        failInitialization(deserializeError(error));
      }
    };

    worker.addEventListener('error', handleWorkerError);
    port1.addEventListener('message', handleWorkerInitializationMessage);

    worker.postMessage(
      {
        type: 'WORKER_INIT',
        serverSlug,
      },
      [port2],
    );
  });
};

const createBorrowedWorldHandle = async (
  serverSlug: Server['slug'],
  options: {
    expectedVersion?: number;
    forceCheckout?: boolean;
    latencyMs: number | null;
    resolution?: 'keep-local' | 'use-server';
  },
): Promise<ApiWorkerHandle> => {
  const { deviceId, deviceName } = await loadPocketDeviceIdentity();

  updatePocketSyncState(serverSlug, {
    conflictLease: undefined,
    conflictServerVersion: undefined,
    lastError: null,
    latencyMs: options.latencyMs,
    mode: 'local',
    startupProgress: {
      label: 'Connecting to Pocket…',
      percent: null,
      stage: 'checking',
    },
    status: 'initializing',
  });

  // Download essential static game assets (including this world's tribe
  // backdrops) upfront once per build so the map renders completely on frame 1.
  const rememberedTribe = getCachedWorldTribe(serverSlug);
  await preloadPocketAssetsIfNeeded({
    onProgress: (progress) => {
      updatePocketSyncState(serverSlug, {
        startupProgress: {
          canSkip: true,
          completedBytes: progress.completedBytes,
          completedFiles: progress.completedFiles,
          detail:
            'One-time cache from your Pocket server for this version — navigating inside the game will be instant once ready.',
          label: 'Downloading assets from your Pocket server',
          percent: progress.percent,
          stage: 'downloading-assets',
          totalBytes: progress.totalBytes,
          totalFiles: progress.totalFiles,
        },
      });
    },
    tribe: rememberedTribe,
  });

  updatePocketSyncState(serverSlug, {
    startupProgress: {
      label: 'Checking out game world…',
      percent: null,
      stage: 'checking',
    },
  });

  const releaseTabLock = await acquireGameWorldLock(serverSlug);
  let initializingWorker: ApiWorkerHandle | undefined;

  setServerClockOffsetMs(0);

  let leaseId: string | null = null;
  let baseVersion = 1;
  let lastSyncedHash = '';
  let lastSyncedAt = Date.now();
  let isDirty = false;
  let hasConflict = false;
  let forceImmediateUpload = false;
  let worldId: string | undefined;
  let lastEditedAt: number | undefined;
  let pendingUploadId: string | undefined;

  const downloadAndStageServerSnapshot = async (): Promise<void> => {
    updatePocketSyncState(serverSlug, {
      startupProgress: {
        label: 'Downloading game world from your Pocket server',
        percent: 0,
        stage: 'downloading-world',
      },
    });
    const snapshot = await downloadServerWorldSnapshot(serverSlug, {
      onProgress: ({ loadedBytes, percent, totalBytes }) => {
        updatePocketSyncState(serverSlug, {
          startupProgress: {
            completedBytes: loadedBytes,
            label: 'Downloading game world from your Pocket server',
            percent,
            stage: 'downloading-world',
            totalBytes,
          },
        });
      },
    });
    if (!worldId || snapshot.version !== baseVersion) {
      throw new Error(
        'The server save changed during download. Reopen this world.',
      );
    }
    lastSyncedHash = await sha256Hex(new Uint8Array(snapshot.buffer));
    lastSyncedAt = Date.now();
    isDirty = false;
    updatePocketSyncState(serverSlug, {
      startupProgress: {
        label: 'Preparing local world database…',
        percent: null,
        stage: 'staging-world',
      },
    });
    await stageSnapshotInOpfs(serverSlug, snapshot.buffer, worldId);
    lastEditedAt = undefined;
    pendingUploadId = undefined;
    // Persist sync metadata immediately after staging OPFS so an interrupted
    // startup cannot leave an unmatched local database behind.
    setLocalWorldSyncMeta({
      worldId,
      baseVersion,
      deviceId,
      dirty: false,
      lastSyncedAt,
      lastSyncedHash,
      leaseId,
      slug: serverSlug,
      updatedAt: Date.now(),
    });
  };

  try {
    const hasLocalDb = await hasOpfsWorldDatabase(serverSlug);
    const existingMeta = await loadLocalWorldSyncMeta(serverSlug);
    if (existingMeta?.dirty && !hasLocalDb) {
      throw new Error(
        'Unsynced game data is unavailable. Check browser storage before reopening.',
      );
    }
    worldId = existingMeta?.worldId;
    lastEditedAt = existingMeta?.lastEditedAt;
    pendingUploadId = existingMeta?.pendingUploadId;
    let startedOffline = false;

    let checkout: {
      handedOffFrom?: string;
      lease: PublicWorldLease;
      leaseId: string;
      server: {
        id: string;
        lastUploadId?: string;
        playerConfiguration?: { tribe?: string };
      };
      version: number;
    } | null = null;

    const canAutoHandoff =
      !existingMeta?.dirty && options.resolution !== 'keep-local';

    try {
      checkout = await checkoutServerWorld(serverSlug, {
        deviceId,
        deviceName,
        force: options.forceCheckout === true,
        handoff: canAutoHandoff && options.forceCheckout !== true,
        ...(hasLocalDb && existingMeta && options.resolution !== 'use-server'
          ? { timeoutMs: 10_000 }
          : {}),
      });
    } catch (error) {
      if (
        error instanceof WorldCheckedOutError &&
        existingMeta?.dirty &&
        hasLocalDb
      ) {
        throw new LocalDirtyConflictError(
          serverSlug,
          existingMeta,
          error.version,
          false,
          { cause: error },
        );
      }
      if (
        isPocketNetworkError(error) &&
        hasLocalDb &&
        existingMeta &&
        options.resolution !== 'use-server'
      ) {
        // Offline / Pocket server unreachable: open the device's existing local
        // OPFS copy so the user can keep playing and sync once reconnected.
        startedOffline = true;
        leaseId = existingMeta.leaseId;
        baseVersion = existingMeta.baseVersion;
        lastSyncedHash = existingMeta.lastSyncedHash;
        lastSyncedAt = existingMeta.lastSyncedAt || Date.now();
        isDirty = existingMeta.dirty;
      } else {
        throw error;
      }
    }

    if (checkout) {
      leaseId = checkout.leaseId;
      baseVersion = checkout.version;
      worldId = checkout.server.id;
      // A server commit can outlive a disconnected phone's HTTP response.
      if (
        existingMeta &&
        existingMeta.worldId === worldId &&
        pendingUploadId &&
        checkout.server.lastUploadId === pendingUploadId
      ) {
        existingMeta.baseVersion = checkout.version;
        existingMeta.lastSyncedHash = '';
        pendingUploadId = undefined;
      }
      const unknownIdentity =
        !existingMeta ||
        Boolean(existingMeta.worldId && existingMeta.worldId !== worldId);
      const replacing = options.resolution === 'use-server';
      const confirmed = options.expectedVersion === checkout.version;
      const needsChoice = unknownIdentity || existingMeta?.dirty;
      if (
        hasLocalDb &&
        needsChoice &&
        ((unknownIdentity && !replacing) || (options.resolution && !confirmed))
      ) {
        throw new LocalDirtyConflictError(
          serverSlug,
          existingMeta ?? {
            baseVersion: 0,
            deviceId,
            dirty: true,
            lastSyncedAt: 0,
            lastSyncedHash: '',
            leaseId: null,
            slug: serverSlug,
            updatedAt: 0,
          },
          baseVersion,
          unknownIdentity,
        );
      }

      const worldTribe = checkout.server?.playerConfiguration?.tribe as
        | Tribe
        | undefined;
      if (worldTribe) {
        setCachedWorldTribe(serverSlug, worldTribe);
        if (worldTribe !== rememberedTribe) {
          await ensureTribeBackdropsReady(worldTribe);
        }
      }

      if (options.resolution === 'use-server') {
        // Explicit request to pull latest from server — always download fresh
        // even if version numbers happen to match.
        await downloadAndStageServerSnapshot();
      } else if (
        existingMeta?.dirty &&
        hasLocalDb &&
        existingMeta.baseVersion !== checkout.version
      ) {
        if (options.resolution === 'keep-local') {
          // Keep local OPFS database and force-upload it immediately after opening.
          lastSyncedHash = '';
          lastSyncedAt = existingMeta.lastSyncedAt || Date.now();
          isDirty = true;
          forceImmediateUpload = true;
        } else {
          // Release lease & lock cleanly so user can export local backup or choose.
          await checkinServerWorld(serverSlug, leaseId).catch(() => {});
          leaseId = null;
          throw new LocalDirtyConflictError(
            serverSlug,
            existingMeta,
            checkout.version,
          );
        }
      } else if (
        hasLocalDb &&
        existingMeta &&
        existingMeta.baseVersion === checkout.version
      ) {
        // Local OPFS copy already matches server version — skip downloading!
        lastSyncedHash = existingMeta.lastSyncedHash;
        lastSyncedAt = existingMeta.lastSyncedAt || Date.now();
        isDirty = existingMeta.dirty;
        if (isDirty) {
          forceImmediateUpload = true;
        }
      } else {
        // Fresh download (Brotli/gzip compressed from Pocket server).
        await downloadAndStageServerSnapshot();
      }
    }

    updatePocketSyncState(serverSlug, {
      startupProgress: {
        label: 'Opening local game engine…',
        percent: null,
        stage: 'opening-world',
      },
    });

    const localHandle = await createWorkerWithReadySignal(
      serverSlug,
      async () => {},
    );
    initializingWorker = localHandle;
    const systemFetcher = localHandle.createFetcher({ playerId: PLAYER_ID });

    let isClosed = false;
    let isClosing = false;
    const identity = (await systemFetcher('/server', { method: 'GET' }))
      .data as Server;
    if (identity.slug !== serverSlug || (worldId && identity.id !== worldId)) {
      if (!existingMeta) {
        throw new Error('The downloaded world identity is invalid.');
      }
      throw new LocalDirtyConflictError(
        serverSlug,
        existingMeta,
        baseVersion,
        true,
      );
    }
    worldId = identity.id;

    let finishing = false;
    let yielding = false;
    let yieldedWhileHidden = false;
    let autoReloading = false;
    let checkedIn = false;
    const writes = new Set<Promise<unknown>>();
    let manualRevision = 0;
    let passiveRevision = 0;
    let hasPassiveChanges = false;
    let closePromise: Promise<void> | null = null;
    let inFlightSync: Promise<boolean> | null = null;
    let quickSyncTimer: number | null = null;
    let hiddenYieldTimer: number | null = null;
    let lastSyncAttemptAt = 0;
    let closeLeaseWatcher: (() => void) | null = null;

    const clearQuickSyncTimer = () => {
      if (quickSyncTimer !== null) {
        window.clearTimeout(quickSyncTimer);
        quickSyncTimer = null;
      }
    };

    const clearHiddenYieldTimer = () => {
      if (hiddenYieldTimer !== null) {
        window.clearTimeout(hiddenYieldTimer);
        hiddenYieldTimer = null;
      }
    };

    const offlineRetry = createOfflineRetry(() => {
      if (isClosed || isClosing || hasConflict) {
        return;
      }
      // A hidden tab with nothing to save reconnects when it is shown again.
      if (
        document.visibilityState === 'hidden' &&
        !isDirty &&
        !hasPassiveChanges
      ) {
        return;
      }
      if (finishing || yielding || inFlightSync) {
        offlineRetry.schedule();
        return;
      }
      void runSync();
    });

    const persistMeta = () => {
      return setLocalWorldSyncMeta({
        worldId,
        pendingUploadId,
        lastEditedAt,
        baseVersion,
        deviceId,
        dirty: isDirty || writes.size > 0,
        lastSyncedAt,
        lastSyncedHash,
        leaseId,
        slug: serverSlug,
        updatedAt: Date.now(),
      });
    };

    if (!persistMeta()) {
      throw new Error('Cannot save sync details. Check browser storage space.');
    }

    let leaseGeneration = 0;
    let conflictVersion: number | undefined;
    const enterConflict = (info: {
      deviceName?: string;
      lease?: PublicWorldLease;
      message: string;
      serverVersion: number;
    }) => {
      if (isClosed || hasConflict) {
        return;
      }
      conflictVersion = info.serverVersion;
      leaseGeneration += 1;
      hasConflict = true;
      yieldedWhileHidden = false;
      clearQuickSyncTimer();
      clearHiddenYieldTimer();
      offlineRetry.reset();
      if (closeLeaseWatcher) {
        closeLeaseWatcher();
        closeLeaseWatcher = null;
      }
      updatePocketSyncState(serverSlug, {
        conflictDeviceName: info.deviceName ?? info.lease?.deviceName,
        conflictLease: info.lease,
        conflictServerVersion: info.serverVersion,
        hasUnsyncedLocalChanges: isDirty,
        lastError: info.message,
        mode: 'local',
        status: 'conflict',
        version: baseVersion,
      });
    };

    const scheduleQuickActionSync = () => {
      if (isClosed || isClosing || finishing || hasConflict) {
        return;
      }
      clearQuickSyncTimer();
      quickSyncTimer = window.setTimeout(() => {
        quickSyncTimer = null;
        if (!isClosed && !isClosing && !hasConflict && isDirty) {
          void runSync({ timeoutMs: 30_000 });
        }
      }, POCKET_ACTION_SYNC_DEBOUNCE_MS);
    };

    const markDirty = (source: 'manual' | 'passive' = 'manual') => {
      if (isClosed) {
        return;
      }
      if (source === 'passive') {
        // Passive background timer completions (buildings/troops finishing)
        // still upload on the regular sync cycle, but do NOT flag unsynced
        // manual progress that would warn on another device taking over.
        passiveRevision += 1;
        hasPassiveChanges = true;
        return;
      }

      manualRevision += 1;
      lastEditedAt = Date.now();
      isDirty = true;
      const persisted = persistMeta();
      scheduleQuickActionSync();
      updatePocketSyncState(serverSlug, {
        hasUnsyncedLocalChanges: true,
        ...(!hasConflict && !inFlightSync ? { status: 'dirty' as const } : {}),
        ...(!hasConflict && !persisted
          ? {
              status: 'error' as const,
              lastError:
                'Cannot save sync details. Download a backup before leaving.',
            }
          : {}),
      });
    };

    const serializeLocalDatabase = async (): Promise<Uint8Array> => {
      const { data } = await systemFetcher('/server/database', {
        method: 'GET',
      });
      if (data instanceof Uint8Array) {
        return data;
      }
      if (data instanceof ArrayBuffer) {
        return new Uint8Array(data);
      }
      throw new Error('Failed to serialize local game world database.');
    };

    const startLeaseWatcher = () => {
      if (closeLeaseWatcher || isClosed || isClosing) {
        return;
      }
      closeLeaseWatcher = attachLeaseEventWatcher({
        getLeaseId: () => leaseId,
        isStopping: () => isClosed || isClosing || checkedIn,
        onHandoffRequested: (event) => {
          if (isClosed || isClosing || finishing || hasConflict || yielding) {
            return;
          }
          yielding = true;
          clearQuickSyncTimer();
          clearHiddenYieldTimer();
          void (async () => {
            try {
              if (writes.size > 0) {
                await Promise.allSettled(writes);
              }
              if (isDirty || hasPassiveChanges) {
                await runSync({
                  checkHash: true,
                  final: true,
                  timeoutMs: 2_000,
                });
              }
              if (!isDirty && leaseId && !hasConflict && !isClosed) {
                const releasing = leaseId;
                await checkinServerWorld(serverSlug, releasing).catch(() => {});
                leaseId = null;
                checkedIn = true;
                persistMeta();
              }
            } finally {
              yielding = false;
              if (!isClosed && !hasConflict) {
                enterConflict({
                  deviceName: event.requestedByDeviceName,
                  lease: {
                    acquiredAt: event.serverTime,
                    deviceId: event.requestedByDeviceId,
                    deviceName: event.requestedByDeviceName,
                    expiresAt: event.serverTime + 10 * 60 * 1000,
                  },
                  message: `${event.requestedByDeviceName} is now playing this world.`,
                  serverVersion: baseVersion,
                });
              }
            }
          })();
        },
        onLeaseLost: enterConflict,
        onReconnect: () => {
          if (!hasConflict && !yielding) {
            void runSync();
          }
        },
        serverSlug,
      });
    };

    const reloadWithLatestFromServer = (message: string) => {
      if (
        autoReloading ||
        isClosed ||
        isClosing ||
        typeof window.location?.reload !== 'function'
      ) {
        return false;
      }
      autoReloading = true;
      setPendingSyncToast(serverSlug, message);
      void closeApiWorker({ skipFinalSync: true }).finally(() => {
        window.location.reload();
      });
      return true;
    };

    const tryAutoResumeLocalIfFree = async () => {
      if (
        isClosed ||
        isClosing ||
        finishing ||
        yielding ||
        autoReloading ||
        !hasConflict ||
        isDirty
      ) {
        return;
      }
      try {
        const world = await fetchServerWorld(serverSlug, { timeoutMs: 8_000 });
        if (
          isClosed ||
          isClosing ||
          finishing ||
          autoReloading ||
          !hasConflict ||
          isDirty ||
          !world
        ) {
          return;
        }
        const activeLease =
          world.lease && world.lease.expiresAt > Date.now()
            ? world.lease
            : null;
        if (!activeLease || activeLease.deviceId === deviceId) {
          reloadWithLatestFromServer('Synced latest save from Pocket');
        }
      } catch {
        // Stay paused if server is unreachable.
      }
    };

    type SyncOptions = {
      checkHash?: boolean;
      force?: boolean;
      timeoutMs?: number;
      final?: boolean;
    };

    const syncOnce = async (options: SyncOptions): Promise<boolean> => {
      const generation = leaseGeneration;
      const stale = () => isClosed || generation !== leaseGeneration;
      lastSyncAttemptAt = Date.now();
      clearQuickSyncTimer();
      offlineRetry.cancel();
      let recovered = false;

      // A force action takes a fresh lease, then uses a normal versioned PUT.
      // Keep the conflict visible until that PUT has been acknowledged.
      for (;;) {
        try {
          if (!leaseId || options.force) {
            const checkout = await checkoutServerWorld(serverSlug, {
              deviceId,
              deviceName,
              force: options.force,
              timeoutMs: 12_000,
            });
            const expected = options.force ? conflictVersion : baseVersion;
            if (
              stale() ||
              checkout.server.id !== worldId ||
              checkout.version !== expected
            ) {
              await checkinServerWorld(serverSlug, checkout.leaseId).catch(
                () => {},
              );
              if (
                !stale() &&
                !options.force &&
                !isDirty &&
                writes.size === 0 &&
                checkout.server.id === worldId &&
                reloadWithLatestFromServer('Synced latest save from Pocket')
              ) {
                return false;
              }
              if (!stale()) {
                conflictVersion = checkout.version;
                hasConflict = false;
                enterConflict({
                  serverVersion: checkout.version,
                  message:
                    'The server save changed. Review it before continuing.',
                });
              }
              return false;
            }
            leaseId = checkout.leaseId;
            checkedIn = false;
            yieldedWhileHidden = false;
          }

          if (stale()) {
            return false;
          }
          const session = leaseId;
          if (pendingUploadId && !options.force) {
            const server = await fetchServerWorld(serverSlug, {
              timeoutMs: 12_000,
            });
            if (stale()) {
              return false;
            }
            if (
              server?.id === worldId &&
              server?.lastUploadId === pendingUploadId &&
              server.syncVersion === baseVersion + 1
            ) {
              baseVersion = server.syncVersion;
              // Re-serialize even if the player has reverted an action since the lost reply.
              lastSyncedHash = '';
            }
            pendingUploadId = undefined;
          }
          const manual = manualRevision;
          const passive = passiveRevision;
          const serialize =
            isDirty || hasPassiveChanges || options.checkHash || options.force;
          if (serialize && !hasConflict) {
            updatePocketSyncState(serverSlug, {
              status: 'syncing',
              lastError: null,
            });
          }

          const bytes = serialize ? await serializeLocalDatabase() : null;
          const hash = bytes ? await sha256Hex(bytes) : lastSyncedHash;
          if (stale()) {
            return false;
          }
          if (bytes && (options.force || hash !== lastSyncedHash)) {
            pendingUploadId = randomUuid();
            if (!persistMeta()) {
              throw new Error(
                'Cannot save upload details. Download a local backup and check browser storage.',
              );
            }
            const uploaded = await uploadServerWorldSnapshot(
              serverSlug,
              bytes,
              {
                uploadId: pendingUploadId,
                baseVersion: options.force ? conflictVersion! : baseVersion,
                leaseId: session,
                timeoutMs: options.timeoutMs ?? 45_000,
              },
            );
            if (stale()) {
              return false;
            }
            pendingUploadId = undefined;
            baseVersion = uploaded.version;
            lastSyncedHash = hash;
            lastSyncedAt = uploaded.syncedAt;
          } else {
            await heartbeatServerWorld(serverSlug, session, { baseVersion });
            if (stale()) {
              return false;
            }
            if (bytes) {
              lastSyncedAt = Date.now();
            }
          }

          // Acknowledge only actions included in this particular snapshot.
          if (manual === manualRevision && writes.size === 0) {
            isDirty = false;
          }
          if (passive === passiveRevision) {
            hasPassiveChanges = false;
          }
          hasConflict = false;
          offlineRetry.reset();
          startLeaseWatcher();
          if (!persistMeta()) {
            throw new Error(
              'Cannot store sync details. Check browser storage.',
            );
          }
          updatePocketSyncState(serverSlug, {
            conflictDeviceName: undefined,
            conflictLease: undefined,
            conflictServerVersion: undefined,
            hasUnsyncedLocalChanges: isDirty,
            lastError: null,
            lastSyncedAt,
            mode: 'local',
            status: isDirty ? 'dirty' : 'synced',
            version: baseVersion,
          });
          return true;
        } catch (error) {
          if (stale()) {
            return false;
          }
          if (
            error instanceof WorldSyncConflictError &&
            !options.force &&
            !recovered &&
            error.code === 'LEASE_LOST' &&
            !error.lease &&
            !error.ownerDeviceName &&
            error.version === baseVersion
          ) {
            leaseId = null;
            recovered = true;
            continue;
          }
          if (
            error instanceof WorldSyncConflictError ||
            error instanceof WorldCheckedOutError
          ) {
            hasConflict = false;
            enterConflict({
              deviceName:
                error instanceof WorldSyncConflictError
                  ? error.ownerDeviceName
                  : error.lease.deviceName,
              lease: error.lease,
              message: error.message,
              serverVersion: error.version,
            });
          } else {
            const status = hasConflict ? 'conflict' : failureStatus(error);
            updatePocketSyncState(serverSlug, {
              hasUnsyncedLocalChanges: isDirty,
              lastError:
                error instanceof Error
                  ? error.message
                  : 'Unable to save the world.',
              status,
            });
            if (status === 'offline' && !isClosing) {
              offlineRetry.schedule();
            }
          }
          return false;
        }
      }
    };

    const runSync = async (options: SyncOptions = {}): Promise<boolean> => {
      // A final/manual request must still examine the current database after
      // any earlier heartbeat or upload finishes.
      if (options.checkHash && writes.size) {
        await Promise.allSettled(writes);
      }
      while (inFlightSync) {
        const ok = await inFlightSync;
        if (
          !options.checkHash &&
          !options.force &&
          !isDirty &&
          !hasPassiveChanges
        ) {
          return ok;
        }
      }
      if (options.force && !hasConflict) {
        return false;
      }
      if (
        isClosed ||
        ((finishing || isClosing) && !options.final) ||
        (hasConflict && !options.force)
      ) {
        return false;
      }
      const task = syncOnce(options);
      inFlightSync = task;
      try {
        const ok = await task;
        return ok && !isDirty && !hasConflict;
      } finally {
        if (inFlightSync === task) {
          inFlightSync = null;
        }
      }
    };

    if (!startedOffline) {
      startLeaseWatcher();
    }

    const syncTimer = window.setInterval(() => {
      if (
        document.visibilityState === 'hidden' &&
        !isDirty &&
        !hasPassiveChanges
      ) {
        return;
      }
      void runSync();
    }, POCKET_LOCAL_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (isDirty && !hasConflict && !yielding) {
          void runSync({ timeoutMs: 30_000 });
        }
        if (
          !hasConflict &&
          !finishing &&
          !yielding &&
          !isClosed &&
          !isClosing &&
          leaseId &&
          hiddenYieldTimer === null
        ) {
          hiddenYieldTimer = window.setTimeout(() => {
            hiddenYieldTimer = null;
            if (
              document.visibilityState === 'hidden' &&
              !isClosed &&
              !isClosing &&
              !finishing &&
              !hasConflict &&
              !yielding &&
              !isDirty &&
              !hasPassiveChanges &&
              writes.size === 0 &&
              !inFlightSync &&
              leaseId
            ) {
              const releasing = leaseId;
              leaseId = null;
              yieldedWhileHidden = true;
              persistMeta();
              void checkinServerWorld(serverSlug, releasing).catch(() => {});
            }
          }, POCKET_HIDDEN_YIELD_DELAY_MS);
        }
        return;
      }

      if (document.visibilityState === 'visible') {
        clearHiddenYieldTimer();
        if (hasConflict && !isDirty) {
          void tryAutoResumeLocalIfFree();
        } else if (
          !hasConflict &&
          !yielding &&
          (yieldedWhileHidden || Date.now() - lastSyncAttemptAt >= 3_000)
        ) {
          yieldedWhileHidden = false;
          void runSync();
        }
      }
    };

    const handleFocus = () => {
      clearHiddenYieldTimer();
      if (hasConflict && !isDirty) {
        void tryAutoResumeLocalIfFree();
      } else if (
        !hasConflict &&
        !yielding &&
        (yieldedWhileHidden || Date.now() - lastSyncAttemptAt >= 15_000)
      ) {
        yieldedWhileHidden = false;
        void runSync();
      }
    };

    const handleOnline = () => {
      offlineRetry.reset();
      if (hasConflict && !isDirty) {
        void tryAutoResumeLocalIfFree();
      } else if (!hasConflict && !yielding) {
        void runSync();
      }
    };

    const handlePageHide = () => {
      clearHiddenYieldTimer();
      if (
        !checkedIn &&
        !hasConflict &&
        !finishing &&
        !yielding &&
        !isDirty &&
        writes.size === 0 &&
        leaseId
      ) {
        const releasing = leaseId;
        leaseId = null;
        yieldedWhileHidden = true;
        persistMeta();
        void checkinServerWorld(serverSlug, releasing, {
          keepalive: true,
        }).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);

    // Track resolved background events (buildings finishing, troops arriving)
    // as passive progress so they upload on the 2-minute cycle without
    // falsely flagging unsynced manual changes on device handoff.
    const unsubscribeDirtyWatcher =
      localHandle.subscribeToApiWorkerNotifications((event) => {
        if (isEventResolvedSuccessfullyNotificationMessageEvent(event)) {
          markDirty('passive');
        }
      });

    updatePocketSyncState(serverSlug, {
      conflictDeviceName: undefined,
      conflictLease: undefined,
      conflictServerVersion: undefined,
      hasUnsyncedLocalChanges: isDirty,
      lastError: startedOffline
        ? 'Offline — playing locally and will sync once reconnected.'
        : null,
      lastSyncedAt,
      latencyMs: options.latencyMs,
      mode: 'local',
      startupProgress: undefined,
      status: startedOffline ? 'offline' : isDirty ? 'dirty' : 'synced',
      version: baseVersion,
    });

    const pendingToast = consumePendingSyncToast(serverSlug);
    if (checkout?.handedOffFrom) {
      toast.info?.(`Synced latest save from ${checkout.handedOffFrom}`);
    } else if (pendingToast) {
      toast.info?.(pendingToast);
    }

    if (startedOffline) {
      offlineRetry.schedule();
    } else if (forceImmediateUpload) {
      void runSync({ checkHash: true });
    }

    const closeApiWorker = (closeOptions?: { skipFinalSync?: boolean }) => {
      if (isClosed) {
        return closePromise ?? Promise.resolve();
      }

      closePromise ??= (async () => {
        isClosing = true;
        clearQuickSyncTimer();
        clearHiddenYieldTimer();
        offlineRetry.reset();
        window.clearInterval(syncTimer);
        document.removeEventListener(
          'visibilitychange',
          handleVisibilityChange,
        );
        window.removeEventListener('focus', handleFocus);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('pagehide', handlePageHide);
        unsubscribeDirtyWatcher();
        if (closeLeaseWatcher) {
          closeLeaseWatcher();
          closeLeaseWatcher = null;
        }

        if (!closeOptions?.skipFinalSync && !hasConflict) {
          await Promise.allSettled(writes);
          const synced = await runSync({
            checkHash: true,
            final: true,
            timeoutMs: 45_000,
          });
          if (!synced && isDirty) {
            toast.warning('Could not finish syncing before leaving', {
              description:
                'Your local progress is still saved on this device. Re-open the world when online to finish uploading.',
            });
          }
        }

        isClosed = true;
        await localHandle.closeApiWorker();
        if (!checkedIn && !isDirty && !hasConflict && leaseId) {
          await checkinServerWorld(serverSlug, leaseId).catch(() => {});
          leaseId = null;
          persistMeta();
        }
        await releaseTabLock();
        apiWorkerHandles.delete(serverSlug);
      })();

      return closePromise;
    };

    const createFetcher = (context: RequestContext): Fetcher => {
      const inner = localHandle.createFetcher(context);
      return async (url, init) => {
        const method = (init?.method ?? 'GET').toUpperCase();
        if (isClosed || isClosing || finishing) {
          throw new Error('World session is closing.');
        }
        if (!isWrite(method)) {
          return inner(url, init);
        }
        if (hasConflict || yielding) {
          throw new WorldSyncConflictError(
            serverSlug,
            'LEASE_LOST',
            baseVersion,
          );
        }
        // Persist intent before handing a mutation to the worker. If the tab
        // is killed before its reply, reopening must still protect this copy.
        if (!isDirty) {
          isDirty = true;
          if (!persistMeta()) {
            isDirty = false;
            const message =
              'Cannot record changes. Check browser storage and try again.';
            updatePocketSyncState(serverSlug, {
              status: 'error',
              lastError: message,
            });
            throw new Error(message);
          }
        }
        const write = inner(url, init).then(
          (result) => {
            markDirty('manual');
            return result;
          },
          (error) => {
            // A timeout may arrive after SQLite committed. Recheck the hash.
            scheduleQuickActionSync();
            throw error;
          },
        );
        writes.add(write);
        try {
          return await write;
        } finally {
          writes.delete(write);
        }
      };
    };

    const finishSession = async (restore?: RestoreRequest) => {
      if (finishing || isClosed || isClosing || hasConflict) {
        throw new Error('Session is no longer active.');
      }
      finishing = true;
      try {
        await Promise.all(writes);
        if (!(await runSync({ final: true, checkHash: true })) || !leaseId) {
          throw new Error(
            'Save not confirmed. This device still holds your local progress.',
          );
        }
        if (restore) {
          await restoreWorldBackup(
            serverSlug,
            leaseId,
            restore.id,
            baseVersion,
          );
        } else {
          await checkinServerWorld(serverSlug, leaseId);
        }
        checkedIn = true;
        leaseId = null;
        persistMeta();
        await closeApiWorker({ skipFinalSync: true });
      } finally {
        finishing = false;
      }
    };

    return {
      apiWorker: localHandle.apiWorker,
      finishSession,
      closeApiWorker,
      createFetcher,
      exportLocalBackup: serializeLocalDatabase,
      playMode: 'local',
      subscribeToApiWorkerNotifications:
        localHandle.subscribeToApiWorkerNotifications,
      subscribeToResync: () => () => {},
      syncNow: (syncOptions) =>
        runSync({
          checkHash: true,
          force: syncOptions?.force,
          timeoutMs: syncOptions?.timeoutMs,
        }),
      wakeWorld: async () => {
        await localHandle.wakeWorld();
        if (hasConflict && !isDirty) {
          await tryAutoResumeLocalIfFree();
          return;
        }
        if (!hasConflict && !yielding) {
          void runSync();
        }
      },
    };
  } catch (error) {
    await initializingWorker?.closeApiWorker().catch(() => {});
    if (leaseId) {
      await checkinServerWorld(serverSlug, leaseId).catch(() => {});
    }
    await releaseTabLock();
    throw error;
  }
};

export const hasActiveApiWorkerHandle = (
  serverSlug: Server['slug'],
): boolean => {
  return apiWorkerHandles.has(serverSlug);
};

const openLockedWorker = async (
  serverSlug: string,
): Promise<ApiWorkerHandle> => {
  const releaseLock = await acquireGameWorldLock(serverSlug);

  // OPFS may still be releasing a previous document's handles after reload.
  const retryDelays = [100, 300];

  for (let attempt = 0; ; attempt++) {
    try {
      return await createWorkerWithReadySignal(serverSlug, releaseLock);
    } catch (error) {
      const delay = retryDelays[attempt];

      if (!isFileSystemLockError(error) || delay === undefined) {
        await releaseLock();
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
};

export const getApiWorkerHandle = async (
  serverSlug: Server['slug'],
): Promise<ApiWorkerHandle> => {
  const existingHandle = apiWorkerHandles.get(serverSlug);

  // Just check whether the handle exists, parent will await it
  if (existingHandle !== undefined) {
    return existingHandle;
  }

  const createHandle = async (): Promise<ApiWorkerHandle> => {
    if (!env.SERVER_WORLD_STORAGE) {
      return openLockedWorker(serverSlug);
    }

    const pendingAction = consumePendingWorldOpenAction(serverSlug);
    const { latencyMs, mode } = await resolveEffectivePlayMode(
      serverSlug,
      pendingAction,
    );

    if (mode === 'local') {
      return createBorrowedWorldHandle(serverSlug, {
        expectedVersion: pendingAction?.expectedVersion,
        forceCheckout: pendingAction?.forceCheckout,
        latencyMs,
        resolution: pendingAction?.resolution,
      });
    }

    return createServerApiHandle(serverSlug, {
      force: pendingAction?.forceCheckout,
      latencyMs,
    });
  };

  const handle = createHandle().catch((error) => {
    apiWorkerHandles.delete(serverSlug);
    throw error;
  });

  apiWorkerHandles.set(serverSlug, handle);

  return handle;
};

export const finishWorldSession = async (
  slug: string,
  restore?: RestoreRequest,
) => {
  const handle = await apiWorkerHandles.get(slug);
  if (!handle?.finishSession) {
    throw new Error('World session unavailable.');
  }
  await handle.finishSession(restore);
};

export const closeApiWorker = async (
  serverSlug: Server['slug'],
  options?: { skipFinalSync?: boolean },
): Promise<void> => {
  const existing = apiWorkerHandles.get(serverSlug);
  if (!existing) {
    return;
  }

  try {
    const handle = await existing;
    await handle.closeApiWorker(options);
  } catch {
    apiWorkerHandles.delete(serverSlug);
  }
};

export const closeAllApiWorkers = async (): Promise<void> => {
  const handles = [...apiWorkerHandles.values()];

  await Promise.allSettled(
    handles.map(async (handle) => {
      const { closeApiWorker: close } = await handle;
      await close();
    }),
  );
};
