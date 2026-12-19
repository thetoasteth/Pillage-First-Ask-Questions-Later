import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { debounce } from 'moderndash';
import { type PropsWithChildren, useEffect, useMemo } from 'react';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { EventApiNotificationEvent } from '@pillage-first/types/api-events';
import type { Server } from '@pillage-first/types/models/server';
import {
  mapFiltersCacheKey,
  mapMarkersCacheKey,
  reputationsCacheKey,
  tilesCacheKey,
} from 'app/(game)/constants/query-keys';
import { useApiWorker } from 'app/(game)/hooks/use-api-worker';
import { useUpdateGameWorldListing } from 'app/(game)/hooks/use-update-game-world-listing';
import {
  ApiContext,
  type ApiContextReturn,
} from 'app/(game)/providers/api-context';
import { cachesToClearOnResolve } from 'app/(game)/providers/constants/caches-to-clear-on-resolve';
import { isEventResolvedSuccessfullyNotificationMessageEvent } from 'app/(game)/providers/guards/api-notification-event-guards';
import { createTypedApiClient } from 'app/(game)/providers/utils/typed-api-client';
import { reportError } from 'app/instrumentation/report-error';

type ApiProviderProps = {
  serverSlug: Server['slug'];
  sessionId?: string | null;
};

export const ApiProvider = ({
  children,
  serverSlug,
  sessionId = null,
}: PropsWithChildren<ApiProviderProps>) => {
  const queryClient = useQueryClient();
  const {
    apiWorker,
    createFetcher,
    exportLocalBackup,
    playMode,
    resumeSession,
    subscribeToApiWorkerNotifications,
    subscribeToResync,
    syncNow,
    wakeWorld,
  } = useApiWorker(serverSlug, sessionId);

  useUpdateGameWorldListing(serverSlug);

  // Warm up the most common lazy building-tab chunks in the background while
  // idle so opening buildings feels instant even on high-latency connections.
  useEffect(() => {
    if (playMode !== 'local') {
      return;
    }

    const warmup = () => {
      void import(
        'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/building-stats/building-stats'
      );
      void import(
        'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/storage/storage'
      );
      void import(
        'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/resource-production/resource-production-overview'
      );
      void import(
        'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/unit-training'
      );
    };

    const timer = window.setTimeout(warmup, 1500);
    return () => window.clearTimeout(timer);
  }, [playMode]);

  useEffect(() => {
    const DEBOUNCE_MS = 150;
    const debouncedInvalidators = new Map<
      string,
      ReturnType<typeof debounce>
    >();

    const makeDebouncedInvalidator = (keyId: string, resolvedKey: QueryKey) => {
      const fn = async () => {
        try {
          await queryClient.invalidateQueries({
            queryKey: resolvedKey,
          });
        } catch (error) {
          reportError(error, 'Failed to invalidate query', {
            queryKey: JSON.stringify(resolvedKey),
            source: 'ApiProvider',
          });
        }
      };

      // create debounced wrapper and store it
      const debounced = debounce(fn, DEBOUNCE_MS);
      debouncedInvalidators.set(keyId, debounced);
      return debounced;
    };

    const handleMessage = (event: MessageEvent<EventApiNotificationEvent>) => {
      if (!isEventResolvedSuccessfullyNotificationMessageEvent(event)) {
        return;
      }

      const gameEvent = event.data;
      const { type } = gameEvent;

      // @ts-expect-error - We can't provide a generic here, so TS doesn't know which event it's dealing with
      const cachesToClear = cachesToClearOnResolve[type](gameEvent);

      for (const queryKey of cachesToClear) {
        const keyId = JSON.stringify(queryKey);

        const debounced =
          debouncedInvalidators.get(keyId) ??
          makeDebouncedInvalidator(keyId, queryKey);
        debounced();
      }
    };

    const unsubscribe = subscribeToApiWorkerNotifications(handleMessage);

    return () => {
      unsubscribe();

      // Attempt to cancel pending debounced calls
      for (const debounced of debouncedInvalidators.values()) {
        if (typeof debounced.cancel === 'function') {
          debounced.cancel();
        }
      }
      debouncedInvalidators.clear();
    };
  }, [queryClient, subscribeToApiWorkerNotifications]);

  useEffect(() => {
    let hiddenAt: number | null = null;
    let lastResyncAt = Date.now();
    let resyncInFlight = false;

    const invalidateWorldQueries = async () => {
      try {
        await queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== 'api-worker',
        });
      } catch (error) {
        reportError(error, 'Failed to resync world queries', {
          source: 'ApiProvider',
        });
      }
    };

    const runWakeAndResync = async () => {
      if (resyncInFlight) {
        return;
      }
      resyncInFlight = true;
      lastResyncAt = Date.now();
      try {
        await wakeWorld();
        await invalidateWorldQueries();
      } catch (error) {
        reportError(error, 'Failed to wake world after resume', {
          source: 'ApiProvider',
        });
      } finally {
        resyncInFlight = false;
      }
    };

    const unsubscribeResync = subscribeToResync(() => {
      void invalidateWorldQueries();
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }

      if (document.visibilityState === 'visible') {
        const now = Date.now();
        const awayMs = hiddenAt === null ? now - lastResyncAt : now - hiddenAt;
        hiddenAt = null;
        if (awayMs >= 3_000) {
          void runWakeAndResync();
        }
      }
    };

    const handleFocus = () => {
      if (Date.now() - lastResyncAt >= 30_000) {
        void runWakeAndResync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribeResync();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [queryClient, subscribeToResync, wakeWorld]);

  const apiClient = useMemo(() => {
    const fetcher = createFetcher({ playerId: PLAYER_ID });
    return createTypedApiClient(fetcher);
  }, [createFetcher]);

  // Warm up Map queries in the background shortly after entering the game so
  // clicking Map renders immediately instead of suspending on /tiles.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: [tilesCacheKey],
          queryFn: async () => {
            const { data } = await apiClient.get('/tiles');
            return data;
          },
          staleTime: 60_000,
        }),
        queryClient.prefetchQuery({
          queryKey: [mapFiltersCacheKey],
          queryFn: async () => {
            const { data } = await apiClient.get('/me/map-filters');
            return data;
          },
          staleTime: 60_000,
        }),
        queryClient.prefetchQuery({
          queryKey: [mapMarkersCacheKey],
          queryFn: async () => {
            const { data } = await apiClient.get('/me/map-markers');
            return data;
          },
          staleTime: 60_000,
        }),
        queryClient.prefetchQuery({
          queryKey: [reputationsCacheKey],
          queryFn: async () => {
            const { data } = await apiClient.get('/me/reputations');
            return data;
          },
          staleTime: 60_000,
        }),
      ]);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [apiClient, queryClient]);

  const value: ApiContextReturn = useMemo(() => {
    return {
      apiWorker,
      apiClient,
      exportLocalBackup,
      playMode,
      resumeSession,
      serverSlug,
      syncNow,
    };
  }, [
    apiClient,
    apiWorker,
    exportLocalBackup,
    playMode,
    resumeSession,
    serverSlug,
    syncNow,
  ]);

  return <ApiContext value={value}>{children}</ApiContext>;
};
