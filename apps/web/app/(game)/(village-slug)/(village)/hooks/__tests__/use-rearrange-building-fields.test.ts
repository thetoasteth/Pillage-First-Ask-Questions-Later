import { describe, expect, it } from 'vitest';
import type { Village } from '@pillage-first/types/models/village';
import {
  applyOptimisticBuildingSwap,
  buildSwapBuildingFieldsPayload,
  findNearestSwappableSlot,
  getEffectiveCircleSlotId,
  getRallyPointVisualSlotId,
  isDraggableCircleFieldId,
  isSwappableVillageFieldId,
  planCircleSlotSwap,
} from 'app/(game)/(village-slug)/(village)/hooks/use-rearrange-building-fields';
import { DEFAULT_VILLAGE_SLOT_POSITIONS } from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';

describe('use-rearrange-building-fields helpers', () => {
  it('marks slots 19–37 as SQLite-swappable and 19–37 + Rally Point (39) as draggable', () => {
    expect(isSwappableVillageFieldId(18)).toBe(false);
    expect(isSwappableVillageFieldId(19)).toBe(true);
    expect(isSwappableVillageFieldId(37)).toBe(true);
    expect(isSwappableVillageFieldId(38)).toBe(false);
    expect(isSwappableVillageFieldId(39)).toBe(false);
    expect(isSwappableVillageFieldId(40)).toBe(false);

    expect(isDraggableCircleFieldId(18)).toBe(false);
    expect(isDraggableCircleFieldId(19)).toBe(true);
    expect(isDraggableCircleFieldId(37)).toBe(true);
    expect(isDraggableCircleFieldId(38)).toBe(false);
    expect(isDraggableCircleFieldId(39)).toBe(true);
    expect(isDraggableCircleFieldId(40)).toBe(false);
  });

  it('snaps to the nearest draggable circle slot (including Rally Point 39) and ignores Main Building', () => {
    const slot21 = DEFAULT_VILLAGE_SLOT_POSITIONS[21]!;
    const slot38 = DEFAULT_VILLAGE_SLOT_POSITIONS[38]!;
    const slot39 = DEFAULT_VILLAGE_SLOT_POSITIONS[39]!;

    // Near slot 21 snaps to 21
    expect(findNearestSwappableSlot(slot21.left + 1, slot21.top + 1, 19)).toBe(
      21,
    );

    // Merely brushing the outer edge of a neighbor (~6 cqw away) does NOT snap yet
    expect(
      findNearestSwappableSlot(slot21.left + 6, slot21.top, 19),
    ).toBeNull();

    // Excludes the source slot itself
    expect(findNearestSwappableSlot(slot21.left, slot21.top, 21, 3)).toBeNull();

    // Dead center on Main Building (38) does not snap to 38
    expect(findNearestSwappableSlot(slot38.left, slot38.top, 19, 4)).toBeNull();

    // Dropping right onto Rally Point (39) snaps cleanly to 39
    expect(findNearestSwappableSlot(slot39.left, slot39.top, 19, 3)).toBe(39);

    // When Rally Point has been moved to slot 21, dropping at slot 21's coords snaps to field 39
    expect(findNearestSwappableSlot(slot21.left, slot21.top, 19, 3, 21)).toBe(
      39,
    );
    // And dropping at slot 39's coords snaps to field 21 (the building now occupying spot 39)
    expect(findNearestSwappableSlot(slot39.left, slot39.top, 19, 3, 21)).toBe(
      21,
    );
  });

  it('resolves Rally Point visual circle slot from saved layout', () => {
    expect(getRallyPointVisualSlotId(null)).toBe(39);
    expect(
      getRallyPointVisualSlotId({
        updatedAt: 1,
        slots: { '39': DEFAULT_VILLAGE_SLOT_POSITIONS[24]! },
      }),
    ).toBe(24);
    expect(getEffectiveCircleSlotId(39, 24)).toBe(24);
    expect(getEffectiveCircleSlotId(24, 24)).toBe(39);
    expect(getEffectiveCircleSlotId(19, 24)).toBe(19);
  });

  it('plans Rally Point moves and multi-step swaps without disturbing unrelated slots', () => {
    const fields = new Map([
      [19, { id: 19, buildingId: 'BARRACKS' as const }],
      [24, { id: 24, buildingId: 'WAREHOUSE' as const }],
      [39, { id: 39, buildingId: 'RALLY_POINT' as const }],
    ]);

    // 1. Move Rally Point from home (39) onto Warehouse (24): pure visual swap 39 <-> 24
    const step1 = planCircleSlotSwap(39, 24, fields, 39);
    expect(step1).toEqual({
      sqlUpdates: [],
      nextRallyPointVisualSlotId: 24,
    });

    // 2. Now Rally Point is visually at 24 and Warehouse (SQLite 24) is visually at 39.
    //    Move Rally Point from 24 onto Barracks (19):
    //    - SQLite swaps 24 (Warehouse) <-> 19 (Barracks) so Warehouse stays visually at 39
    //    - Rally Point moves visually to 19
    //    - Barracks (now SQLite 24) lands visually at 24 (Rally Point's previous spot!)
    const step2 = planCircleSlotSwap(39, 19, fields, 24);
    expect(step2.nextRallyPointVisualSlotId).toBe(19);
    expect(step2.sqlUpdates).toEqual([
      {
        buildingFieldId: 19,
        buildingId: 'WAREHOUSE',
        sourceBuildingFieldId: 24,
      },
      {
        buildingFieldId: 24,
        buildingId: 'BARRACKS',
        sourceBuildingFieldId: 19,
      },
    ]);

    // 3. Move Rally Point from 24 back onto visual spot 39 (which holds SQLite 24):
    const stepBack = planCircleSlotSwap(39, 24, fields, 24);
    expect(stepBack).toEqual({
      sqlUpdates: [],
      nextRallyPointVisualSlotId: 39,
    });

    // 4. Dragging Barracks (19) onto Rally Point (39) produces the same swap
    const reverseDrag = planCircleSlotSwap(19, 39, fields, 39);
    expect(reverseDrag).toEqual({
      sqlUpdates: [],
      nextRallyPointVisualSlotId: 19,
    });
  });

  it('builds a 2-slot payload for moving to an empty slot or swapping two buildings', () => {
    const movePayload = buildSwapBuildingFieldsPayload(
      { id: 19, buildingId: 'BARRACKS' },
      24,
      null,
    );
    expect(movePayload).toEqual([
      {
        buildingFieldId: 24,
        buildingId: 'BARRACKS',
        sourceBuildingFieldId: 19,
      },
      { buildingFieldId: 19, buildingId: null, sourceBuildingFieldId: null },
    ]);

    const swapPayload = buildSwapBuildingFieldsPayload(
      { id: 19, buildingId: 'BARRACKS' },
      24,
      { id: 24, buildingId: 'WAREHOUSE' },
    );
    expect(swapPayload).toEqual([
      {
        buildingFieldId: 24,
        buildingId: 'BARRACKS',
        sourceBuildingFieldId: 19,
      },
      {
        buildingFieldId: 19,
        buildingId: 'WAREHOUSE',
        sourceBuildingFieldId: 24,
      },
    ]);

    // Locked or identical slots return an empty payload
    expect(
      buildSwapBuildingFieldsPayload(
        { id: 38, buildingId: 'MAIN_BUILDING' },
        24,
        null,
      ),
    ).toEqual([]);
    expect(
      buildSwapBuildingFieldsPayload(
        { id: 19, buildingId: 'BARRACKS' },
        39,
        null,
      ),
    ).toEqual([]);
  });

  it('optimistically updates village buildingFields for both moves and swaps', () => {
    const village = {
      id: 1,
      slug: 'capital',
      buildingFields: [
        { id: 19, buildingId: 'BARRACKS', level: 5 },
        { id: 24, buildingId: 'WAREHOUSE', level: 9 },
        { id: 38, buildingId: 'MAIN_BUILDING', level: 10 },
      ],
    } as unknown as Village;

    const swapped = applyOptimisticBuildingSwap(
      village,
      buildSwapBuildingFieldsPayload({ id: 19, buildingId: 'BARRACKS' }, 24, {
        id: 24,
        buildingId: 'WAREHOUSE',
      }),
    );
    expect(swapped.buildingFields).toEqual([
      { id: 19, buildingId: 'WAREHOUSE', level: 9 },
      { id: 24, buildingId: 'BARRACKS', level: 5 },
      { id: 38, buildingId: 'MAIN_BUILDING', level: 10 },
    ]);

    const moved = applyOptimisticBuildingSwap(
      village,
      buildSwapBuildingFieldsPayload(
        { id: 19, buildingId: 'BARRACKS' },
        21,
        null,
      ),
    );
    expect(moved.buildingFields).toEqual([
      { id: 21, buildingId: 'BARRACKS', level: 5 },
      { id: 24, buildingId: 'WAREHOUSE', level: 9 },
      { id: 38, buildingId: 'MAIN_BUILDING', level: 10 },
    ]);
  });
});
