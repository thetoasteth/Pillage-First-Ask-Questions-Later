import { describe, expect, test } from 'vitest';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  groupTroopTrainingBatches,
  normalizeSmithyUnitImprovements,
} from 'app/(game)/(village-slug)/components/training-queue';

const createTrainingEvent = (
  override: Partial<GameEvent<'troopTraining'>> &
    Pick<
      GameEvent<'troopTraining'>,
      'batchId' | 'id' | 'startsAt' | 'duration'
    >,
): GameEvent<'troopTraining'> => ({
  amount: 1,
  buildingId: 'BARRACKS',
  durationEffectId: 'barracksTrainingDuration',
  resolvesAt: override.startsAt + override.duration,
  type: 'troopTraining',
  unitId: 'LEGIONNAIRE',
  villageId: 1,
  ...override,
});

describe(groupTroopTrainingBatches, () => {
  test('returns an empty list when no training events exist', () => {
    expect(groupTroopTrainingBatches([])).toStrictEqual([]);
  });

  test('groups individual unit events by batchId with next-unit and total completion times', () => {
    const events = [
      createTrainingEvent({
        batchId: 'batch-1',
        duration: 1000,
        id: 1,
        startsAt: 10_000,
      }),
      createTrainingEvent({
        batchId: 'batch-1',
        duration: 1000,
        id: 2,
        startsAt: 11_000,
      }),
      createTrainingEvent({
        batchId: 'batch-1',
        duration: 1000,
        id: 3,
        startsAt: 12_000,
      }),
    ];

    expect(groupTroopTrainingBatches(events)).toStrictEqual([
      {
        batchId: 'batch-1',
        buildingId: 'BARRACKS',
        count: 3,
        endsAt: 13_000,
        isActiveInBuilding: true,
        nextUnitEndsAt: 11_000,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
      },
    ]);
  });

  test('marks active batches per building and sorts active batches ahead of queued ones', () => {
    const events = [
      createTrainingEvent({
        batchId: 'barracks-1',
        buildingId: 'BARRACKS',
        duration: 2000,
        id: 1,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
      }),
      createTrainingEvent({
        batchId: 'barracks-2',
        buildingId: 'BARRACKS',
        duration: 2000,
        id: 2,
        startsAt: 12_000,
        unitId: 'PRAETORIAN',
      }),
      createTrainingEvent({
        batchId: 'stable-1',
        buildingId: 'STABLE',
        duration: 1500,
        durationEffectId: 'stableTrainingDuration',
        id: 3,
        startsAt: 10_000,
        unitId: 'EQUITES_IMPERATORIS',
      }),
    ];

    const batches = groupTroopTrainingBatches(events);

    expect(batches).toStrictEqual([
      {
        batchId: 'stable-1',
        buildingId: 'STABLE',
        count: 1,
        endsAt: 11_500,
        isActiveInBuilding: true,
        nextUnitEndsAt: 11_500,
        startsAt: 10_000,
        unitId: 'EQUITES_IMPERATORIS',
      },
      {
        batchId: 'barracks-1',
        buildingId: 'BARRACKS',
        count: 1,
        endsAt: 12_000,
        isActiveInBuilding: true,
        nextUnitEndsAt: 12_000,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
      },
      {
        batchId: 'barracks-2',
        buildingId: 'BARRACKS',
        count: 1,
        endsAt: 14_000,
        isActiveInBuilding: false,
        nextUnitEndsAt: 14_000,
        startsAt: 12_000,
        unitId: 'PRAETORIAN',
      },
    ]);
  });

  test('handles out-of-order events within the same batch', () => {
    const events = [
      createTrainingEvent({
        batchId: 'batch-1',
        duration: 1000,
        id: 3,
        startsAt: 12_000,
      }),
      createTrainingEvent({
        batchId: 'batch-1',
        duration: 1000,
        id: 1,
        startsAt: 10_000,
      }),
      createTrainingEvent({
        batchId: 'batch-1',
        duration: 1000,
        id: 2,
        startsAt: 11_000,
      }),
    ];

    expect(groupTroopTrainingBatches(events)).toStrictEqual([
      {
        batchId: 'batch-1',
        buildingId: 'BARRACKS',
        count: 3,
        endsAt: 13_000,
        isActiveInBuilding: true,
        nextUnitEndsAt: 11_000,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
      },
    ]);
  });
});

const createUnitImprovementEvent = (
  override: Partial<GameEvent<'unitImprovement'>> &
    Pick<
      GameEvent<'unitImprovement'>,
      'id' | 'level' | 'startsAt' | 'duration'
    >,
): GameEvent<'unitImprovement'> => ({
  resolvesAt: override.startsAt + override.duration,
  type: 'unitImprovement',
  unitId: 'LEGIONNAIRE',
  villageId: 1,
  ...override,
});

describe(normalizeSmithyUnitImprovements, () => {
  test('filters events to the active village and sorts by completion time', () => {
    const events = [
      createUnitImprovementEvent({
        duration: 5000,
        id: 2,
        level: 4,
        startsAt: 10_000,
        unitId: 'PRAETORIAN',
        villageId: 1,
      }),
      createUnitImprovementEvent({
        duration: 2000,
        id: 9,
        level: 2,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
        villageId: 2,
      }),
      createUnitImprovementEvent({
        duration: 3000,
        id: 1,
        level: 3,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
        villageId: 1,
      }),
    ];

    expect(normalizeSmithyUnitImprovements(events, 1)).toStrictEqual([
      {
        endsAt: 13_000,
        id: 1,
        level: 3,
        startsAt: 10_000,
        unitId: 'LEGIONNAIRE',
      },
      {
        endsAt: 15_000,
        id: 2,
        level: 4,
        startsAt: 10_000,
        unitId: 'PRAETORIAN',
      },
    ]);
  });

  test('returns an empty list when no Smithy improvements are active in the village', () => {
    const events = [
      createUnitImprovementEvent({
        duration: 4000,
        id: 5,
        level: 1,
        startsAt: 10_000,
        villageId: 2,
      }),
    ];

    expect(normalizeSmithyUnitImprovements(events, 1)).toStrictEqual([]);
  });
});
