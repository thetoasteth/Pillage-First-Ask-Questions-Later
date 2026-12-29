import type { Resources } from '@pillage-first/types/models/resource';
import {
  type ProjectScheduledBuildingUpgradesReadinessArgs,
  projectScheduledBuildingUpgradesReadiness,
  type ResourceDeparture,
  type ScheduledBuildingUpgradeReadiness,
} from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import type { ScheduledBuildingUpgrade } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';
import { emptyResources, getTotalResources, resourceTypes } from './resources';

export type QueueProjectionArgs = Omit<
  ProjectScheduledBuildingUpgradesReadinessArgs,
  'departures'
>;

type SendTrips = {
  // One-way travel time. Merchants come home before a repeat trip leaves.
  duration: number;
  repeatCount: number;
};

export type AffectedUpgrade = {
  missingResources: ScheduledBuildingUpgradeReadiness['missingResources'];
  startsAt: number;
  // Cancelled because an earlier level on the same field is.
  isFollowUp: boolean;
  upgrade: ScheduledBuildingUpgrade;
};

const getDepartures = (
  resources: Resources,
  { duration, repeatCount }: SendTrips,
  { baseTimestamp, now }: QueueProjectionArgs,
  isEveryTripCounted: boolean,
): ResourceDeparture[] => {
  const firstDeparture = Math.max(now, baseTimestamp);

  return Array.from({ length: repeatCount }, (_, trip) => ({
    leavesAt: firstDeparture + trip * 2 * duration,
    resources,
    isSkippedWhenUnaffordable: trip > 0 && !isEveryTripCounted,
  }));
};

const getReadyUpgradeIds = (projection: QueueProjectionArgs) => {
  const readyIds: number[] = [];

  for (const { id, status } of projectScheduledBuildingUpgradesReadiness(
    projection,
  ).values()) {
    if (status === 'ready') {
      readyIds.push(id);
    }
  }

  return readyIds;
};

// Upgrades that can be paid for now, but not after this send. Upgrades that
// already fall short are left out.
export const getAffectedUpgrades = (
  projection: QueueProjectionArgs,
  resources: Resources,
  trips: SendTrips,
): AffectedUpgrade[] => {
  if (getTotalResources(resources) === 0) {
    return [];
  }

  const readyIds = getReadyUpgradeIds(projection);

  if (readyIds.length === 0) {
    return [];
  }

  const readinessAfterSend = projectScheduledBuildingUpgradesReadiness({
    ...projection,
    departures: getDepartures(resources, trips, projection, false),
  });
  const affected: AffectedUpgrade[] = [];

  for (const upgrade of projection.scheduledUpgrades) {
    const readiness = readinessAfterSend.get(upgrade.id);

    if (
      readiness &&
      readiness.status !== 'ready' &&
      readyIds.includes(upgrade.id)
    ) {
      affected.push({
        isFollowUp: readiness.status === 'cancelled-by-earlier-upgrade',
        missingResources: readiness.missingResources,
        startsAt: readiness.startsAt,
        upgrade,
      });
    }
  }

  return affected.toSorted((a, b) => a.startsAt - b.startsAt);
};

// The most of each resource that can leave without cancelling an upgrade, or
// null when nothing in the queue needs protecting. While every upgrade stays
// affordable, resources don't affect each other, so each is searched alone.
// Every repeat trip is counted, so any smaller amount is safe too.
export const getSafeResources = (
  projection: QueueProjectionArgs,
  trips: SendTrips,
): Resources | null => {
  const readyIds = getReadyUpgradeIds(projection);

  if (readyIds.length === 0) {
    return null;
  }

  const isSafe = (resources: Resources) => {
    const readiness = projectScheduledBuildingUpgradesReadiness({
      ...projection,
      departures: getDepartures(resources, trips, projection, true),
    });

    return readyIds.every((id) => readiness.get(id)?.status === 'ready');
  };

  const safeResources = { ...emptyResources };

  for (const resource of resourceTypes) {
    let low = 0;
    let high = Math.ceil(
      resource === 'wheat'
        ? projection.granaryCapacity
        : projection.warehouseCapacity,
    );

    while (low < high) {
      const middle = Math.ceil((low + high) / 2);

      if (isSafe({ ...emptyResources, [resource]: middle })) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }

    safeResources[resource] = low;
  }

  return safeResources;
};
