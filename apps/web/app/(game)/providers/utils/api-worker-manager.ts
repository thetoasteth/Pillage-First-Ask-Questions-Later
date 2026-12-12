import ApiWorker from '@pillage-first/api?worker&url';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { RequestContext } from '@pillage-first/types/api-request';
import type { Server } from '@pillage-first/types/models/server';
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
import { preloadPocketAssetsIfNeeded } from 'app/utils/pocket-asset-preloader';
import {
  consumePendingWorldOpenAction,
  type EffectivePlayMode,
  getLocalWorldSyncMeta,
  getPocketDeviceIdentity,
  hasOpfsWorldDatabase,
  LocalDirtyConflictError,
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
  downloadServerWorldSnapshot,
  heartbeatServerWorld,
  openServerWorld,
  rpcServerWorld,
  uploadServerWorldSnapshot,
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

const createServerApiHandle = async (
  serverSlug: Server['slug'],
  options: { force?: boolean; latencyMs: number | null },
): Promise<ApiWorkerHandle> => {
  const server = await openServerWorld(serverSlug, { force: options.force });

  updatePocketSyncState(serverSlug, {
    conflictLease: undefined,
    conflictServerVersion: undefined,
    lastError: null,
    lastSyncedAt: Date.now(),
    latencyMs: options.latencyMs,
    mode: 'server',
    status: 'server',
    version: server.syncVersion ?? null,
  });

  const listeners = new Set<WorkerNotificationListener>();
  const resyncListeners = new Set<() => void>();
  let eventSource: EventSource | null = null;
  let isClosed = false;

  const ensureEventSource = () => {
    if (isClosed || eventSource) {
      return;
    }

    let hasConnectedOnce = false;
    let needsResyncOnOpen = false;

    const source = createServerWorldEventsSource(serverSlug);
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
    if (isClosed) {
      return;
    }
    await openServerWorld(serverSlug);
  };

  const closeApiWorker = async () => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    listeners.clear();
    resyncListeners.clear();
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    apiWorkerHandles.delete(serverSlug);
  };

  const createFetcher = (context: RequestContext): Fetcher => {
    return (url, init) =>
      rpcServerWorld(serverSlug, {
        body: init?.body,
        context,
        method: init?.method ?? 'GET',
        url,
      });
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

  // Download all static game assets (JS chunks, lazy tabs, icons, illustrations)
  // upfront once per build so every in-game click is 100% local and instant.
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
  });

  updatePocketSyncState(serverSlug, {
    startupProgress: {
      label: 'Checking out game world…',
      percent: null,
      stage: 'checking',
    },
  });

  const releaseTabLock = await acquireTabWorldLock(serverSlug, options.sessionId);

  let leaseId: string | null = null;
  let baseVersion = 1;
  let lastSyncedHash = '';
  let lastSyncedAt = Date.now();
  let isDirty = false;
  let hasConflict = false;
  let forceImmediateUpload = false;

  try {
    const checkout = await checkoutServerWorld(serverSlug, {
      deviceId,
      deviceName,
      force: options.forceCheckout === true,
    });

    leaseId = checkout.leaseId;
    baseVersion = checkout.version;

    const existingMeta = getLocalWorldSyncMeta(serverSlug);
    const hasLocalDb = await hasOpfsWorldDatabase(serverSlug);

    if (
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
      } else if (options.resolution === 'use-server') {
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
    let closePromise: Promise<void> | null = null;
    let inFlightSync: Promise<boolean> | null = null;
    let lastSyncAttemptAt = 0;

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

    const markDirty = () => {
      if (isClosed) {
        return;
      }
      if (!isDirty) {
        isDirty = true;
        persistMeta();
      }
      if (!hasConflict && !inFlightSync) {
        updatePocketSyncState(serverSlug, {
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

    const runSync = async (syncOptions?: {
      force?: boolean;
      heartbeatOnlyIfClean?: boolean;
      timeoutMs?: number;
    }): Promise<boolean> => {
      if (isClosed || !leaseId) {
        return false;
      }
      if (hasConflict && !syncOptions?.force) {
        return false;
      }

      if (inFlightSync) {
        return inFlightSync;
      }

      const task = (async (): Promise<boolean> => {
        lastSyncAttemptAt = Date.now();
        const shouldUpload = isDirty || syncOptions?.force === true;

        if (!shouldUpload) {
          if (!syncOptions?.heartbeatOnlyIfClean) {
            return true;
          }
          try {
            const hb = await heartbeatServerWorld(serverSlug, leaseId!);
            baseVersion = hb.version;
            updatePocketSyncState(serverSlug, {
              lastError: null,
              lastSyncedAt,
              mode: 'local',
              status: isDirty ? 'dirty' : 'synced',
              version: baseVersion,
            });
            return true;
          } catch (error) {
            if (error instanceof WorldSyncConflictError) {
              hasConflict = true;
              updatePocketSyncState(serverSlug, {
                conflictLease: error.lease,
                conflictServerVersion: error.version,
                lastError: error.message,
                mode: 'local',
                status: 'conflict',
                version: baseVersion,
              });
              return false;
            }
            updatePocketSyncState(serverSlug, {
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
            const hb = await heartbeatServerWorld(serverSlug, leaseId!);
            baseVersion = hb.version;
            isDirty = false;
            lastSyncedAt = Date.now();
            persistMeta();
            updatePocketSyncState(serverSlug, {
              conflictLease: undefined,
              conflictServerVersion: undefined,
              lastError: null,
              lastSyncedAt,
              mode: 'local',
              status: 'synced',
              version: baseVersion,
            });
            return true;
          }

          // Clear dirty flag before awaiting upload; if new mutations happen
          // while the upload is in flight, markDirty() sets it back to true.
          const dirtyBeforeUpload = isDirty;
          isDirty = false;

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

            updatePocketSyncState(serverSlug, {
              conflictLease: undefined,
              conflictServerVersion: undefined,
              lastError: null,
              lastSyncedAt,
              mode: 'local',
              status: isDirty ? 'dirty' : 'synced',
              version: baseVersion,
            });
            return true;
          } catch (error) {
            if (dirtyBeforeUpload) {
              isDirty = true;
              persistMeta();
            }
            throw error;
          }
        } catch (error) {
          if (error instanceof WorldSyncConflictError) {
            hasConflict = true;
            updatePocketSyncState(serverSlug, {
              conflictLease: error.lease,
              conflictServerVersion: error.version,
              lastError: error.message,
              mode: 'local',
              status: 'conflict',
              version: baseVersion,
            });
            return false;
          }

          updatePocketSyncState(serverSlug, {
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

    const syncTimer = window.setInterval(() => {
      void runSync({ heartbeatOnlyIfClean: true });
    }, POCKET_LOCAL_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (isDirty && Date.now() - lastSyncAttemptAt >= 15_000) {
          void runSync({ timeoutMs: 25_000 });
        }
      }
    };

    const handleOnline = () => {
      if (isDirty && !hasConflict) {
        void runSync();
      }
    };

    const handlePageHide = () => {
      // If clean and no unsynced local changes, release the lease right away
      // via keepalive so another device can pick up without waiting for TTL.
      if (!isDirty && !hasConflict && leaseId) {
        void checkinServerWorld(serverSlug, leaseId, { keepalive: true }).catch(
          () => {},
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);

    // Track resolved background events (buildings finishing, troops arriving)
    // as dirty so passive progress syncs on the next 2-minute cycle.
    const unsubscribeDirtyWatcher =
      localHandle.subscribeToApiWorkerNotifications((event) => {
        if (isEventResolvedSuccessfullyNotificationMessageEvent(event)) {
          markDirty();
        }
      });

    updatePocketSyncState(serverSlug, {
      conflictLease: undefined,
      conflictServerVersion: undefined,
      lastError: null,
      lastSyncedAt,
      latencyMs: options.latencyMs,
      mode: 'local',
      startupProgress: undefined,
      status: isDirty ? 'dirty' : 'synced',
      version: baseVersion,
    });

    if (forceImmediateUpload) {
      void runSync({ force: options.resolution === 'keep-local' });
    }

    const closeApiWorker = (closeOptions?: { skipFinalSync?: boolean }) => {
      if (isClosed) {
        return closePromise ?? Promise.resolve();
      }

      closePromise ??= (async () => {
        window.clearInterval(syncTimer);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('pagehide', handlePageHide);
        unsubscribeDirtyWatcher();

        if (!closeOptions?.skipFinalSync && isDirty && !hasConflict) {
          await runSync({ timeoutMs: 12_000 });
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
        const result = await inner(url, init);
        const method = (init?.method ?? 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
          markDirty();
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
          force: syncOptions?.force,
          heartbeatOnlyIfClean: true,
          timeoutMs: syncOptions?.timeoutMs,
        }),
      wakeWorld: localHandle.wakeWorld,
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
