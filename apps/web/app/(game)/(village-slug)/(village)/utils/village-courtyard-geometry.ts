export type VillageSlotPosition = {
  top: number;
  left: number;
};

export type VillagePlotFootprint = {
  fieldId: number;
  top: number;
  left: number;
};

/**
 * Default village courtyard coordinates (%) matching `building-field.module.scss`.
 * Organized as two concentric top-down circles around Main Building's plaza
 * (13 equally spaced outer slots + 7 equally spaced inner slots).
 */
export const DEFAULT_VILLAGE_SLOT_POSITIONS: Readonly<
  Record<number, VillageSlotPosition>
> = {
  19: { top: 43.1, left: 34.6 },
  20: { top: 27.2, left: 37.1 },
  21: { top: 24.8, left: 49.8 },
  22: { top: 27.2, left: 62.5 },
  23: { top: 33.9, left: 72.3 },
  24: { top: 43.3, left: 76.9 },
  25: { top: 53.2, left: 75.3 },
  26: { top: 61.5, left: 67.9 },
  27: { top: 66.2, left: 56.3 },
  28: { top: 66.2, left: 43.3 },
  29: { top: 61.5, left: 31.7 },
  30: { top: 53.2, left: 24.3 },
  31: { top: 43.3, left: 22.7 },
  32: { top: 33.9, left: 27.3 },
  33: { top: 35, left: 43 },
  34: { top: 53.3, left: 37.6 },
  35: { top: 57.8, left: 49.8 },
  36: { top: 53.3, left: 62 },
  37: { top: 35, left: 56.6 },
  38: { top: 43.3, left: 49.8 },
  39: { top: 43.1, left: 65 },
  40: { top: 72, left: 78.5 },
};

export const isMovableVillageFieldId = (fieldId: number): boolean =>
  fieldId >= 19 && fieldId <= 39 && fieldId !== 38;

const COURTYARD_CENTER_LEFT = 49.5;
const COURTYARD_CENTER_TOP = 45.0;
const COURTYARD_RADIUS_LEFT = 30.2;
const COURTYARD_RADIUS_TOP = 23.2;

// Scene aspect ratio is 16:10, so 1% height = 0.625cqw while 1% width = 1cqw.
const ASPECT_Y_TO_CQW = 0.625;

// Main Building (#38) centerpiece exclusion ellipse in cqw — aligned to its
// cobbled ground plaza so surrounding inner-ring buildings sit evenly around it.
const MAIN_BUILDING_CENTER_LEFT = 49.8;
const MAIN_BUILDING_CENTER_TOP = 45.8;
const MAIN_BUILDING_EXCLUSION_RX_CQW = 11.5;
const MAIN_BUILDING_EXCLUSION_RY_CQW = 6.4;

// Uniform full-building footprint clearance (in cqw) applied to BOTH occupied
// buildings and empty (+) plots so constructing any large building on an empty
// plot later will never overlap adjacent structures.
const PLOT_OVERLAP_RX_CQW = 7.4;
const PLOT_OVERLAP_RY_CQW = 5.2;

const roundTenth = (value: number): number => Math.round(value * 10) / 10;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Clamps a village plot position (`top%`, `left%`) strictly inside the
 * wall-safe courtyard across all 6 tribe backdrops:
 * 1. Outer courtyard ellipse clear of the perimeter wall and towers.
 * 2. Four diagonal corner keep-outs clear of the NW, NE, SW, and SE gatehouses
 *    (including the tall Egyptian SE pylon).
 */
export const clampToVillageCourtyard = (
  rawTop: number,
  rawLeft: number,
): VillageSlotPosition => {
  let top = Number.isFinite(rawTop) ? rawTop : COURTYARD_CENTER_TOP;
  let left = Number.isFinite(rawLeft) ? rawLeft : COURTYARD_CENTER_LEFT;

  // 1. Clamp to hard bounding box first.
  top = clamp(top, 22, 68);
  left = clamp(left, 19, 79);

  // 2. Project inside the main courtyard ellipse.
  const dx = (left - COURTYARD_CENTER_LEFT) / COURTYARD_RADIUS_LEFT;
  const dy = (top - COURTYARD_CENTER_TOP) / COURTYARD_RADIUS_TOP;
  const distSq = dx * dx + dy * dy;
  if (distSq > 1) {
    const scale = 1 / Math.sqrt(distSq);
    left = COURTYARD_CENTER_LEFT + dx * scale * COURTYARD_RADIUS_LEFT;
    top = COURTYARD_CENTER_TOP + dy * scale * COURTYARD_RADIUS_TOP;
  }

  // 3. Enforce four diagonal corner keep-outs for the gatehouses.
  // SE gatehouse & Egyptian pylon:
  //   left + top <= 129.6
  if (top > 50 && left > 60 && left + top > 129.6) {
    const excess = (left + top - 129.6) / 2;
    left -= excess;
    top -= excess;
  }
  // SW gatehouse:
  //   top - left <= 30.0
  if (top > 52 && left < 38 && top - left > 30.0) {
    const excess = (top - left - 30.0) / 2;
    top -= excess;
    left += excess;
  }
  // NE gatehouse (keeps #23=(35, 73) and #22=(24, 61.5) inside):
  //   left - top <= 42.2
  if (top < 36 && left > 62 && left - top > 42.2) {
    const excess = (left - top - 42.2) / 2;
    left -= excess;
    top += excess;
  }
  // NW gatehouse (keeps #32=(38, 24.5) and #20=(24, 37.5) inside):
  //   left + top >= 57.8
  if (top < 36 && left < 38 && left + top < 57.8) {
    const deficit = (57.8 - (left + top)) / 2;
    left += deficit;
    top += deficit;
  }

  return {
    top: roundTenth(clamp(top, 22, 68)),
    left: roundTenth(clamp(left, 19, 79)),
  };
};

/**
 * Returns true if placing a plot at `candidate` would overlap the Main Building
 * (#38) or any other courtyard plot (occupied or empty) in `otherPlots`.
 */
export const hasVillageSlotOverlap = (
  candidate: VillageSlotPosition,
  otherPlots: readonly VillagePlotFootprint[],
): boolean => {
  // Check Main Building centerpiece exclusion zone first.
  const mainDxCqw = candidate.left - MAIN_BUILDING_CENTER_LEFT;
  const mainDyCqw =
    (candidate.top - MAIN_BUILDING_CENTER_TOP) * ASPECT_Y_TO_CQW;
  if (
    (mainDxCqw / MAIN_BUILDING_EXCLUSION_RX_CQW) ** 2 +
      (mainDyCqw / MAIN_BUILDING_EXCLUSION_RY_CQW) ** 2 <
    1
  ) {
    return true;
  }

  for (const other of otherPlots) {
    const dxCqw = candidate.left - other.left;
    const dyCqw = (candidate.top - other.top) * ASPECT_Y_TO_CQW;
    const normDistSq =
      (dxCqw / PLOT_OVERLAP_RX_CQW) ** 2 + (dyCqw / PLOT_OVERLAP_RY_CQW) ** 2;
    if (normDistSq < 1) {
      return true;
    }
  }
  return false;
};

/**
 * Resolves a drop target to a valid, non-overlapping courtyard position.
 * - If the clamped target is already clear, returns it directly.
 * - If it grazes a neighbor's edge or Main Building's perimeter, searches nearby
 *   rings up to `maxNudgeCqw` to glide snugly into the closest valid gap.
 * - If dropped directly onto Main Building or another plot with no nearby gap,
 *   returns `null` so the caller snaps the plot back to its previous position.
 */
export const findNonOverlappingPosition = (
  desired: VillageSlotPosition,
  otherPlots: readonly VillagePlotFootprint[],
  maxNudgeCqw = 4.5,
): VillageSlotPosition | null => {
  const base = clampToVillageCourtyard(desired.top, desired.left);
  if (!hasVillageSlotOverlap(base, otherPlots)) {
    return base;
  }

  let best: VillageSlotPosition | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;
  const radii = [1, 2, 3, 4, maxNudgeCqw];
  const angleSteps = 16;

  for (const radius of radii) {
    if (radius > maxNudgeCqw) {
      continue;
    }
    for (let step = 0; step < angleSteps; step++) {
      const angle = (step / angleSteps) * Math.PI * 2;
      const tryLeft = base.left + Math.cos(angle) * radius;
      const tryTop = base.top + (Math.sin(angle) * radius) / ASPECT_Y_TO_CQW;
      const candidate = clampToVillageCourtyard(tryTop, tryLeft);
      if (hasVillageSlotOverlap(candidate, otherPlots)) {
        continue;
      }
      const dxCqw = candidate.left - base.left;
      const dyCqw = (candidate.top - base.top) * ASPECT_Y_TO_CQW;
      const distSq = dxCqw * dxCqw + dyCqw * dyCqw;
      if (distSq <= maxNudgeCqw * maxNudgeCqw && distSq < bestDistSq) {
        bestDistSq = distSq;
        best = candidate;
      }
    }
    if (best !== null) {
      return best;
    }
  }

  return best;
};
