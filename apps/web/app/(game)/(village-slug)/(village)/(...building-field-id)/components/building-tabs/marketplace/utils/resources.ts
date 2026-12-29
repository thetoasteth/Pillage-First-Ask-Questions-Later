import type {
  Resource,
  Resources as ResourcesType,
} from '@pillage-first/types/models/resource';
import { calculateDistanceBetweenTiles } from '@pillage-first/utils/map';

export const resourceTypes = [
  'wood',
  'clay',
  'iron',
  'wheat',
] as const satisfies Resource[];

export const emptyResources: ResourcesType = {
  wood: 0,
  clay: 0,
  iron: 0,
  wheat: 0,
};

export const getTotalResources = (resources: ResourcesType) => {
  let totalResources = 0;

  for (const resource of resourceTypes) {
    totalResources += resources[resource];
  }

  return totalResources;
};

export const getResourceInputMax = ({
  availableResources,
  selectedResources,
  resource,
  totalCapacity,
}: {
  availableResources: ResourcesType;
  selectedResources: ResourcesType;
  resource: Resource;
  totalCapacity: number;
}) => {
  const selectedOtherResources =
    getTotalResources(selectedResources) - selectedResources[resource];
  const remainingCapacity = Math.max(0, totalCapacity - selectedOtherResources);

  return Math.min(availableResources[resource], remainingCapacity);
};

export const getEvenSplit = (
  availableResources: ResourcesType,
  totalCapacity: number,
): ResourcesType => {
  const allocation = { ...emptyResources };
  let remainingCapacity = totalCapacity;
  let activeResources: Resource[] = resourceTypes.filter(
    (resource) => availableResources[resource] > 0,
  );

  while (remainingCapacity > 0 && activeResources.length > 0) {
    // At the end, the last few units go out one at a time.
    const share = Math.max(
      1,
      Math.floor(remainingCapacity / activeResources.length),
    );

    for (const resource of activeResources) {
      const add = Math.min(
        share,
        remainingCapacity,
        availableResources[resource] - allocation[resource],
      );

      allocation[resource] += add;
      remainingCapacity -= add;
    }

    activeResources = activeResources.filter(
      (resource) => allocation[resource] < availableResources[resource],
    );
  }

  return allocation;
};

export const getLowerResources = (
  a: ResourcesType,
  b: ResourcesType,
): ResourcesType => ({
  wood: Math.min(a.wood, b.wood),
  clay: Math.min(a.clay, b.clay),
  iron: Math.min(a.iron, b.iron),
  wheat: Math.min(a.wheat, b.wheat),
});

export const clampResourceAmount = (value: string, maxAmount: number) => {
  if (value === '') {
    return 0;
  }

  const parsedValue = Number.parseInt(value, 10);

  if (Number.isNaN(parsedValue)) {
    return 0;
  }

  return Math.min(Math.max(parsedValue, 0), maxAmount);
};

export const getMerchantAmount = (
  resources: ResourcesType,
  merchantCapacity: number,
) => {
  return Math.ceil(getTotalResources(resources) / merchantCapacity);
};

export const getMerchantMovementDuration = ({
  originTileId,
  targetTileId,
  mapSize,
  merchantSpeed,
  serverSpeed,
}: {
  originTileId: number;
  targetTileId: number;
  mapSize: number;
  merchantSpeed: number;
  serverSpeed: number;
}) => {
  const distance = calculateDistanceBetweenTiles(
    originTileId,
    targetTileId,
    mapSize,
  );

  return (distance / (merchantSpeed * serverSpeed)) * 3_600_000;
};
