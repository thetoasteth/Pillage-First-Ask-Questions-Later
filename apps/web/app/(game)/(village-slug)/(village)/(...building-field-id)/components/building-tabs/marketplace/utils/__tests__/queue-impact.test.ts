import { describe, expect, test } from 'vitest';
import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
} from '@pillage-first/game-assets/utils/buildings';
import type { Resources } from '@pillage-first/types/models/resource';
import type { ScheduledBuildingUpgrade } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';
import {
  getAffectedUpgrades,
  getSafeResources,
  type QueueProjectionArgs,
} from '../queue-impact';
import { getFillAllocation } from '../target-room';

const HOUR = 3_600_000;
const none = { wood: 0, clay: 0, iron: 0, wheat: 0 };
const all = (amount: number): Resources => ({
  wood: amount,
  clay: amount,
  iron: amount,
  wheat: amount,
});

const upgrade = (
  id: number,
  buildingFieldId: number,
  level: number,
): ScheduledBuildingUpgrade => ({
  buildingFieldId,
  buildingId: 'WOODCUTTER',
  id,
  level,
  previousLevel: level - 1,
  type: 'scheduledBuildingUpgrade',
  villageId: 1,
});

const cost = (level: number): Resources => {
  const [wood, clay, iron, wheat] = calculateBuildingCostForLevel(
    'WOODCUTTER',
    level,
  );

  return { wood, clay, iron, wheat };
};

const createProjection = (
  override: Partial<QueueProjectionArgs> = {},
): QueueProjectionArgs => ({
  activeUpgrades: [{ buildingFieldId: 1, endsAt: HOUR }],
  baseResources: all(5000),
  baseTimestamp: 0,
  buildingDurationModifier: 1,
  granaryCapacity: 5000,
  hourlyProduction: none,
  now: 0,
  scheduledUpgrades: [upgrade(1, 2, 3)],
  tribe: 'gauls',
  warehouseCapacity: 5000,
  ...override,
});

const oneTrip = { duration: 60_000, repeatCount: 1 };

describe(getAffectedUpgrades, () => {
  test('reports how much a queued upgrade will be short by', () => {
    const [affected] = getAffectedUpgrades(
      createProjection(),
      { ...none, wood: 5000 - cost(3).wood + 40 },
      oneTrip,
    );

    expect(affected).toMatchObject({
      isFollowUp: false,
      missingResources: [40, 0, 0, 0],
      startsAt: HOUR,
      upgrade: { id: 1 },
    });
  });

  test('counts production that refills the village before the upgrade', () => {
    const resources = { ...none, wood: 5000 };
    const { wood } = cost(3);
    const projectionWith = (woodProduction: number) =>
      createProjection({
        hourlyProduction: { ...none, wood: woodProduction },
      });

    expect(
      getAffectedUpgrades(projectionWith(wood), resources, oneTrip),
    ).toHaveLength(0);
    expect(
      getAffectedUpgrades(projectionWith(wood - 1), resources, oneTrip)[0]
        .missingResources,
    ).toStrictEqual([1, 0, 0, 0]);
  });

  test('leaves out upgrades that already fall short', () => {
    expect(
      getAffectedUpgrades(
        createProjection({ baseResources: { ...all(5000), clay: 0 } }),
        { ...none, wood: 5000 },
        oneTrip,
      ),
    ).toHaveLength(0);
  });

  test('includes later levels that are cancelled with an earlier one', () => {
    const affected = getAffectedUpgrades(
      createProjection({
        scheduledUpgrades: [upgrade(1, 2, 3), upgrade(2, 2, 4)],
      }),
      { ...none, wood: 5000 },
      oneTrip,
    );

    expect(affected.map(({ isFollowUp }) => isFollowUp)).toStrictEqual([
      false,
      true,
    ]);
  });

  test('counts repeat trips, but not ones the village cannot afford', () => {
    const resources = { ...none, wood: 2000 };
    const projection = createProjection({
      baseResources: { ...all(5000), wood: 4000 + cost(3).wood },
      warehouseCapacity: 10_000,
    });

    expect(
      getAffectedUpgrades(projection, resources, {
        ...oneTrip,
        repeatCount: 2,
      }),
    ).toHaveLength(0);
    // A third trip can't be paid for, so it never leaves.
    expect(
      getAffectedUpgrades(projection, resources, {
        ...oneTrip,
        repeatCount: 3,
      }),
    ).toHaveLength(0);
    expect(
      getAffectedUpgrades(
        projection,
        { ...none, wood: 1350 },
        { ...oneTrip, repeatCount: 3 },
      )[0].missingResources[0],
    ).toBe(50);
  });

  test('ignores repeat trips that leave after the upgrade starts', () => {
    expect(
      getAffectedUpgrades(
        createProjection(),
        { ...none, wood: 2000 },
        { duration: HOUR, repeatCount: 5 },
      ),
    ).toHaveLength(0);
  });
});

describe(getSafeResources, () => {
  test('returns null when no queued upgrade needs protecting', () => {
    expect(
      getSafeResources(createProjection({ scheduledUpgrades: [] }), oneTrip),
    ).toBeNull();
    expect(
      getSafeResources(createProjection({ baseResources: none }), oneTrip),
    ).toBeNull();
  });

  test('keeps enough for every upgrade in the queue', () => {
    const projection = createProjection({
      scheduledUpgrades: [upgrade(1, 2, 3), upgrade(2, 3, 5)],
      activeUpgrades: [
        {
          buildingFieldId: 1,
          endsAt: calculateBuildingDurationForLevel('WOODCUTTER', 2),
        },
      ],
    });
    const safe = getSafeResources(projection, oneTrip)!;

    expect(safe.wood).toBe(5000 - cost(3).wood - cost(5).wood);
    expect(safe.clay).toBe(5000 - cost(3).clay - cost(5).clay);
    expect(getAffectedUpgrades(projection, safe, oneTrip)).toHaveLength(0);
    expect(
      getAffectedUpgrades(
        projection,
        { ...safe, iron: safe.iron + 1 },
        oneTrip,
      ),
    ).toHaveLength(1);
  });

  test('any smaller amount is safe too when trips repeat', () => {
    const projection = createProjection();
    const trips = { duration: 60_000, repeatCount: 5 };
    const safe = getSafeResources(projection, trips)!;

    expect(safe.wood).toBe(Math.floor((5000 - cost(3).wood) / 5));

    for (let wood = 0; wood <= safe.wood; wood += 50) {
      expect(
        getAffectedUpgrades(projection, { ...none, wood }, trips),
      ).toHaveLength(0);
    }
  });
});

describe('rebalancing', () => {
  test('refills freed space without lowering what was kept', () => {
    expect(
      getFillAllocation({
        availableResources: { wood: 100, clay: 400, iron: 60, wheat: 0 },
        minimumResources: { wood: 100, clay: 50, iron: 10, wheat: 0 },
        targetRoom: { capacity: all(1000), fillRoom: all(1000) },
        totalCapacity: 300,
      }),
    ).toStrictEqual({ wood: 100, clay: 140, iron: 60, wheat: 0 });
  });
});
