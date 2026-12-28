import { describe, expect, test } from 'vitest';
import {
  createGameEventMock,
  createResourceTransferEventMock,
} from '@pillage-first/mocks/event';
import type { TroopMovementItemDto } from '@pillage-first/types/dtos/troop-movement';
import { getIncomingDeliveries } from 'app/(game)/(village-slug)/hooks/use-incoming-deliveries';

const village = { id: 1, tileId: 100 };
const none = { wood: 0, clay: 0, iron: 0, wheat: 0 };

const createReturn = (
  override: Partial<
    Extract<TroopMovementItemDto, { type: 'troopMovementReturn' }>
  >,
) =>
  ({
    type: 'troopMovementReturn',
    targetTileId: village.tileId,
    resolvesAt: 2000,
    loot: [1, 2, 3, 4],
    ...override,
  }) as TroopMovementItemDto;

describe(getIncomingDeliveries, () => {
  test('collects merchants, loot and gathering trips in order of arrival', () => {
    const deliveries = getIncomingDeliveries({
      village,
      resourceTransferEvents: [
        createResourceTransferEventMock({
          villageId: 2,
          targetVillageId: 1,
          startsAt: 0,
          duration: 3000,
          resolvesAt: 3000,
          resources: { ...none, clay: 350 },
        }),
      ],
      gatheringTripEvents: [
        createGameEventMock('gatherersHutGatheringTrip', {
          villageId: 1,
          startsAt: 0,
          duration: 1000,
          resolvesAt: 1000,
          troops: { PHALANX: 2 },
        }),
      ],
      troopMovements: [createReturn({})],
    });

    expect(deliveries.map(({ arrivesAt }) => arrivesAt)).toStrictEqual([
      1000, 2000, 3000,
    ]);
    expect(deliveries[0].resources.wood).toBeGreaterThan(0);
    expect(deliveries[1].resources).toStrictEqual({
      wood: 1,
      clay: 2,
      iron: 3,
      wheat: 4,
    });
    expect(deliveries[2].resources.clay).toBe(350);
  });

  test('ignores outgoing merchants, empty returns and loot headed elsewhere', () => {
    expect(
      getIncomingDeliveries({
        village,
        resourceTransferEvents: [
          createResourceTransferEventMock({ villageId: 1, targetVillageId: 2 }),
          createResourceTransferEventMock({
            villageId: 1,
            targetVillageId: 1,
            resources: none,
          }),
        ],
        gatheringTripEvents: [],
        troopMovements: [
          createReturn({ targetTileId: 200 }),
          createReturn({ loot: undefined }),
        ],
      }),
    ).toStrictEqual([]);
  });
});
