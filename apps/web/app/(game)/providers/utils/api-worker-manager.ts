import ApiWorker from '@pillage-first/api?worker&url';
import type { RequestContext } from '@pillage-first/types/api-request';
import type { Server } from '@pillage-first/types/models/server';
import { env } from '@pillage-first/utils/env';
import { deserializeError } from '@pillage-first/utils/errors';
import {
  isDatabaseInitializationErrorNotificationMessageEvent,
  isDatabaseInitializationSuccessNotificationMessageEvent,
} from 'app/(game)/providers/guards/api-notification-event-guards';
import {
  createWorkerFetcher,
  type Fetcher,
} from 'app/(game)/providers/utils/worker-fetch';
import {
  createServerWorldEventsSource,
  openServerWorld,
  rpcServerWorld,
} from 'app/utils/server-worlds-api';

type WorkerNotificationListener = (event: MessageEvent) => void;

export type ApiWorkerHandle = {
  apiWorker: Worker | null;
  closeApiWorker: () => Promise<void>;
  createFetcher: (context: RequestContext) => Fetcher;
  subscribeToApiWorkerNotifications: (
    listener: WorkerNotificationListener,
  ) => () => void;
  subscribeToResync: (listener: () => void) => () => void;
  wakeWorld: () => Promise<void>;
};

const apiWorkerHandles = new Map<Server['slug'], Promise<ApiWorkerHandle>>();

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
): Promise<ApiWorkerHandle> => {
  await openServerWorld(serverSlug);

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

export const getApiWorkerHandle = async (
  serverSlug: Server['slug'],
): Promise<ApiWorkerHandle> => {
  const existingHandle = apiWorkerHandles.get(serverSlug);

  // Just check whether the handle exists, parent will await it
  if (existingHandle !== undefined) {
    return existingHandle;
  }

  const createHandle = env.SERVER_WORLD_STORAGE
    ? createServerApiHandle
    : createWorkerWithReadySignal;

  const handle = createHandle(serverSlug).catch((error) => {
    apiWorkerHandles.delete(serverSlug);
    throw error;
  });

  apiWorkerHandles.set(serverSlug, handle);

  return handle;
};

export const closeAllApiWorkers = async (): Promise<void> => {
  const handles = [...apiWorkerHandles.values()];

  await Promise.allSettled(
    handles.map(async (handle) => {
      const { closeApiWorker } = await handle;
      await closeApiWorker();
    }),
  );
};
