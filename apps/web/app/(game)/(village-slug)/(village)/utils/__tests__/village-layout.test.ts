// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clampToVillageCourtyard,
  DEFAULT_VILLAGE_SLOT_POSITIONS,
  findNonOverlappingPosition,
  hasVillageSlotOverlap,
  isMovableVillageFieldId,
  type VillagePlotFootprint,
} from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';
import {
  getVillageLayoutsState,
  hasCustomVillageLayout,
  mergeVillageLayoutsStates,
  parseVillageLayoutsState,
  resetVillageLayout,
  setRallyPointVisualSlot,
  setVillageSlotPosition,
  swapVillageSlotFlips,
  toggleVillageSlotFlip,
  VILLAGE_LAYOUTS_STORAGE_KEY,
} from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';

describe('village-courtyard-geometry', () => {
  it('keeps all 20 default movable slots unchanged when clamped', () => {
    for (let id = 19; id <= 39; id++) {
      if (!isMovableVillageFieldId(id)) {
        continue;
      }
      const pos = DEFAULT_VILLAGE_SLOT_POSITIONS[id]!;
      const clamped = clampToVillageCourtyard(pos.top, pos.left);
      expect(clamped).toEqual(pos);
    }
  });

  it('clamps points outside walls and over gatehouses cleanly into the courtyard', () => {
    // SE gatehouse corner
    const se = clampToVillageCourtyard(68, 74);
    expect(se.left + se.top).toBeLessThanOrEqual(129.7);

    // SW gatehouse corner
    const sw = clampToVillageCourtyard(68, 22);
    expect(sw.top - sw.left).toBeLessThanOrEqual(30.1);

    // Far outside bounds
    const far = clampToVillageCourtyard(95, 98);
    expect(far.top).toBeLessThanOrEqual(68);
    expect(far.left).toBeLessThanOrEqual(79);
  });

  it('disallows dropping plots onto Main Building walls, dome, or front doorway', () => {
    // Center of Main Building
    expect(hasVillageSlotOverlap({ top: 43, left: 50 }, [])).toBe(true);
    // Overlapping Main Building's side walls (previously allowed at 7.5cqw)
    expect(hasVillageSlotOverlap({ top: 43, left: 59 }, [])).toBe(true);
    expect(hasVillageSlotOverlap({ top: 43, left: 41 }, [])).toBe(true);
    // Overlapping Main Building's front doorway
    expect(hasVillageSlotOverlap({ top: 55, left: 50 }, [])).toBe(true);
    // Safely outside Main Building's walls
    expect(hasVillageSlotOverlap({ top: 43, left: 63 }, [])).toBe(false);
    expect(hasVillageSlotOverlap({ top: 58.5, left: 50 }, [])).toBe(false);
  });

  it('locks Main Building (#38), Wall (#40), and resource fields (1-18)', () => {
    expect(isMovableVillageFieldId(18)).toBe(false);
    expect(isMovableVillageFieldId(38)).toBe(false);
    expect(isMovableVillageFieldId(40)).toBe(false);
    expect(isMovableVillageFieldId(19)).toBe(true);
    expect(isMovableVillageFieldId(26)).toBe(true);
    expect(isMovableVillageFieldId(39)).toBe(true);
  });

  it('keeps all 20 default movable slots mutually non-overlapping and clear of Main Building', () => {
    const allPlots: VillagePlotFootprint[] = [];
    for (let id = 19; id <= 39; id++) {
      if (!isMovableVillageFieldId(id)) {
        continue;
      }
      const pos = DEFAULT_VILLAGE_SLOT_POSITIONS[id]!;
      allPlots.push({
        fieldId: id,
        top: pos.top,
        left: pos.left,
      });
    }

    for (const slot of allPlots) {
      const others = allPlots.filter((o) => o.fieldId !== slot.fieldId);
      expect(
        hasVillageSlotOverlap({ top: slot.top, left: slot.left }, others),
      ).toBe(false);
    }
  });

  it('reserves full building footprints uniformly for empty plots and blocks stacking', () => {
    const neighbor: VillagePlotFootprint[] = [
      { fieldId: 26, top: 60, left: 60 },
    ];

    // Directly stacked -> overlap detected
    expect(hasVillageSlotOverlap({ top: 60, left: 60 }, neighbor)).toBe(true);

    // Too close to an empty plot (6.5cqw < 7.4cqw full-building clearance) -> overlap detected
    expect(hasVillageSlotOverlap({ top: 60, left: 53.5 }, neighbor)).toBe(true);

    // Grazing the left edge -> resolves cleanly to a nearby non-overlapping spot
    const nudged = findNonOverlappingPosition({ top: 60, left: 55 }, neighbor);
    expect(nudged).not.toBeNull();
    expect(hasVillageSlotOverlap(nudged!, neighbor)).toBe(false);

    // Dropped directly on top of a plot -> rejects with default nudge (snaps back)
    const blocked = findNonOverlappingPosition({ top: 60, left: 60 }, neighbor);
    expect(blocked).toBeNull();
  });
});

describe('village-layout-storage', () => {
  beforeEach(() => {
    window.localStorage.removeItem(VILLAGE_LAYOUTS_STORAGE_KEY);
    resetVillageLayout('world-a:1');
  });

  it('persists clamped slot moves, horizontal flips, and resets', () => {
    setVillageSlotPosition('world-a:1', 26, 61.2, 62.8);
    toggleVillageSlotFlip('world-a:1', 26);

    const layout = getVillageLayoutsState().villages['world-a:1'];
    expect(hasCustomVillageLayout(layout)).toBe(true);
    expect(layout?.slots['26']).toEqual({
      top: 61.2,
      left: 62.8,
      flipped: true,
    });

    // Toggling flip off preserves custom position.
    toggleVillageSlotFlip('world-a:1', 26);
    expect(getVillageLayoutsState().villages['world-a:1']?.slots['26']).toEqual(
      {
        top: 61.2,
        left: 62.8,
      },
    );

    // Reset clears all slots while bumping updatedAt so reset syncs across devices.
    const beforeReset =
      getVillageLayoutsState().villages['world-a:1']?.updatedAt ?? 0;
    resetVillageLayout('world-a:1');
    const afterReset = getVillageLayoutsState().villages['world-a:1'];
    expect(hasCustomVillageLayout(afterReset)).toBe(false);
    expect(afterReset?.updatedAt).toBeGreaterThan(beforeReset);
  });

  it('merges concurrent edits across different villages and picks newest per village', () => {
    const local = parseVillageLayoutsState(
      JSON.stringify({
        version: 1,
        updatedAt: 200,
        villages: {
          'world-a:1': {
            updatedAt: 200,
            slots: { '26': { top: 61, left: 63, flipped: true } },
          },
          'world-a:2': {
            updatedAt: 100,
            slots: { '19': { flipped: true } },
          },
        },
      }),
    );

    const remote = parseVillageLayoutsState(
      JSON.stringify({
        version: 1,
        updatedAt: 250,
        villages: {
          'world-a:2': {
            updatedAt: 250,
            slots: {}, // Newer reset on another device
          },
          'world-a:3': {
            updatedAt: 180,
            slots: { '30': { top: 52, left: 26 } },
          },
        },
      }),
    );

    const merged = mergeVillageLayoutsStates(local, remote);
    expect(merged.villages['world-a:1']?.slots['26']).toEqual({
      top: 61,
      left: 63,
      flipped: true,
    });
    expect(merged.villages['world-a:2']?.slots).toEqual({});
    expect(merged.villages['world-a:3']?.slots['30']).toEqual({
      top: 52,
      left: 26,
    });
  });

  it('strips invalid or locked slots when parsing stored state', () => {
    const parsed = parseVillageLayoutsState(
      JSON.stringify({
        version: 1,
        updatedAt: 50,
        villages: {
          'world-a:1': {
            updatedAt: 50,
            slots: {
              '38': { top: 40, left: 50, flipped: true },
              '40': { flipped: true },
              '26': { top: 99, left: 99, flipped: true },
            },
          },
        },
      }),
    );

    expect(parsed.villages['world-a:1']?.slots['38']).toBeUndefined();
    expect(parsed.villages['world-a:1']?.slots['40']).toBeUndefined();
    expect(parsed.villages['world-a:1']?.slots['26']?.flipped).toBe(true);
    expect(parsed.villages['world-a:1']?.slots['26']?.top).toBeLessThanOrEqual(
      68,
    );
  });

  it('swaps horizontal flip state with buildings and preserves flips when moving Rally Point', () => {
    toggleVillageSlotFlip('world-a:1', 31);
    toggleVillageSlotFlip('world-a:1', 39);

    // Moving a flipped building from slot 31 to empty slot 29 moves flipped -> 29
    swapVillageSlotFlips('world-a:1', 31, 29);
    expect(
      getVillageLayoutsState().villages['world-a:1']?.slots['31'],
    ).toBeUndefined();
    expect(
      getVillageLayoutsState().villages['world-a:1']?.slots['29']?.flipped,
    ).toBe(true);

    // Moving Rally Point visually to slot 24 preserves existing flips on 29 and 39
    setRallyPointVisualSlot(
      'world-a:1',
      24,
      DEFAULT_VILLAGE_SLOT_POSITIONS[24]!,
    );
    const afterRallyMove = getVillageLayoutsState().villages['world-a:1'];
    expect(afterRallyMove?.slots['29']?.flipped).toBe(true);
    expect(afterRallyMove?.slots['39']).toEqual({
      ...DEFAULT_VILLAGE_SLOT_POSITIONS[24],
      flipped: true,
    });

    // Returning Rally Point home to 39 clears its coords while still preserving flips
    setRallyPointVisualSlot('world-a:1', 39, null);
    const afterReturn = getVillageLayoutsState().villages['world-a:1'];
    expect(afterReturn?.slots['29']?.flipped).toBe(true);
    expect(afterReturn?.slots['39']).toEqual({ flipped: true });
  });
});
