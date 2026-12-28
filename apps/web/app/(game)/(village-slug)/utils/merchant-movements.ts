import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { Resources } from '@pillage-first/types/models/resource';
import type { Village } from '@pillage-first/types/models/village';

export type MerchantMovementEvent = GameEvent<'resourceTransfer'>;

const isCarryingResources = ({ resources }: MerchantMovementEvent) => {
  return resources.wood + resources.clay + resources.iron + resources.wheat > 0;
};

// Merchants on their way home are transfers without resources, targeting the
// village that sent them.
export const groupMerchantMovements = (
  events: MerchantMovementEvent[],
  villageId: Village['id'],
) => {
  const incoming: MerchantMovementEvent[] = [];
  const outgoing: MerchantMovementEvent[] = [];
  const returning: MerchantMovementEvent[] = [];

  for (const event of events) {
    if (!isCarryingResources(event)) {
      if (event.villageId === villageId) {
        returning.push(event);
      }
      continue;
    }

    if (event.targetVillageId === villageId) {
      incoming.push(event);
    }

    if (event.villageId === villageId) {
      outgoing.push(event);
    }
  }

  return { incoming, outgoing, returning };
};

export const getCarriedResources = (
  events: MerchantMovementEvent[],
): Resources => {
  const totals = { wood: 0, clay: 0, iron: 0, wheat: 0 };

  for (const { resources } of events) {
    totals.wood += resources.wood;
    totals.clay += resources.clay;
    totals.iron += resources.iron;
    totals.wheat += resources.wheat;
  }

  return totals;
};
