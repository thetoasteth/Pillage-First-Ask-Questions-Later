import { describe, expect, test } from 'vitest';
import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
} from '@pillage-first/game-assets/utils/buildings';
import {
  type ProjectScheduledBuildingUpgradesReadinessArgs,
  projectScheduledBuildingUpgradesReadiness,
} from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import type { ScheduledBuildingUpgrade } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';

const scheduledUpgrade = (
  override: Partial<ScheduledBuildingUpgrade> &
    Pick<
      ScheduledBuildingUpgrade,
      'buildingFieldId' | 'id' | 'level' | 'previousLevel'
    >,
): ScheduledBuildingUpgrade => ({
  buildingId: 'WOODCUTTER',
  type: 'scheduledBuildingUpgrade',
  villageId: 1,
  ...override,
});

const baseArgs = (
  override: Partial<ProjectScheduledBuildingUpgradesReadinessArgs> = {},
): ProjectScheduledBuildingUpgradesReadinessArgs => ({
  activeUpgrades: [{ buildingFieldId: 1, endsAt: 3_600_000 }],
  scheduledUpgrades: [],
  tribe: 'gauls',
  baseResources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
  baseTimestamp: 0,
  hourlyProduction: { wood: 0, clay: 0, iron: 0, wheat: 0 },
  warehouseCapacity: 10_000,
  granaryCapacity: 10_000,
  buildingDurationModifier: 1,
  now: 0,
  ...override,
});

describe(projectScheduledBuildingUpgradesReadiness, () => {
  test('returns an empty map when there are no scheduled upgrades', () => {
    const result = projectScheduledBuildingUpgradesReadiness(baseArgs());

    expect(result.size).toBe(0);
  });

  test('marks a scheduled upgrade as ready when production covers the cost before start time', () => {
    const [woodCost, clayCost, ironCost, wheatCost] =
      calculateBuildingCostForLevel('WOODCUTTER', 2);

    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 3_600_000 }],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 10,
            level: 2,
            previousLevel: 1,
          }),
        ],
        baseResources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
        hourlyProduction: {
          wood: woodCost,
          clay: clayCost,
          iron: ironCost,
          wheat: wheatCost,
        },
      }),
    );

    expect(result.get(10)).toStrictEqual({
      id: 10,
      status: 'ready',
      startsAt: 3_600_000,
      projectedResourcesAtStart: {
        wood: woodCost,
        clay: clayCost,
        iron: ironCost,
        wheat: wheatCost,
      },
      missingResources: [0, 0, 0, 0],
    });
  });

  test('marks a scheduled upgrade as missing-resources with exact projected shortfall', () => {
    const [woodCost, clayCost, ironCost, wheatCost] =
      calculateBuildingCostForLevel('WOODCUTTER', 2);

    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 1_800_000 }], // 30 min
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 11,
            level: 2,
            previousLevel: 1,
          }),
        ],
        baseResources: {
          wood: 0,
          clay: clayCost,
          iron: ironCost,
          wheat: wheatCost,
        },
        hourlyProduction: {
          wood: 20, // produces 10 wood in 30 min
          clay: 0,
          iron: 0,
          wheat: 0,
        },
      }),
    );

    expect(result.get(11)).toStrictEqual({
      id: 11,
      status: 'missing-resources',
      startsAt: 1_800_000,
      projectedResourcesAtStart: {
        wood: 10,
        clay: clayCost,
        iron: ironCost,
        wheat: wheatCost,
      },
      missingResources: [woodCost - 10, 0, 0, 0],
    });
  });

  test('accounts for warehouse and granary capacity caps during projection', () => {
    const [woodCost, clayCost, ironCost, wheatCost] =
      calculateBuildingCostForLevel('WOODCUTTER', 5);

    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 3_600_000 }],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 12,
            level: 5,
            previousLevel: 4,
          }),
        ],
        hourlyProduction: {
          wood: 5000,
          clay: 5000,
          iron: 5000,
          wheat: 5000,
        },
        warehouseCapacity: woodCost - 15,
        granaryCapacity: wheatCost - 5,
      }),
    );

    expect(result.get(12)?.status).toBe('missing-resources');
    expect(result.get(12)?.missingResources).toStrictEqual([
      15,
      Math.max(0, clayCost - (woodCost - 15)),
      Math.max(0, ironCost - (woodCost - 15)),
      5,
    ]);
  });

  test('deducts earlier scheduled upgrades before checking subsequent upgrades', () => {
    const [woodCost, clayCost, ironCost, wheatCost] =
      calculateBuildingCostForLevel('WOODCUTTER', 2);
    const upgradeDuration = calculateBuildingDurationForLevel('WOODCUTTER', 2);

    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 1000 }],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 21,
            level: 2,
            previousLevel: 1,
          }),
          scheduledUpgrade({
            buildingFieldId: 3,
            id: 22,
            level: 2,
            previousLevel: 1,
          }),
        ],
        // Enough for only one upgrade, zero production
        baseResources: {
          wood: woodCost,
          clay: clayCost,
          iron: ironCost,
          wheat: wheatCost,
        },
        hourlyProduction: { wood: 0, clay: 0, iron: 0, wheat: 0 },
      }),
    );

    expect(result.get(21)?.status).toBe('ready');
    expect(result.get(22)).toStrictEqual({
      id: 22,
      status: 'missing-resources',
      startsAt: 1000 + upgradeDuration,
      projectedResourcesAtStart: { wood: 0, clay: 0, iron: 0, wheat: 0 },
      missingResources: [woodCost, clayCost, ironCost, wheatCost],
    });
  });

  test('marks chained higher-level upgrades on the same field as cancelled-by-earlier-upgrade and still evaluates unrelated later upgrades', () => {
    const [lvl2Wood, lvl2Clay, lvl2Iron, lvl2Wheat] =
      calculateBuildingCostForLevel('WOODCUTTER', 2);
    const [lvl1Wood, lvl1Clay, lvl1Iron, lvl1Wheat] =
      calculateBuildingCostForLevel('WOODCUTTER', 1);

    // Enough for level 1 (unrelated field 3), not enough for level 2 (field 2)
    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 1000 }],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 31,
            level: 2,
            previousLevel: 1,
          }),
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 32,
            level: 3,
            previousLevel: 2,
          }),
          scheduledUpgrade({
            buildingFieldId: 3,
            id: 33,
            level: 1,
            previousLevel: 0,
          }),
        ],
        baseResources: {
          wood: lvl1Wood,
          clay: lvl1Clay,
          iron: lvl1Iron,
          wheat: lvl1Wheat,
        },
      }),
    );

    expect(result.get(31)?.status).toBe('missing-resources');
    expect(result.get(31)?.missingResources).toStrictEqual([
      Math.max(0, lvl2Wood - lvl1Wood),
      Math.max(0, lvl2Clay - lvl1Clay),
      Math.max(0, lvl2Iron - lvl1Iron),
      Math.max(0, lvl2Wheat - lvl1Wheat),
    ]);
    expect(result.get(32)?.status).toBe('cancelled-by-earlier-upgrade');
    // Unrelated upgrade promotes at the same timestamp once 31 & 32 are cancelled
    expect(result.get(33)).toStrictEqual({
      id: 33,
      status: 'ready',
      startsAt: 1000,
      projectedResourcesAtStart: {
        wood: lvl1Wood,
        clay: lvl1Clay,
        iron: lvl1Iron,
        wheat: lvl1Wheat,
      },
      missingResources: [0, 0, 0, 0],
    });
  });

  test('simulates Roman resource and village lanes in chronological completion order', () => {
    const [woodcutterWood, woodcutterClay, woodcutterIron, woodcutterWheat] =
      calculateBuildingCostForLevel('WOODCUTTER', 2);
    const [warehouseWood, warehouseClay, warehouseIron, warehouseWheat] =
      calculateBuildingCostForLevel('WAREHOUSE', 2);

    // Village lane finishes first (at 1_000ms), resource lane finishes later (at 60_000ms).
    // Even though Woodcutter is queued before Warehouse in the overall list, Warehouse
    // promotes first for Romans and spends the available resources.
    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        tribe: 'romans',
        activeUpgrades: [
          { buildingFieldId: 1, endsAt: 60_000 },
          { buildingFieldId: 19, endsAt: 1000 },
        ],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            buildingId: 'WOODCUTTER',
            id: 41,
            level: 2,
            previousLevel: 1,
          }),
          scheduledUpgrade({
            buildingFieldId: 20,
            buildingId: 'WAREHOUSE',
            id: 42,
            level: 2,
            previousLevel: 1,
          }),
        ],
        // Exactly enough for Warehouse, zero production
        baseResources: {
          wood: warehouseWood,
          clay: warehouseClay,
          iron: warehouseIron,
          wheat: warehouseWheat,
        },
      }),
    );

    expect(result.get(42)?.status).toBe('ready');
    expect(result.get(42)?.startsAt).toBe(1000);
    expect(result.get(41)?.status).toBe('missing-resources');
    expect(result.get(41)?.startsAt).toBe(60_000);
    expect(result.get(41)?.missingResources).toStrictEqual([
      woodcutterWood,
      woodcutterClay,
      woodcutterIron,
      woodcutterWheat,
    ]);
  });

  test('handles negative wheat production draining wheat below cost before start time', () => {
    const [woodCost, clayCost, ironCost, wheatCost] =
      calculateBuildingCostForLevel('WOODCUTTER', 2);

    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 3_600_000 }],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 51,
            level: 2,
            previousLevel: 1,
          }),
        ],
        baseResources: {
          wood: woodCost,
          clay: clayCost,
          iron: ironCost,
          wheat: wheatCost + 10,
        },
        hourlyProduction: {
          wood: 0,
          clay: 0,
          iron: 0,
          wheat: -25,
        },
      }),
    );

    expect(result.get(51)?.status).toBe('missing-resources');
    expect(result.get(51)?.missingResources).toStrictEqual([0, 0, 0, 15]);
  });

  test('marks all scheduled upgrades as ready when free building construction is enabled', () => {
    const result = projectScheduledBuildingUpgradesReadiness(
      baseArgs({
        activeUpgrades: [{ buildingFieldId: 1, endsAt: 1000 }],
        scheduledUpgrades: [
          scheduledUpgrade({
            buildingFieldId: 2,
            id: 61,
            level: 5,
            previousLevel: 4,
          }),
        ],
        baseResources: { wood: 0, clay: 0, iron: 0, wheat: 0 },
        isFreeBuildingConstructionEnabled: true,
      }),
    );

    expect(result.get(61)?.status).toBe('ready');
    expect(result.get(61)?.missingResources).toStrictEqual([0, 0, 0, 0]);
  });
});
