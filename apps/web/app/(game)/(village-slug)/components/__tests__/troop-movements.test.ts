import { describe, expect, test } from 'vitest';
import type { TroopMovementItemDto } from '@pillage-first/types/dtos/troop-movement';
import { getTroopMovementFilterCategory } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/utils/get-troop-movement-filter-category';
import { partitionTroopMovementEvents } from 'app/(game)/(village-slug)/components/troop-movements';

const createMovement = (
  overrides: Partial<
    Extract<TroopMovementItemDto, { targetTileId: number }>
  > & {
    type: Extract<TroopMovementItemDto, { targetTileId: number }>['type'];
  },
): Extract<TroopMovementItemDto, { targetTileId: number }> => ({
  id: 1,
  originatingVillageId: 1,
  originatingVillageName: 'New Village',
  originatingTileId: 100,
  targetVillageId: 2,
  targetVillageName: 'Other Village',
  targetTileId: 200,
  playerId: 1,
  playerName: 'Player',
  playerTribe: 'romans',
  startsAt: 1_000,
  resolvesAt: 2_000,
  troops: [{ unitId: 'HERO', amount: 1 }],
  ...overrides,
});

describe('troopMovementReturn classification', () => {
  test('treats troops returning to a (0|0) village from an adventure at (0|0) as incoming', () => {
    const returnMovement = createMovement({
      type: 'troopMovementReturn',
      originatingVillageId: 1,
      originatingTileId: 100,
      targetVillageId: 1,
      targetTileId: 100,
    });

    const partitioned = partitionTroopMovementEvents([returnMovement], 1, 100);

    expect(partitioned.incomingDeploymentMovementEvents).toStrictEqual([
      returnMovement,
    ]);
    expect(partitioned.outgoingDeploymentMovementEvents).toStrictEqual([]);
    expect(getTroopMovementFilterCategory(returnMovement, 100)).toBe(
      'deploymentIncoming',
    );
  });

  test('treats troops returning from another tile to the current village as incoming', () => {
    const returnMovement = createMovement({
      type: 'troopMovementReturn',
      originatingVillageId: 2,
      originatingTileId: 200,
      targetVillageId: 1,
      targetTileId: 100,
    });

    const partitioned = partitionTroopMovementEvents([returnMovement], 1, 100);

    expect(partitioned.incomingDeploymentMovementEvents).toStrictEqual([
      returnMovement,
    ]);
    expect(partitioned.outgoingDeploymentMovementEvents).toStrictEqual([]);
    expect(getTroopMovementFilterCategory(returnMovement, 100)).toBe(
      'deploymentIncoming',
    );
  });

  test('treats reinforcements leaving the current village to return elsewhere as outgoing', () => {
    const leavingReturn = createMovement({
      type: 'troopMovementReturn',
      originatingVillageId: 1,
      originatingTileId: 100,
      targetVillageId: 2,
      targetTileId: 200,
    });

    const partitioned = partitionTroopMovementEvents([leavingReturn], 1, 100);

    expect(partitioned.outgoingDeploymentMovementEvents).toStrictEqual([
      leavingReturn,
    ]);
    expect(partitioned.incomingDeploymentMovementEvents).toStrictEqual([]);
    expect(getTroopMovementFilterCategory(leavingReturn, 100)).toBe(
      'deploymentOutgoing',
    );
  });

  test('keeps outgoing and incoming reinforcements partitioned by origin', () => {
    const outgoingReinforcement = createMovement({
      id: 10,
      type: 'troopMovementReinforcements',
      originatingVillageId: 1,
      originatingTileId: 100,
      targetVillageId: 2,
      targetTileId: 200,
    });
    const incomingReinforcement = createMovement({
      id: 11,
      type: 'troopMovementReinforcements',
      originatingVillageId: 2,
      originatingTileId: 200,
      targetVillageId: 1,
      targetTileId: 100,
    });

    const partitioned = partitionTroopMovementEvents(
      [outgoingReinforcement, incomingReinforcement],
      1,
      100,
    );

    expect(partitioned.outgoingDeploymentMovementEvents).toStrictEqual([
      outgoingReinforcement,
    ]);
    expect(partitioned.incomingDeploymentMovementEvents).toStrictEqual([
      incomingReinforcement,
    ]);
    expect(getTroopMovementFilterCategory(outgoingReinforcement, 100)).toBe(
      'deploymentOutgoing',
    );
    expect(getTroopMovementFilterCategory(incomingReinforcement, 100)).toBe(
      'deploymentIncoming',
    );
  });
});
