import { describe, expect, test } from 'vitest';
import type { TroopMovementItemDto } from '@pillage-first/types/dtos/troop-movement';
import type { Hero } from '@pillage-first/types/models/hero';
import { isAdventureReturnMovement } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/troop-movement-table';

const createReturnMovement = (
  overrides: Partial<
    Extract<TroopMovementItemDto, { type: 'troopMovementReturn' }>
  > = {},
): Extract<TroopMovementItemDto, { type: 'troopMovementReturn' }> => ({
  id: 1,
  category: 'deploymentIncoming',
  type: 'troopMovementReturn',
  originatingVillageId: 1,
  originatingVillageName: 'New Village',
  originatingTileId: 100,
  targetVillageId: 2,
  targetVillageName: 'Home Village',
  targetTileId: 200,
  playerId: 1,
  playerName: 'Player',
  playerTribe: 'romans',
  startsAt: 1_000,
  resolvesAt: 2_000,
  troops: [{ unitId: 'HERO', amount: 1 }],
  ...overrides,
});

describe(isAdventureReturnMovement, () => {
  test('detects adventure return when origin and target tile are identical ((0|0) village)', () => {
    const movement = createReturnMovement({
      originatingTileId: 100,
      targetTileId: 100,
    });

    expect(isAdventureReturnMovement(movement, undefined, 1)).toBe(true);
  });

  test('detects adventure return from another village via active adventure hero status', () => {
    const movement = createReturnMovement({
      originatingTileId: 100,
      targetTileId: 200,
      resolvesAt: 2_000,
    });
    const heroStatus: Hero['status'] = {
      type: 'adventure',
      endsAt: 2_000,
    };

    expect(isAdventureReturnMovement(movement, heroStatus, 1)).toBe(true);
  });

  test('returns false for regular troop returns when hero is on travel instead of adventure', () => {
    const movement = createReturnMovement({
      originatingTileId: 100,
      targetTileId: 200,
      resolvesAt: 2_000,
    });
    const heroStatus: Hero['status'] = {
      type: 'travel',
      endsAt: 2_000,
    };

    expect(isAdventureReturnMovement(movement, heroStatus, 1)).toBe(false);
  });

  test('returns false when returning troops do not include the hero', () => {
    const movement = createReturnMovement({
      originatingTileId: 100,
      targetTileId: 200,
      resolvesAt: 2_000,
      troops: [{ unitId: 'LEGIONNAIRE', amount: 5 }],
    });
    const heroStatus: Hero['status'] = {
      type: 'adventure',
      endsAt: 2_000,
    };

    expect(isAdventureReturnMovement(movement, heroStatus, 1)).toBe(false);
  });
});
