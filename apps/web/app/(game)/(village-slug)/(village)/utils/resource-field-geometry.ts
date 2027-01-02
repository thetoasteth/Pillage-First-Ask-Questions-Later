import type { BuildingId } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { ResourceFieldComposition } from '@pillage-first/types/models/resource-field-composition';
import { resolveCachedAssetUrl } from 'app/utils/pocket-asset-preloader';

export type ResourceFieldSlotPosition = {
  left: number;
  top: number;
};

type ResourceOverlayKind = 'wood' | 'clay' | 'iron' | 'wheat';

export const RESOURCE_OVERLAY_VARIABLE_SLOT_IDS = [1, 5, 10] as const;
type VariableSlotId = (typeof RESOURCE_OVERLAY_VARIABLE_SLOT_IDS)[number];

const RESOURCE_BUILDING_TO_OVERLAY_KIND: Partial<
  Record<BuildingId, ResourceOverlayKind>
> = {
  CLAY_PIT: 'clay',
  IRON_MINE: 'iron',
  WHEAT_FIELD: 'wheat',
  WOODCUTTER: 'wood',
};

const STANDARD_COMPOSITION_VARIABLE_SLOTS: Partial<
  Record<ResourceFieldComposition, Record<VariableSlotId, ResourceOverlayKind>>
> = {
  '3339': { 1: 'wheat', 5: 'wheat', 10: 'wheat' },
  '3447': { 1: 'wheat', 5: 'clay', 10: 'iron' },
  '3456': { 1: 'iron', 5: 'clay', 10: 'iron' },
  '3546': { 1: 'clay', 5: 'clay', 10: 'iron' },
  '4347': { 1: 'wood', 5: 'wheat', 10: 'iron' },
  '4356': { 1: 'wood', 5: 'iron', 10: 'iron' },
  '4437': { 1: 'wood', 5: 'clay', 10: 'wheat' },
  '4446': { 1: 'wood', 5: 'clay', 10: 'iron' },
  '4536': { 1: 'wood', 5: 'clay', 10: 'clay' },
  '5346': { 1: 'wood', 5: 'wood', 10: 'iron' },
  '5436': { 1: 'wood', 5: 'clay', 10: 'wood' },
};

const RESOURCE_OVERLAY_ASSET_PATHS = [
  '/illustrations/resources/standard-base.webp',
  '/illustrations/resources/cropper-15.webp',
  '/illustrations/resources/cropper-18.webp',
  '/illustrations/resources/slot-1-wood.webp',
  '/illustrations/resources/slot-1-clay.webp',
  '/illustrations/resources/slot-1-iron.webp',
  '/illustrations/resources/slot-1-wheat.webp',
  '/illustrations/resources/slot-5-wood.webp',
  '/illustrations/resources/slot-5-clay.webp',
  '/illustrations/resources/slot-5-iron.webp',
  '/illustrations/resources/slot-5-wheat.webp',
  '/illustrations/resources/slot-10-wood.webp',
  '/illustrations/resources/slot-10-clay.webp',
  '/illustrations/resources/slot-10-iron.webp',
  '/illustrations/resources/slot-10-wheat.webp',
] as const;

/** All transparent resource-terrain overlay paths (used for preload & test checks). */
export const getResourceOverlayAssetPaths = (): readonly string[] =>
  RESOURCE_OVERLAY_ASSET_PATHS;

// Measured visual centroids (% of the 16:10 valley canvas) so every level badge
// and clickable hitbox lands dead-center on its painted terrain patch.
const STANDARD_RESOURCE_POSITIONS: Readonly<
  Record<number, ResourceFieldSlotPosition>
> = {
  1: { left: 25.2, top: 21.5 },
  2: { left: 61.8, top: 73.0 },
  3: { left: 74.5, top: 21.5 },
  4: { left: 17.5, top: 35.5 },
  5: { left: 42.5, top: 32.0 },
  6: { left: 62.8, top: 30.5 },
  7: { left: 85.0, top: 29.5 },
  8: { left: 12.8, top: 50.9 },
  9: { left: 27.0, top: 51.2 },
  10: { left: 73.6, top: 42.0 },
  11: { left: 90.5, top: 48.5 },
  12: { left: 19.7, top: 66.6 },
  13: { left: 44.0, top: 73.6 },
  14: { left: 84.5, top: 72.5 },
  15: { left: 33.6, top: 79.4 },
  16: { left: 74.6, top: 58.8 },
  17: { left: 65.5, top: 86.5 },
  18: { left: 48.9, top: 88.6 },
};

// Slot 1 sits on an upper-left knoll where clay/iron/wheat/wood footprints
// center slightly differently; fine-tune per resource so the badge stays centered.
const STANDARD_SLOT_1_BY_BUILDING: Partial<
  Record<BuildingId, ResourceFieldSlotPosition>
> = {
  CLAY_PIT: { left: 27.8, top: 26.0 },
  IRON_MINE: { left: 24.8, top: 19.5 },
  WHEAT_FIELD: { left: 25.5, top: 24.2 },
  WOODCUTTER: { left: 25.2, top: 21.5 },
};

const CROPPER_15_RESOURCE_POSITIONS: Readonly<
  Record<number, ResourceFieldSlotPosition>
> = {
  1: { left: 25.5, top: 24.2 },
  2: { left: 61.8, top: 73.0 },
  3: { left: 74.5, top: 21.5 },
  4: { left: 17.5, top: 35.5 },
  5: { left: 41.5, top: 33.0 },
  6: { left: 62.5, top: 31.5 },
  7: { left: 84.5, top: 36.0 },
  8: { left: 12.8, top: 50.9 },
  9: { left: 27.0, top: 51.2 },
  10: { left: 73.4, top: 42.1 },
  11: { left: 88.8, top: 51.5 },
  12: { left: 19.7, top: 66.6 },
  13: { left: 44.0, top: 73.6 },
  14: { left: 83.7, top: 71.5 },
  15: { left: 33.6, top: 79.4 },
  16: { left: 74.6, top: 58.8 },
  17: { left: 66.0, top: 86.0 },
  18: { left: 48.5, top: 88.9 },
};

const CROPPER_18_RESOURCE_POSITIONS: Readonly<
  Record<number, ResourceFieldSlotPosition>
> = {
  1: { left: 25.5, top: 24.2 },
  2: { left: 61.8, top: 73.0 },
  3: { left: 72.0, top: 23.8 },
  4: { left: 19.0, top: 36.5 },
  5: { left: 41.5, top: 33.0 },
  6: { left: 62.5, top: 31.5 },
  7: { left: 84.5, top: 36.0 },
  8: { left: 12.8, top: 50.9 },
  9: { left: 27.0, top: 51.2 },
  10: { left: 73.4, top: 42.1 },
  11: { left: 88.8, top: 51.5 },
  12: { left: 19.7, top: 66.6 },
  13: { left: 44.0, top: 73.6 },
  14: { left: 83.7, top: 71.5 },
  15: { left: 33.6, top: 79.4 },
  16: { left: 74.7, top: 58.5 },
  17: { left: 66.0, top: 86.0 },
  18: { left: 48.5, top: 88.9 },
};

/**
 * Returns the ordered list of transparent WebP overlay URLs to layer above the
 * active tribe's valley backdrop for the given village resource composition.
 */
export const getResourceOverlayLayerUrls = (
  composition: ResourceFieldComposition,
  buildingFieldById?: ReadonlyMap<number, Pick<BuildingField, 'buildingId'>>,
): string[] => {
  if (composition === '11115') {
    return [resolveCachedAssetUrl('/illustrations/resources/cropper-15.webp')];
  }
  if (composition === '00018') {
    return [resolveCachedAssetUrl('/illustrations/resources/cropper-18.webp')];
  }

  const fallbackSlots = STANDARD_COMPOSITION_VARIABLE_SLOTS[composition];
  const urls: string[] = [
    resolveCachedAssetUrl('/illustrations/resources/standard-base.webp'),
  ];

  for (const slotId of RESOURCE_OVERLAY_VARIABLE_SLOT_IDS) {
    const fieldBuildingId = buildingFieldById?.get(slotId)?.buildingId;
    const kind =
      (fieldBuildingId && RESOURCE_BUILDING_TO_OVERLAY_KIND[fieldBuildingId]) ??
      fallbackSlots?.[slotId];
    if (kind) {
      urls.push(
        resolveCachedAssetUrl(
          `/illustrations/resources/slot-${slotId}-${kind}.webp`,
        ),
      );
    }
  }

  return urls;
};

/**
 * Returns the exact visual center (% left / % top) of a resource field slot
 * (`1..18`) for the active composition so badges and hitboxes align with the
 * painted terrain overlay.
 */
export const getResourceFieldPosition = (
  fieldId: number,
  composition: ResourceFieldComposition,
  buildingId?: BuildingId,
): ResourceFieldSlotPosition | null => {
  if (fieldId < 1 || fieldId > 18) {
    return null;
  }

  if (composition === '11115') {
    return CROPPER_15_RESOURCE_POSITIONS[fieldId] ?? null;
  }
  if (composition === '00018') {
    return CROPPER_18_RESOURCE_POSITIONS[fieldId] ?? null;
  }

  if (fieldId === 1 && buildingId) {
    const custom = STANDARD_SLOT_1_BY_BUILDING[buildingId];
    if (custom) {
      return custom;
    }
  }

  return STANDARD_RESOURCE_POSITIONS[fieldId] ?? null;
};
