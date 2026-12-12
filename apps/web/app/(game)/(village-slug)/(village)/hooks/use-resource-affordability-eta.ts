import { use } from 'react';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(village-slug)/providers/current-village-live-resources-context';
import { getCurrentTime } from 'app/(game)/utils/timer';

const MS_IN_HOUR = 60 * 60 * 1000;

export type ResourceAffordabilityEta =
  | { status: 'affordable' }
  | { status: 'needs-warehouse' }
  | { status: 'needs-granary' }
  | { status: 'needs-both-storages' }
  | { status: 'insufficient-production' }
  | { status: 'waiting'; endsAt: number };

export const useResourceAffordabilityEta = (
  requiredResources: number[],
): ResourceAffordabilityEta => {
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const {
    hourlyWoodProduction,
    hourlyClayProduction,
    hourlyIronProduction,
    hourlyWheatProduction,
    computedWarehouseCapacityEffect,
    computedGranaryCapacityEffect,
  } = use(CurrentVillageComputedEffectsContext);

  const warehouseCapacity = computedWarehouseCapacityEffect.total;
  const granaryCapacity = computedGranaryCapacityEffect.total;

  const needsWarehouse =
    requiredResources[0] > warehouseCapacity ||
    requiredResources[1] > warehouseCapacity ||
    requiredResources[2] > warehouseCapacity;
  const needsGranary = requiredResources[3] > granaryCapacity;

  if (needsWarehouse && needsGranary) {
    return { status: 'needs-both-storages' };
  }

  if (needsWarehouse) {
    return { status: 'needs-warehouse' };
  }

  if (needsGranary) {
    return { status: 'needs-granary' };
  }

  const currentResourceValues = [
    currentResources.wood,
    currentResources.clay,
    currentResources.iron,
    currentResources.wheat,
  ];
  const hourlyProduction = [
    hourlyWoodProduction,
    hourlyClayProduction,
    hourlyIronProduction,
    hourlyWheatProduction,
  ];

  let maxWaitMs = 0;
  let hasDeficit = false;

  for (let i = 0; i < 4; i += 1) {
    const deficit = requiredResources[i] - (currentResourceValues[i] ?? 0);

    if (deficit > 0) {
      hasDeficit = true;
      const ratePerHour = hourlyProduction[i];

      if (ratePerHour <= 0) {
        return { status: 'insufficient-production' };
      }

      const waitMs = (deficit / ratePerHour) * MS_IN_HOUR;
      if (waitMs > maxWaitMs) {
        maxWaitMs = waitMs;
      }
    }
  }

  if (!hasDeficit) {
    return { status: 'affordable' };
  }

  return {
    status: 'waiting',
    endsAt: getCurrentTime() + maxWaitMs,
  };
};
