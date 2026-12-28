import { useQuery } from '@tanstack/react-query';
import { use, useMemo, useSyncExternalStore } from 'react';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { getIncomingDeliveries } from 'app/(game)/(village-slug)/hooks/use-incoming-deliveries';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import {
  currentVillageCacheKey,
  effectsCacheKey,
  eventsCacheKey,
  troopMovementsCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { getTargetRoom, type TargetRoom } from '../utils/target-room';

type UseTargetVillageRoomOptions = {
  duration: number;
  targetVillageId: number | undefined;
};

// Query keys match the current-village hooks, so the cached data is shared and
// refreshes on the same game events. These don't suspend, which keeps the form
// on screen while another village loads.
export const useTargetVillageRoom = ({
  duration,
  targetVillageId,
}: UseTargetVillageRoomOptions): TargetRoom | null => {
  const { apiClient } = use(ApiContext);
  const { playerVillages } = usePlayerVillageListing();
  const now = useSyncExternalStore(subscribeToTimer, getCurrentTime);

  const target = playerVillages.find(({ id }) => id === targetVillageId);
  const enabled = target !== undefined;
  const villageId = target?.id ?? 0;
  const villageSlug = target?.slug ?? '';
  const tileId = target?.tileId ?? 0;

  const { data: village } = useQuery({
    queryKey: [currentVillageCacheKey, villageSlug],
    queryFn: async () => {
      const { data } = await apiClient.get('/villages/:villageSlug', {
        path: { villageSlug },
      });

      return data;
    },
    enabled,
  });

  const { data: effects } = useQuery({
    queryKey: [effectsCacheKey, tileId],
    queryFn: async () => {
      const { data } = await apiClient.get('/tiles/:tileId/effects', {
        path: { tileId },
      });

      return data;
    },
    enabled,
  });

  const { data: resourceTransferEvents } = useQuery({
    queryKey: [eventsCacheKey, 'resourceTransfer', villageId],
    queryFn: async () => {
      const { data } = await apiClient.get(
        '/villages/:villageId/events/:eventType',
        { path: { villageId, eventType: 'resourceTransfer' } },
      );

      return data as GameEvent<'resourceTransfer'>[];
    },
    enabled,
  });

  const { data: gatheringTripEvents } = useQuery({
    queryKey: [eventsCacheKey, 'gatherersHutGatheringTrip', villageId],
    queryFn: async () => {
      const { data } = await apiClient.get(
        '/villages/:villageId/events/:eventType',
        { path: { villageId, eventType: 'gatherersHutGatheringTrip' } },
      );

      return data as GameEvent<'gatherersHutGatheringTrip'>[];
    },
    enabled,
  });

  const { data: troopMovements } = useQuery({
    queryKey: [troopMovementsCacheKey, tileId],
    queryFn: async () => {
      const { data } = await apiClient.get('/tiles/:tileId/troop-movements', {
        path: { tileId },
      });

      return data;
    },
    enabled,
  });

  const storage = useMemo(() => {
    if (!effects) {
      return null;
    }

    const getTotal = (
      effectId: Parameters<typeof calculateComputedEffect>[0],
    ) => calculateComputedEffect(effectId, effects, tileId).total;
    const warehouseCapacity = getTotal('warehouseCapacity');

    return {
      capacity: {
        wood: warehouseCapacity,
        clay: warehouseCapacity,
        iron: warehouseCapacity,
        wheat: getTotal('granaryCapacity'),
      },
      hourlyProduction: {
        wood: getTotal('woodProduction'),
        clay: getTotal('clayProduction'),
        iron: getTotal('ironProduction'),
        wheat: getTotal('wheatProduction'),
      },
    };
  }, [effects, tileId]);

  const deliveries = useMemo(() => {
    if (!resourceTransferEvents || !gatheringTripEvents || !troopMovements) {
      return null;
    }

    return getIncomingDeliveries({
      village: { id: villageId, tileId },
      resourceTransferEvents,
      gatheringTripEvents,
      troopMovements,
    });
  }, [
    villageId,
    tileId,
    resourceTransferEvents,
    gatheringTripEvents,
    troopMovements,
  ]);

  return useMemo(() => {
    if (!village || !storage || !deliveries) {
      return null;
    }

    return getTargetRoom({
      ...storage,
      arrivesAt: now + duration,
      deliveries,
      village,
    });
  }, [village, storage, deliveries, now, duration]);
};
