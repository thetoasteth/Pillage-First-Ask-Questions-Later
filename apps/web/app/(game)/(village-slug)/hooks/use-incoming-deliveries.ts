import { useMemo } from 'react';
import { calculateGatherersHutGatheringResources } from '@pillage-first/game-assets/utils/gatherers-hut';
import type { TroopMovementItemDto } from '@pillage-first/types/dtos/troop-movement';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { Resources } from '@pillage-first/types/models/resource';
import { getTroopAmount } from '@pillage-first/types/models/troop';
import type { Village } from '@pillage-first/types/models/village';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useVillageTroopMovements } from 'app/(game)/(village-slug)/hooks/use-village-troop-movements';
import {
  groupMerchantMovements,
  type MerchantMovementEvent,
} from 'app/(game)/(village-slug)/utils/merchant-movements';

export type IncomingDelivery = {
  arrivesAt: number;
  resources: Resources;
};

type GetIncomingDeliveriesArgs = {
  village: Pick<Village, 'id' | 'tileId'>;
  resourceTransferEvents: MerchantMovementEvent[];
  gatheringTripEvents: GameEvent<'gatherersHutGatheringTrip'>[];
  troopMovements: TroopMovementItemDto[];
};

// Mirrors `getStorageDeliveries` in the api package: only trips that are
// already on their way to this village count.
export const getIncomingDeliveries = ({
  village,
  resourceTransferEvents,
  gatheringTripEvents,
  troopMovements,
}: GetIncomingDeliveriesArgs): IncomingDelivery[] => {
  const deliveries: IncomingDelivery[] = [];

  const { incoming } = groupMerchantMovements(
    resourceTransferEvents,
    village.id,
  );

  for (const { resolvesAt, resources } of incoming) {
    deliveries.push({ arrivesAt: resolvesAt, resources });
  }

  for (const { resolvesAt, troops } of gatheringTripEvents) {
    const [wood, clay, iron, wheat] = calculateGatherersHutGatheringResources(
      getTroopAmount(troops),
    );
    deliveries.push({
      arrivesAt: resolvesAt,
      resources: { wood, clay, iron, wheat },
    });
  }

  for (const movement of troopMovements) {
    if (
      movement.type !== 'troopMovementReturn' ||
      movement.targetTileId !== village.tileId ||
      !movement.loot
    ) {
      continue;
    }

    const [wood, clay, iron, wheat] = movement.loot;
    deliveries.push({
      arrivesAt: movement.resolvesAt,
      resources: { wood, clay, iron, wheat },
    });
  }

  return deliveries.toSorted((a, b) => a.arrivesAt - b.arrivesAt);
};

export const useIncomingDeliveries = (): IncomingDelivery[] => {
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: resourceTransferEvents } =
    useEventsByType('resourceTransfer');
  const { eventsByType: gatheringTripEvents } = useEventsByType(
    'gatherersHutGatheringTrip',
  );
  const { troopMovements } = useVillageTroopMovements();
  const { id, tileId } = currentVillage;

  return useMemo(
    () =>
      getIncomingDeliveries({
        village: { id, tileId },
        resourceTransferEvents,
        gatheringTripEvents,
        troopMovements,
      }),
    [id, tileId, resourceTransferEvents, gatheringTripEvents, troopMovements],
  );
};
