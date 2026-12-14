import { toast } from 'sonner';
import ApiWorker from '@pillage-first/api?worker&url';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { RequestContext } from '@pillage-first/types/api-request';
import type { Server } from '@pillage-first/types/models/server';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { env } from '@pillage-first/utils/env';
import { deserializeError } from '@pillage-first/utils/errors';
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
import {
  ensureTribeBackdropsReady,
  getCachedWorldTribe,
  preloadPocketAssetsIfNeeded,
  setCachedWorldTribe,
} from 'app/utils/pocket-asset-preloader';
import {
  consumePendingWorldOpenAction,
  type EffectivePlayMode,
  getLocalWorldSyncMeta,
  getPocketDeviceIdentity,
  hasOpfsWorldDatabase,
  LocalDirtyConflictError,
  POCKET_ACTION_SYNC_DEBOUNCE_MS,
  POCKET_LOCAL_SYNC_INTERVAL_MS,
  resolveEffectivePlayMode,
  setLocalWorldSyncMeta,
  sha256Hex,
  stageSnapshotInOpfs,
  updatePocketSyncState,
} from 'app/utils/pocket-sync';
import {
  checkinServerWorld,
  checkoutServerWorld,
  createServerWorldEventsSource,
  createServerWorldLeaseEventsSource,
  downloadServerWorldSnapshot,
  heartbeatServerWorld,
  isPocketNetworkError,
  type LeaseChangeEvent,
  openServerWorld,
  type PublicWorldLease,
  rpcServerWorld,
  uploadServerWorldSnapshot,
  WorldCheckedOutError,
  WorldSyncConflictError,
} from 'app/utils/server-worlds-api';

type WorkerNotificationListener = (event: MessageEvent) => void;

export type ApiWorkerHandle = {
  apiWorker: Worker | null;
  closeApiWorker: (options?: { skipFinalSync?: boolean }) => Promise<void>;
  createFetcher: (context: RequestContext) => Fetcher;
  exportLocalBackup?: () => Promise<Uint8Array>;
  playMode: EffectivePlayMode;
  subscribeToApiWorkerNotifications: (
    listener: WorkerNotificationListener,
  ) => () => void;
  subscribeToResync: (listener: () => void) => () => void;
  syncNow?: (options?: { force?: boolean; timeoutMs?: number }) => Promise<boolean>;
  wakeWorld: () => Promise<void>;
};

const apiWorkerHandles = new Map<Server['slug'], Promise<ApiWorkerHandle>>();

const acquireTabWorldLock = (
  serverSlug: string,
  sessionId: string | null,
): Promise<() => void> => {
  if (
    typeof window === 'undefined' ||
    !window.navigator.locks?.request ||
    !sessionId
  ) {
    return Promise.resolve(() => {});
  }

  return new Promise<() => void>((resolveAcquired) => {
    void window.navigator.locks.request(`${serverSlug}:${sessionId}`, () => {
      return new Promise<void>((releaseLock) => {
        resolveAcquired(releaseLock);
      });
    });
  });
};

const createApiWorkerHandle = (
  serverSlug: Server['slug'],
  worker: Worker,
  notificationPort: MessagePort,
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
    if (isClosed) {
      return Promise.resolve();
    }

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
        apiWorkerHandles.delete(serverSlug);
        resolve();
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
      const parsed = JSON.parse(String(event.data)) as Partial<LeaseChangeEvent>;
      if (parsed.type !== 'lease-changed') {
        return;
      }

      const activeLeaseId = options.getLeaseId();
      if (!activeLeaseId) {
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
      const version =
        typeof parsed.version === 'number' ? parsed.version : 1;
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
  const { deviceId, deviceName } = getPocketDeviceIdentity();
  const requestStartMs = Date.now();
  const opened = await openServerWorld(serverSlug, {
    deviceId,
    deviceName,
    force: options.force,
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

  const leaseId = opened.leaseId ?? null;
  let version = opened.version;
  let hasConflict = false;
  let isClosed = false;
  let isClosing = false;
  let lastHeartbeatAt = Date.now();

  updatePocketSyncState(serverSlug, {
    conflictLease: undefined,
    conflictServerVersion: undefined,
    hasUnsyncedLocalChanges: false,
    lastError: null,
    lastSyncedAt: Date.now(),
    latencyMs: options.latencyMs,
    mode: 'server',
    status: 'server',
    version,
  });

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

  const verifyServerLease = async (): Promise<boolean> => {
    if (isClosed || isClosing || hasConflict || !leaseId) {
      return false;
    }
    lastHeartbeatAt = Date.now();
    try {
      const started = Date.now();
      const hb = await heartbeatServerWorld(serverSlug, leaseId);
      const ended = Date.now();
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
        lastSyncedAt: Date.now(),
        mode: 'server',
        status: 'server',
        version,
      });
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
      return false;
    }
  };

  closeLeaseWatcher = attachLeaseEventWatcher({
    getLeaseId: () => leaseId,
    isStopping: () => isClosed || isClosing,
    onLeaseLost: enterConflict,
    onReconnect: () => {
      void verifyServerLease();
    },
    serverSlug,
  });

  const heartbeatTimer = window.setInterval(() => {
    void verifyServerLease();
  }, POCKET_LOCAL_SYNC_INTERVAL_MS);

  const handleVisibilityChange = () => {
    if (
      document.visibilityState === 'visible' &&
      !hasConflict &&
      Date.now() - lastHeartbeatAt >= 3_000
    ) {
      void verifyServerLease();
    }
  };

  const handleFocus = () => {
    if (!hasConflict && Date.now() - lastHeartbeatAt >= 15_000) {
      void verifyServerLease();
    }
  };

  const handleOnline = () => {
    if (!hasConflict) {
      void verifyServerLease();
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleFocus);
  window.addEventListener('online', handleOnline);

  const ensureEventSource = () => {
    if (isClosed || isClosing || hasConflict || eventSource) {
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
    if (isClosed || isClosing || hasConflict) {
      return;
    }
    if (leaseId) {
      await verifyServerLease();
    } else {
      await openServerWorld(serverSlug);
    }
  };

  const closeApiWorker = async () => {
    if (isClosed) {
      return;
    }
    isClosing = true;
    isClosed = true;
    window.clearInterval(heartbeatTimer);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleFocus);
    window.removeEventListener('online', handleOnline);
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
    if (!hasConflict && leaseId) {
      await checkinServerWorld(serverSlug, leaseId).catch(() => {});
    }
    apiWorkerHandles.delete(serverSlug);
  };

  const createFetcher = (context: RequestContext): Fetcher => {
    return async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (hasConflict && method !== 'GET' && method !== 'HEAD') {
        throw new WorldSyncConflictError(serverSlug, 'LEASE_LOST', version);
      }
      try {
        return await rpcServerWorld(serverSlug, {
          body: init?.body,
          context,
          leaseId: leaseId ?? undefined,
          method,
          url,
        });
      } catch (error) {
        if (error instanceof WorldSyncConflictError) {
          enterConflict({
            deviceName: error.ownerDeviceName,
            lease: error.lease,
            message: error.message,
            serverVersion: error.version,
          });
        }
        throw error;
      }
    };
  };

  return {
    apiWorker: null,
    closeApiWorker,
    createFetcher,
    playMode: 'server',
    subscribeToApiWorkerNotifications,
    subscribeToResync,
    wakeWorld,
  };
};

const createWorkerWithReadySignal = (
  serverSlug: Server['slug'],
): Promise<ApiWorkerHandle> => {
  return new Promise((resolve, reject) => {
    const worker = new Worker(ApiWorker, { type: 'module' });
    const { port1, port2 } = new MessageChannel();

    port1.start();

    const handleWorkerInitializationMessage = (event: MessageEvent) => {
      if (isDatabaseInitializationSuccessNotificationMessageEvent(event)) {
        port1.removeEventListener('message', handleWorkerInitializationMessage);
        resolve(createApiWorkerHandle(serverSlug, worker, port1));
      }

      if (isDatabaseInitializationErrorNotificationMessageEvent(event)) {
        port1.removeEventListener('message', handleWorkerInitializationMessage);

        const { error } = event.data;
        port1.close();
        worker.terminate();

        reject(deserializeError(error));
      }
    };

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
    forceCheckout?: boolean;
    latencyMs: number | null;
    resolution?: 'keep-local' | 'use-server';
    sessionId: string | null;
  },
): Promise<ApiWorkerHandle> => {
  const { deviceId, deviceName } = getPocketDeviceIdentity();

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
            'One-time download for this version — navigating inside the game will be instant once ready.',
          label: 'Downloading assets locally',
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

  const releaseTabLock = await acquireTabWorldLock(serverSlug, options.sessionId);

  setServerClockOffsetMs(0);

  let leaseId: string | null = null;
  let baseVersion = 1;
  let lastSyncedHash = '';
  let lastSyncedAt = Date.now();
  let isDirty = false;
  let hasConflict = false;
  let forceImmediateUpload = false;

  const downloadAndStageServerSnapshot = async (): Promise<void> => {
    updatePocketSyncState(serverSlug, {
      startupProgress: {
        label: 'Downloading game world',
        percent: 0,
        stage: 'downloading-world',
      },
    });
    const snapshot = await downloadServerWorldSnapshot(serverSlug, {
      onProgress: ({ loadedBytes, percent, totalBytes }) => {
        updatePocketSyncState(serverSlug, {
          startupProgress: {
            completedBytes: loadedBytes,
            label: 'Downloading game world',
            percent,
            stage: 'downloading-world',
            totalBytes,
          },
        });
      },
    });
    baseVersion = snapshot.version;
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
    await stageSnapshotInOpfs(serverSlug, snapshot.buffer);
  };

  try {
    const existingMeta = getLocalWorldSyncMeta(serverSlug);
    const hasLocalDb = await hasOpfsWorldDatabase(serverSlug);
    let startedOffline = false;

    let checkout: {
      lease: PublicWorldLease;
      leaseId: string;
      server: { playerConfiguration?: { tribe?: string } };
      version: number;
    } | null = null;

    try {
      checkout = await checkoutServerWorld(serverSlug, {
        deviceId,
        deviceName,
        force: options.forceCheckout === true,
        ...(hasLocalDb && existingMeta && options.resolution !== 'use-server'
          ? { timeoutMs: 10_000 }
          : {}),
      });
    } catch (error) {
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
          lastSyncedHash = existingMeta.lastSyncedHash;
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

    setLocalWorldSyncMeta({
      baseVersion,
      deviceId,
      dirty: isDirty,
      lastSyncedAt,
      lastSyncedHash,
      leaseId,
      slug: serverSlug,
      updatedAt: Date.now(),
    });

    updatePocketSyncState(serverSlug, {
      startupProgress: {
        label: 'Opening local game engine…',
        percent: null,
        stage: 'opening-world',
      },
    });

    const localHandle = await createWorkerWithReadySignal(serverSlug);
    const systemFetcher = localHandle.createFetcher({ playerId: PLAYER_ID });

    let isClosed = false;
    let isClosing = false;
    let hasPassiveChanges = false;
    let closePromise: Promise<void> | null = null;
    let inFlightSync: Promise<boolean> | null = null;
    let quickSyncTimer: ReturnType<typeof setTimeout> | null = null;
    let lastSyncAttemptAt = 0;
    let closeLeaseWatcher: (() => void) | null = null;

    const clearQuickSyncTimer = () => {
      if (quickSyncTimer !== null) {
        window.clearTimeout(quickSyncTimer);
        quickSyncTimer = null;
      }
    };

    const persistMeta = () => {
      setLocalWorldSyncMeta({
        baseVersion,
        deviceId,
        dirty: isDirty,
        lastSyncedAt,
        lastSyncedHash,
        leaseId,
        slug: serverSlug,
        updatedAt: Date.now(),
      });
    };

    const enterConflict = (info: {
      deviceName?: string;
      lease?: PublicWorldLease;
      message: string;
      serverVersion: number;
    }) => {
      if (isClosed || isClosing) {
        return;
      }
      hasConflict = true;
      clearQuickSyncTimer();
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
      if (isClosed || isClosing || hasConflict) {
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
        hasPassiveChanges = true;
        return;
      }

      if (!isDirty) {
        isDirty = true;
        persistMeta();
      }
      scheduleQuickActionSync();
      if (!hasConflict && !inFlightSync) {
        updatePocketSyncState(serverSlug, {
          hasUnsyncedLocalChanges: true,
          lastError: null,
          lastSyncedAt,
          mode: 'local',
          status: 'dirty',
          version: baseVersion,
        });
      }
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
        isStopping: () => isClosed || isClosing,
        onLeaseLost: enterConflict,
        onReconnect: () => {
          if (!hasConflict) {
            void runSync({ heartbeatOnlyIfClean: true });
          }
        },
        serverSlug,
      });
    };

    const ensureLeaseForSync = async (force = false): Promise<boolean> => {
      if (leaseId) {
        return true;
      }
      try {
        const rechecked = await checkoutServerWorld(serverSlug, {
          deviceId,
          deviceName,
          force,
          timeoutMs: 12_000,
        });
        if (!force && rechecked.version !== baseVersion) {
          await checkinServerWorld(serverSlug, rechecked.leaseId).catch(
            () => {},
          );
          enterConflict({
            message:
              'A newer save of this world exists on your Pocket server.',
            serverVersion: rechecked.version,
          });
          return false;
        }
        leaseId = rechecked.leaseId;
        baseVersion = rechecked.version;
        persistMeta();
        startLeaseWatcher();
        return true;
      } catch (error) {
        if (error instanceof WorldCheckedOutError) {
          enterConflict({
            deviceName: error.lease.deviceName,
            lease: error.lease,
            message: error.message,
            serverVersion: error.version,
          });
          return false;
        }
        updatePocketSyncState(serverSlug, {
          hasUnsyncedLocalChanges: isDirty,
          lastError:
            error instanceof Error
              ? error.message
              : 'Unable to reach Pocket server.',
          mode: 'local',
          status: 'offline',
          version: baseVersion,
        });
        return false;
      }
    };

    const handleSyncConflictError = async (
      error: WorldSyncConflictError,
    ): Promise<boolean> => {
      // If nobody else holds the lease AND no other device took over AND the
      // server is still on our exact baseVersion, transparently re-acquire
      // the lease instead of falsely locking the user out.
      if (
        error.code === 'LEASE_LOST' &&
        !error.lease &&
        !error.ownerDeviceName &&
        error.version === baseVersion
      ) {
        leaseId = null;
        return ensureLeaseForSync(false);
      }

      enterConflict({
        deviceName: error.ownerDeviceName,
        lease: error.lease,
        message: error.message,
        serverVersion: error.version,
      });
      return false;
    };

    const runSync = async (syncOptions?: {
      checkHash?: boolean;
      force?: boolean;
      heartbeatOnlyIfClean?: boolean;
      timeoutMs?: number;
    }): Promise<boolean> => {
      if (isClosed) {
        return false;
      }
      if (hasConflict && !syncOptions?.force) {
        return false;
      }

      if (inFlightSync) {
        return inFlightSync;
      }

      const task = (async (): Promise<boolean> => {
        clearQuickSyncTimer();
        lastSyncAttemptAt = Date.now();

        if (!(await ensureLeaseForSync(syncOptions?.force === true))) {
          return false;
        }

        const shouldSerialize =
          isDirty ||
          hasPassiveChanges ||
          syncOptions?.force === true ||
          syncOptions?.checkHash === true;

        if (!shouldSerialize) {
          if (!syncOptions?.heartbeatOnlyIfClean) {
            return true;
          }
          try {
            const hb = await heartbeatServerWorld(serverSlug, leaseId!, {
              baseVersion,
            });
            baseVersion = hb.version;
            startLeaseWatcher();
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
            if (error instanceof WorldSyncConflictError) {
              const recovered = await handleSyncConflictError(error);
              if (recovered) {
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
              }
              return false;
            }
            updatePocketSyncState(serverSlug, {
              hasUnsyncedLocalChanges: isDirty,
              lastError:
                error instanceof Error
                  ? error.message
                  : 'Unable to reach Pocket server.',
              mode: 'local',
              status: 'offline',
              version: baseVersion,
            });
            return false;
          }
        }

        updatePocketSyncState(serverSlug, {
          hasUnsyncedLocalChanges: isDirty,
          lastError: null,
          mode: 'local',
          status: 'syncing',
          version: baseVersion,
        });

        let controller: AbortController | undefined;
        let abortTimer: ReturnType<typeof setTimeout> | undefined;
        if (syncOptions?.timeoutMs) {
          controller = new AbortController();
          abortTimer = setTimeout(
            () => controller?.abort(),
            syncOptions.timeoutMs,
          );
        }

        try {
          const bytes = await serializeLocalDatabase();
          const hash = await sha256Hex(bytes);

          if (!syncOptions?.force && hash === lastSyncedHash) {
            // No actual database changes — renew lease instead of uploading.
            const hb = await heartbeatServerWorld(serverSlug, leaseId!, {
              baseVersion,
            });
            baseVersion = hb.version;
            isDirty = false;
            hasPassiveChanges = false;
            lastSyncedAt = Date.now();
            persistMeta();
            startLeaseWatcher();
            updatePocketSyncState(serverSlug, {
              conflictDeviceName: undefined,
              conflictLease: undefined,
              conflictServerVersion: undefined,
              hasUnsyncedLocalChanges: false,
              lastError: null,
              lastSyncedAt,
              mode: 'local',
              status: 'synced',
              version: baseVersion,
            });
            return true;
          }

          // Clear dirty flags before awaiting upload; if new mutations happen
          // while the upload is in flight, markDirty() sets them back to true.
          const manualDirtyBeforeUpload = isDirty;
          const passiveDirtyBeforeUpload =
            hasPassiveChanges || (!isDirty && hash !== lastSyncedHash);
          isDirty = false;
          hasPassiveChanges = false;

          try {
            const uploaded = await uploadServerWorldSnapshot(
              serverSlug,
              bytes,
              {
                baseVersion: syncOptions?.force ? undefined : baseVersion,
                deviceId,
                deviceName,
                force: syncOptions?.force === true,
                leaseId: leaseId!,
                signal: controller?.signal,
              },
            );

            baseVersion = uploaded.version;
            lastSyncedHash = hash;
            lastSyncedAt = uploaded.syncedAt;
            hasConflict = false;
            persistMeta();
            startLeaseWatcher();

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
            if (manualDirtyBeforeUpload) {
              isDirty = true;
              persistMeta();
            }
            if (passiveDirtyBeforeUpload) {
              hasPassiveChanges = true;
            }
            throw error;
          }
        } catch (error) {
          if (error instanceof WorldSyncConflictError) {
            const recovered = await handleSyncConflictError(error);
            if (recovered && leaseId) {
              // Retry upload once after cleanly re-acquiring an unclaimed lease
              // at the same baseVersion.
              try {
                const bytes = await serializeLocalDatabase();
                const hash = await sha256Hex(bytes);
                if (hash === lastSyncedHash) {
                  isDirty = false;
                  hasPassiveChanges = false;
                  lastSyncedAt = Date.now();
                  persistMeta();
                  updatePocketSyncState(serverSlug, {
                    conflictDeviceName: undefined,
                    conflictLease: undefined,
                    conflictServerVersion: undefined,
                    hasUnsyncedLocalChanges: false,
                    lastError: null,
                    lastSyncedAt,
                    mode: 'local',
                    status: 'synced',
                    version: baseVersion,
                  });
                  return true;
                }
                const uploaded = await uploadServerWorldSnapshot(
                  serverSlug,
                  bytes,
                  {
                    baseVersion,
                    deviceId,
                    deviceName,
                    force: false,
                    leaseId,
                    signal: controller?.signal,
                  },
                );
                baseVersion = uploaded.version;
                lastSyncedHash = hash;
                lastSyncedAt = uploaded.syncedAt;
                isDirty = false;
                hasPassiveChanges = false;
                hasConflict = false;
                persistMeta();
                updatePocketSyncState(serverSlug, {
                  conflictDeviceName: undefined,
                  conflictLease: undefined,
                  conflictServerVersion: undefined,
                  hasUnsyncedLocalChanges: false,
                  lastError: null,
                  lastSyncedAt,
                  mode: 'local',
                  status: 'synced',
                  version: baseVersion,
                });
                return true;
              } catch (retryError) {
                if (retryError instanceof WorldSyncConflictError) {
                  enterConflict({
                    deviceName: retryError.ownerDeviceName,
                    lease: retryError.lease,
                    message: retryError.message,
                    serverVersion: retryError.version,
                  });
                  return false;
                }
                updatePocketSyncState(serverSlug, {
                  hasUnsyncedLocalChanges: isDirty,
                  lastError:
                    retryError instanceof Error
                      ? retryError.message
                      : 'Unable to sync with Pocket server.',
                  mode: 'local',
                  status: 'offline',
                  version: baseVersion,
                });
                return false;
              }
            }
            return false;
          }

          updatePocketSyncState(serverSlug, {
            hasUnsyncedLocalChanges: isDirty,
            lastError:
              error instanceof Error
                ? error.message
                : 'Unable to sync with Pocket server.',
            mode: 'local',
            status: 'offline',
            version: baseVersion,
          });
          return false;
        } finally {
          if (abortTimer) {
            clearTimeout(abortTimer);
          }
        }
      })();

      inFlightSync = task.finally(() => {
        if (inFlightSync === task) {
          inFlightSync = null;
        }
      });

      return inFlightSync;
    };

    if (!startedOffline) {
      startLeaseWatcher();
    }

    const syncTimer = window.setInterval(() => {
      void runSync({ heartbeatOnlyIfClean: true });
    }, POCKET_LOCAL_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (isDirty && !hasConflict && Date.now() - lastSyncAttemptAt >= 5_000) {
          void runSync({ timeoutMs: 30_000 });
        }
        return;
      }

      if (
        document.visibilityState === 'visible' &&
        !hasConflict &&
        Date.now() - lastSyncAttemptAt >= 3_000
      ) {
        void runSync({ heartbeatOnlyIfClean: true });
      }
    };

    const handleFocus = () => {
      if (!hasConflict && Date.now() - lastSyncAttemptAt >= 15_000) {
        void runSync({ heartbeatOnlyIfClean: true });
      }
    };

    const handleOnline = () => {
      if (!hasConflict) {
        void runSync({ heartbeatOnlyIfClean: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);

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

    if (forceImmediateUpload && !startedOffline) {
      void runSync({ force: options.resolution === 'keep-local' });
    }

    const closeApiWorker = (closeOptions?: { skipFinalSync?: boolean }) => {
      if (isClosed) {
        return closePromise ?? Promise.resolve();
      }

      closePromise ??= (async () => {
        isClosing = true;
        clearQuickSyncTimer();
        window.clearInterval(syncTimer);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', handleFocus);
        window.removeEventListener('online', handleOnline);
        unsubscribeDirtyWatcher();
        if (closeLeaseWatcher) {
          closeLeaseWatcher();
          closeLeaseWatcher = null;
        }

        if (!closeOptions?.skipFinalSync && !hasConflict) {
          const synced = await runSync({
            checkHash: true,
            heartbeatOnlyIfClean: false,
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
        releaseTabLock();

        if (!isDirty && !hasConflict && leaseId) {
          await checkinServerWorld(serverSlug, leaseId).catch(() => {});
          setLocalWorldSyncMeta({
            baseVersion,
            deviceId,
            dirty: false,
            lastSyncedAt,
            lastSyncedHash,
            leaseId: null,
            slug: serverSlug,
            updatedAt: Date.now(),
          });
        }

        apiWorkerHandles.delete(serverSlug);
      })();

      return closePromise;
    };

    const createFetcher = (context: RequestContext): Fetcher => {
      const inner = localHandle.createFetcher(context);
      return async (url, init) => {
        const method = (init?.method ?? 'GET').toUpperCase();
        if (hasConflict && method !== 'GET' && method !== 'HEAD') {
          throw new WorldSyncConflictError(
            serverSlug,
            'LEASE_LOST',
            baseVersion,
          );
        }
        const result = await inner(url, init);
        if (method !== 'GET' && method !== 'HEAD') {
          markDirty('manual');
        }
        return result;
      };
    };

    return {
      apiWorker: localHandle.apiWorker,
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
          heartbeatOnlyIfClean: true,
          timeoutMs: syncOptions?.timeoutMs,
        }),
      wakeWorld: async () => {
        await localHandle.wakeWorld();
        if (!hasConflict) {
          void runSync({ heartbeatOnlyIfClean: true });
        }
      },
    };
  } catch (error) {
    if (leaseId) {
      await checkinServerWorld(serverSlug, leaseId).catch(() => {});
    }
    releaseTabLock();
    throw error;
  }
};

export const hasActiveApiWorkerHandle = (
  serverSlug: Server['slug'],
): boolean => {
  return apiWorkerHandles.has(serverSlug);
};

export const getApiWorkerHandle = async (
  serverSlug: Server['slug'],
  sessionId: string | null = null,
): Promise<ApiWorkerHandle> => {
  const existingHandle = apiWorkerHandles.get(serverSlug);

  // Just check whether the handle exists, parent will await it
  if (existingHandle !== undefined) {
    return existingHandle;
  }

  const createHandle = async (): Promise<ApiWorkerHandle> => {
    if (!env.SERVER_WORLD_STORAGE) {
      return createWorkerWithReadySignal(serverSlug);
    }

    const pendingAction = consumePendingWorldOpenAction(serverSlug);
    const { latencyMs, mode } = await resolveEffectivePlayMode(
      serverSlug,
      pendingAction,
    );

    if (mode === 'local') {
      return createBorrowedWorldHandle(serverSlug, {
        forceCheckout: pendingAction?.forceCheckout,
        latencyMs,
        resolution: pendingAction?.resolution,
        sessionId,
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
