import { useMutation, useQueryClient } from '@tanstack/react-query';
import { use } from 'react';
import type { Building } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { Village } from '@pillage-first/types/models/village';
import {
  DEFAULT_VILLAGE_SLOT_POSITIONS,
  type VillageSlotPosition,
} from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';
import type { VillageCustomLayout } from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import {
  currentVillageCacheKey,
  effectsCacheKey,
  eventsCacheKey,
  scheduledBuildingUpgradesCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { invalidateQueries } from 'app/utils/react-query';

// Scene is 16:10, so 1% height = 0.625 cqw while 1% width = 1 cqw.
const ASPECT_Y_TO_CQW = 0.625;
// Require the dragged building's center to approach within ~4.5 cqw of a slot's
// center before snapping so brushing past neighboring buildings never triggers
// premature swaps.
const DEFAULT_SNAP_RADIUS_CQW = 4.5;
const RALLY_POINT_FIELD_ID = 39;
const RALLY_POINT_MATCH_TOLERANCE_CQW = 2.5;

const CIRCLE_FIELD_IDS = [
  19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37,
  39,
] as const;

export type RearrangeBuildingFieldUpdate = {
  buildingFieldId: BuildingField['id'];
  buildingId: Building['id'] | null;
  sourceBuildingFieldId: BuildingField['id'] | null;
};

/**
 * Slots 19–37 are natively swappable in SQLite via `PATCH /villages/:id/building-fields`.
 */
export const isSwappableVillageFieldId = (fieldId: number): boolean =>
  fieldId >= 19 && fieldId <= 37;

/**
 * All 20 courtyard circle slots (19–37 plus Rally Point 39) can be dragged and
 * swapped on the Village map. Main Building (38) and Wall (40) stay anchored.
 */
export const isDraggableCircleFieldId = (fieldId: number): boolean =>
  (fieldId >= 19 && fieldId <= 37) || fieldId === RALLY_POINT_FIELD_ID;

/**
 * Resolves which circle slot (19–37 or default 39) Rally Point visually occupies
 * from the persisted village layout. Ignores legacy off-circle free-drag coords.
 */
export const getRallyPointVisualSlotId = (
  layout: VillageCustomLayout | null | undefined,
): number => {
  const saved = layout?.slots['39'];
  if (!saved || saved.top === undefined || saved.left === undefined) {
    return RALLY_POINT_FIELD_ID;
  }

  let bestId: number = RALLY_POINT_FIELD_ID;
  let bestDistSq =
    RALLY_POINT_MATCH_TOLERANCE_CQW * RALLY_POINT_MATCH_TOLERANCE_CQW;

  for (const candidateId of CIRCLE_FIELD_IDS) {
    const pos = DEFAULT_VILLAGE_SLOT_POSITIONS[candidateId];
    if (!pos) {
      continue;
    }
    const dxCqw = saved.left - pos.left;
    const dyCqw = (saved.top - pos.top) * ASPECT_Y_TO_CQW;
    const distSq = dxCqw * dxCqw + dyCqw * dyCqw;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      bestId = candidateId;
    }
  }

  return bestId;
};

/**
 * Self-inverse bijection mapping a SQLite `fieldId` to the circle slot position
 * it visually occupies when Rally Point (39) has been moved to `rallyPointVisualSlotId`.
 */
export const getEffectiveCircleSlotId = (
  fieldId: number,
  rallyPointVisualSlotId: number,
): number => {
  if (rallyPointVisualSlotId === RALLY_POINT_FIELD_ID) {
    return fieldId;
  }
  if (fieldId === RALLY_POINT_FIELD_ID) {
    return rallyPointVisualSlotId;
  }
  if (fieldId === rallyPointVisualSlotId) {
    return RALLY_POINT_FIELD_ID;
  }
  return fieldId;
};

export const getEffectiveSlotPosition = (
  fieldId: number,
  rallyPointVisualSlotId: number,
): VillageSlotPosition | undefined =>
  DEFAULT_VILLAGE_SLOT_POSITIONS[
    getEffectiveCircleSlotId(fieldId, rallyPointVisualSlotId)
  ];

/**
 * Finds the nearest swappable circle slot (19–37 or 39) to the given scene `%`
 * coordinates within `maxDistanceCqw`, excluding `excludeFieldId`.
 */
export const findNearestSwappableSlot = (
  leftPct: number,
  topPct: number,
  excludeFieldId?: number,
  maxDistanceCqw = DEFAULT_SNAP_RADIUS_CQW,
  rallyPointVisualSlotId = RALLY_POINT_FIELD_ID,
): number | null => {
  let nearestId: number | null = null;
  let nearestDistSq = maxDistanceCqw * maxDistanceCqw;

  for (const fieldId of CIRCLE_FIELD_IDS) {
    if (fieldId === excludeFieldId) {
      continue;
    }
    const slotPos = getEffectiveSlotPosition(fieldId, rallyPointVisualSlotId);
    if (!slotPos) {
      continue;
    }
    const dxCqw = leftPct - slotPos.left;
    const dyCqw = (topPct - slotPos.top) * ASPECT_Y_TO_CQW;
    const distSq = dxCqw * dxCqw + dyCqw * dyCqw;
    if (distSq <= nearestDistSq) {
      nearestDistSq = distSq;
      nearestId = fieldId;
    }
  }

  return nearestId;
};

/**
 * Builds the atomic 2-slot `PATCH /villages/:villageId/building-fields` payload
 * to move `sourceField` onto `targetFieldId` (empty) or swap it with `targetField`.
 */
export const buildSwapBuildingFieldsPayload = (
  sourceField: Pick<BuildingField, 'id' | 'buildingId'>,
  targetFieldId: number,
  targetField: Pick<BuildingField, 'id' | 'buildingId'> | null,
): RearrangeBuildingFieldUpdate[] => {
  if (
    sourceField.id === targetFieldId ||
    !isSwappableVillageFieldId(sourceField.id) ||
    !isSwappableVillageFieldId(targetFieldId)
  ) {
    return [];
  }

  return [
    {
      buildingFieldId: targetFieldId,
      buildingId: sourceField.buildingId,
      sourceBuildingFieldId: sourceField.id,
    },
    {
      buildingFieldId: sourceField.id,
      buildingId: targetField?.buildingId ?? null,
      sourceBuildingFieldId: targetField ? targetField.id : null,
    },
  ];
};

export type CircleSlotSwapPlan = {
  sqlUpdates: RearrangeBuildingFieldUpdate[];
  nextRallyPointVisualSlotId: number | null;
};

/**
 * Plans any circle-slot move or swap across slots 19–37 and Rally Point (39)
 * without altering SQLite's upstream slot-39 constraint for Rally Point.
 */
export const planCircleSlotSwap = (
  sourceFieldId: number,
  targetFieldId: number,
  buildingFieldById: ReadonlyMap<
    number,
    Pick<BuildingField, 'id' | 'buildingId'>
  >,
  rallyPointVisualSlotId: number,
): CircleSlotSwapPlan => {
  if (
    sourceFieldId === targetFieldId ||
    !isDraggableCircleFieldId(sourceFieldId) ||
    !isDraggableCircleFieldId(targetFieldId)
  ) {
    return { sqlUpdates: [], nextRallyPointVisualSlotId: null };
  }

  // Case 1: Standard swap between two SQLite-swappable slots (19–37).
  if (
    sourceFieldId !== RALLY_POINT_FIELD_ID &&
    targetFieldId !== RALLY_POINT_FIELD_ID
  ) {
    const sourceField = buildingFieldById.get(sourceFieldId) ?? null;
    const targetField = buildingFieldById.get(targetFieldId) ?? null;
    if (!sourceField && !targetField) {
      return { sqlUpdates: [], nextRallyPointVisualSlotId: null };
    }
    const sqlUpdates = sourceField
      ? buildSwapBuildingFieldsPayload(sourceField, targetFieldId, targetField)
      : buildSwapBuildingFieldsPayload(targetField!, sourceFieldId, null);
    return { sqlUpdates, nextRallyPointVisualSlotId: null };
  }

  // Case 2: Swapping Rally Point (39) with another circle slot `otherId` (19–37).
  const otherId =
    sourceFieldId === RALLY_POINT_FIELD_ID ? targetFieldId : sourceFieldId;
  const currentVisualSlot = rallyPointVisualSlotId;
  const otherVisualSlot = getEffectiveCircleSlotId(otherId, currentVisualSlot);

  // Moving Rally Point back onto visual spot 39 (currently holding SQLite slot P).
  if (otherVisualSlot === RALLY_POINT_FIELD_ID) {
    return { sqlUpdates: [], nextRallyPointVisualSlotId: RALLY_POINT_FIELD_ID };
  }

  // Rally Point is currently at visual spot 39 -> simply map 39 <-> otherVisualSlot.
  if (currentVisualSlot === RALLY_POINT_FIELD_ID) {
    return { sqlUpdates: [], nextRallyPointVisualSlotId: otherVisualSlot };
  }

  // Rally Point is at visual spot P (!== 39), moving to Q = otherVisualSlot (!== 39).
  // Swap SQLite slots P <-> Q so the building at visual spot 39 stays put while
  // the building at Q moves into P and Rally Point moves into Q.
  const fieldP = buildingFieldById.get(currentVisualSlot) ?? null;
  const fieldQ = buildingFieldById.get(otherVisualSlot) ?? null;
  let sqlUpdates: RearrangeBuildingFieldUpdate[] = [];
  if (fieldP) {
    sqlUpdates = buildSwapBuildingFieldsPayload(
      fieldP,
      otherVisualSlot,
      fieldQ,
    );
  } else if (fieldQ) {
    sqlUpdates = buildSwapBuildingFieldsPayload(
      fieldQ,
      currentVisualSlot,
      null,
    );
  }

  return {
    sqlUpdates,
    nextRallyPointVisualSlotId: otherVisualSlot,
  };
};

export const applyOptimisticBuildingSwap = (
  village: Village,
  updates: readonly RearrangeBuildingFieldUpdate[],
): Village => {
  if (updates.length === 0) {
    return village;
  }

  const updatedFieldIds = new Set(updates.map((u) => u.buildingFieldId));
  const previousById = new Map(
    village.buildingFields.map((field) => [field.id, field]),
  );

  const nextFields: BuildingField[] = village.buildingFields.filter(
    (field) => !updatedFieldIds.has(field.id),
  );

  for (const update of updates) {
    if (update.buildingId === null || update.sourceBuildingFieldId === null) {
      continue;
    }
    const source = previousById.get(update.sourceBuildingFieldId);
    if (!source) {
      continue;
    }
    nextFields.push({
      ...source,
      id: update.buildingFieldId,
      buildingId: update.buildingId,
    });
  }

  nextFields.sort((a, b) => a.id - b.id);

  return {
    ...village,
    buildingFields: nextFields,
  };
};

export const useRearrangeBuildingFields = () => {
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const queryClient = useQueryClient();

  const {
    mutate: rearrangeBuildingFields,
    isPending: isRearrangingBuildingFields,
  } = useMutation({
    mutationFn: async (updates: RearrangeBuildingFieldUpdate[]) => {
      const normalized = updates.filter((u) =>
        isSwappableVillageFieldId(u.buildingFieldId),
      );
      if (normalized.length === 0) {
        return;
      }

      await apiClient.patch('/villages/:villageId/building-fields', {
        path: {
          villageId: currentVillage.id,
        },
        body: normalized,
      });
    },
    onMutate: async (updates) => {
      const villageQueryKey = [currentVillageCacheKey, currentVillage.slug];
      await queryClient.cancelQueries({ queryKey: villageQueryKey });
      const previousVillage =
        queryClient.getQueryData<Village>(villageQueryKey);
      if (previousVillage) {
        queryClient.setQueryData<Village>(villageQueryKey, (old) =>
          old ? applyOptimisticBuildingSwap(old, updates) : old,
        );
      }
      return { previousVillage, villageQueryKey };
    },
    onError: (_error, _updates, onMutateResult) => {
      if (onMutateResult?.previousVillage) {
        queryClient.setQueryData(
          onMutateResult.villageQueryKey,
          onMutateResult.previousVillage,
        );
      }
    },
    onSettled: async (_data, _error, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [currentVillageCacheKey, currentVillage.slug],
        [eventsCacheKey, 'buildingLevelChange', currentVillage.id],
        [eventsCacheKey, 'buildingConstruction', currentVillage.id],
        [eventsCacheKey, 'buildingDestruction', currentVillage.id],
        [effectsCacheKey, currentVillage.tileId],
        [scheduledBuildingUpgradesCacheKey, currentVillage.id],
      ]);
    },
  });

  return {
    rearrangeBuildingFields,
    isRearrangingBuildingFields,
  };
};
