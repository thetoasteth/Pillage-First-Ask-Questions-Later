import type { Building } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';

export type RearrangeBuildingField = {
  buildingFieldId: BuildingField['id'];
  buildingId: Building['id'] | null;
  sourceBuildingFieldId: BuildingField['id'] | null;
};

export const villageViewBuildingFieldIds = Array.from(
  { length: 22 },
  (_, index) => index + 19,
);

// Slots 19-37 are swappable; Main Building (38), Rally Point (39), and Wall (40) are locked in place.
const swappableBuildingFieldIds = new Set<BuildingField['id']>(
  villageViewBuildingFieldIds.slice(0, 19),
);

export const isSwappableBuildingField = (
  buildingFieldId: BuildingField['id'],
) => {
  return swappableBuildingFieldIds.has(buildingFieldId);
};
