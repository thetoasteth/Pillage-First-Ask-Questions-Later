import { use, useCallback, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
} from '@pillage-first/game-assets/utils/buildings';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { Resources } from '@pillage-first/types/models/resource';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { calculateCurrentAmount } from '@pillage-first/utils/game/calculate-current-resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useComputedEffect } from 'app/(game)/(village-slug)/hooks/use-computed-effect';
import { useDeveloperSettings } from 'app/(game)/(village-slug)/hooks/use-developer-settings';
import {
  type IncomingDelivery,
  useIncomingDeliveries,
} from 'app/(game)/(village-slug)/hooks/use-incoming-deliveries';
import type { ScheduledBuildingUpgrade } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { useIntl } from 'app/hooks/use-intl';
import { formatDuration } from 'app/utils/time';

export type ScheduledBuildingUpgradeReadinessStatus =
  'ready' | 'missing-resources' | 'cancelled-by-earlier-upgrade';

export type ScheduledBuildingUpgradeReadiness = {
  id: ScheduledBuildingUpgrade['id'];
  status: ScheduledBuildingUpgradeReadinessStatus;
  startsAt: number;
  projectedResourcesAtStart: Resources;
  missingResources: [number, number, number, number];
  // Arrival of the last delivery this upgrade cannot start without.
  reliesOnDeliveryAt?: number;
  // First delivery of a missing resource that arrives after the slot opens.
  lateDelivery?: {
    resources: [number, number, number, number];
    lateBy: number;
  };
};

export type ActiveBuildingUpgradeSlot = {
  buildingFieldId: BuildingField['id'];
  endsAt: number;
};

export type ProjectScheduledBuildingUpgradesReadinessArgs = {
  activeUpgrades: ActiveBuildingUpgradeSlot[];
  scheduledUpgrades: ScheduledBuildingUpgrade[];
  tribe: Tribe;
  baseResources: Resources;
  baseTimestamp: number;
  hourlyProduction: Resources;
  warehouseCapacity: number;
  granaryCapacity: number;
  buildingDurationModifier: number;
  // Sorted by arrival.
  deliveries?: IncomingDelivery[];
  // Resources that would leave the village, sorted by departure.
  departures?: ResourceDeparture[];
  now: number;
  isFreeBuildingConstructionEnabled?: boolean;
  isInstantBuildingConstructionEnabled?: boolean;
};

export type ResourceDeparture = {
  leavesAt: number;
  resources: Resources;
  // Repeat trips stop at the first one the village cannot pay for.
  isSkippedWhenUnaffordable?: boolean;
};

type ResourceChange = {
  timestamp: number;
  resources: Resources;
};

type StorageSnapshot = Pick<
  ProjectScheduledBuildingUpgradesReadinessArgs,
  | 'baseResources'
  | 'baseTimestamp'
  | 'hourlyProduction'
  | 'warehouseCapacity'
  | 'granaryCapacity'
>;

const MINUTE_MS = 60_000;

type QueueLane = {
  availableAt: number;
  items: { upgrade: ScheduledBuildingUpgrade; orderIndex: number }[];
};

const isResourceField = (buildingFieldId: BuildingField['id']): boolean => {
  return buildingFieldId <= 18;
};

const getLatestActiveEnd = (
  activeUpgrades: ActiveBuildingUpgradeSlot[],
  now: number,
): number => {
  let latestEnd = now;

  for (const activeUpgrade of activeUpgrades) {
    if (activeUpgrade.endsAt > latestEnd) {
      latestEnd = activeUpgrade.endsAt;
    }
  }

  return latestEnd;
};

const projectResourcesAt = (
  {
    baseResources,
    baseTimestamp,
    hourlyProduction,
    warehouseCapacity,
    granaryCapacity,
  }: StorageSnapshot,
  changes: ResourceChange[],
  timestamp: number,
): Resources => {
  const projectResource = (resource: keyof Resources): number => {
    const storageCapacity =
      resource === 'wheat' ? granaryCapacity : warehouseCapacity;
    const production = hourlyProduction[resource];
    let amount = baseResources[resource];
    let lastUpdatedAt = baseTimestamp;

    const amountAt = (time: number) => {
      // Leaving out a delivery can put storage in debt. Consumption must not
      // reset that debt to zero.
      if (amount < 0 && production < 0) {
        return amount;
      }

      return calculateCurrentAmount({
        lastKnownResourceAmount: amount,
        lastUpdatedAt,
        hourlyProduction: production,
        storageCapacity,
        timestamp: time,
      }).currentAmount;
    };

    for (const change of changes) {
      amount = Math.min(
        storageCapacity,
        amountAt(change.timestamp) + change.resources[resource],
      );
      lastUpdatedAt = change.timestamp;
    }

    return amountAt(timestamp);
  };

  return {
    wood: projectResource('wood'),
    clay: projectResource('clay'),
    iron: projectResource('iron'),
    wheat: projectResource('wheat'),
  };
};

const getMissingResources = (
  [wood, clay, iron, wheat]: number[],
  available: Resources,
): [number, number, number, number] => [
  Math.max(0, wood - available.wood),
  Math.max(0, clay - available.clay),
  Math.max(0, iron - available.iron),
  Math.max(0, wheat - available.wheat),
];

const hasAny = (amounts: number[]) => amounts.some((amount) => amount > 0);

const getLateDelivery = (
  deliveries: IncomingDelivery[],
  missingResources: [number, number, number, number],
  startsAt: number,
): ScheduledBuildingUpgradeReadiness['lateDelivery'] => {
  const [wood, clay, iron, wheat] = missingResources;

  for (const { arrivesAt, resources } of deliveries) {
    if (arrivesAt < startsAt) {
      continue;
    }

    const missingResourcesDelivered: [number, number, number, number] = [
      wood > 0 ? resources.wood : 0,
      clay > 0 ? resources.clay : 0,
      iron > 0 ? resources.iron : 0,
      wheat > 0 ? resources.wheat : 0,
    ];

    if (hasAny(missingResourcesDelivered)) {
      return {
        resources: missingResourcesDelivered,
        lateBy: arrivesAt - startsAt,
      };
    }
  }

  return undefined;
};

const buildQueueLanes = (
  activeUpgrades: ActiveBuildingUpgradeSlot[],
  scheduledUpgrades: ScheduledBuildingUpgrade[],
  tribe: Tribe,
  now: number,
): QueueLane[] => {
  if (tribe !== 'romans') {
    return [
      {
        availableAt: getLatestActiveEnd(activeUpgrades, now),
        items: scheduledUpgrades.map((upgrade, orderIndex) => ({
          upgrade,
          orderIndex,
        })),
      },
    ];
  }

  const resourceActiveUpgrades: ActiveBuildingUpgradeSlot[] = [];
  const villageActiveUpgrades: ActiveBuildingUpgradeSlot[] = [];

  for (const activeUpgrade of activeUpgrades) {
    if (isResourceField(activeUpgrade.buildingFieldId)) {
      resourceActiveUpgrades.push(activeUpgrade);
    } else {
      villageActiveUpgrades.push(activeUpgrade);
    }
  }

  const resourceScheduledItems: QueueLane['items'] = [];
  const villageScheduledItems: QueueLane['items'] = [];

  for (const [orderIndex, upgrade] of scheduledUpgrades.entries()) {
    if (isResourceField(upgrade.buildingFieldId)) {
      resourceScheduledItems.push({ upgrade, orderIndex });
    } else {
      villageScheduledItems.push({ upgrade, orderIndex });
    }
  }

  return [
    {
      availableAt: getLatestActiveEnd(resourceActiveUpgrades, now),
      items: resourceScheduledItems,
    },
    {
      availableAt: getLatestActiveEnd(villageActiveUpgrades, now),
      items: villageScheduledItems,
    },
  ];
};

const getNextLane = (lanes: QueueLane[]): QueueLane | null => {
  let selectedLane: QueueLane | null = null;

  for (const lane of lanes) {
    if (lane.items.length === 0) {
      continue;
    }

    if (selectedLane === null) {
      selectedLane = lane;
      continue;
    }

    if (lane.availableAt < selectedLane.availableAt) {
      selectedLane = lane;
      continue;
    }

    if (
      lane.availableAt === selectedLane.availableAt &&
      lane.items[0].orderIndex < selectedLane.items[0].orderIndex
    ) {
      selectedLane = lane;
    }
  }

  return selectedLane;
};

export type ProjectConstructionQueueEndTimeArgs = Pick<
  ProjectScheduledBuildingUpgradesReadinessArgs,
  | 'activeUpgrades'
  | 'scheduledUpgrades'
  | 'tribe'
  | 'buildingDurationModifier'
  | 'now'
  | 'isInstantBuildingConstructionEnabled'
>;

export const projectConstructionQueueEndTime = ({
  activeUpgrades,
  scheduledUpgrades,
  tribe,
  buildingDurationModifier,
  now,
  isInstantBuildingConstructionEnabled = false,
}: ProjectConstructionQueueEndTimeArgs): number | null => {
  if (activeUpgrades.length === 0 && scheduledUpgrades.length === 0) {
    return null;
  }

  const lanes = buildQueueLanes(activeUpgrades, scheduledUpgrades, tribe, now);
  let latestEnd = now;

  for (const lane of lanes) {
    let laneEnd = lane.availableAt;

    for (const { upgrade } of lane.items) {
      const duration = isInstantBuildingConstructionEnabled
        ? 0
        : calculateBuildingDurationForLevel(upgrade.buildingId, upgrade.level) *
          buildingDurationModifier;
      laneEnd += duration;
    }

    if (laneEnd > latestEnd) {
      latestEnd = laneEnd;
    }
  }

  return latestEnd;
};

export const projectScheduledBuildingUpgradesReadiness = ({
  activeUpgrades,
  scheduledUpgrades,
  tribe,
  baseResources,
  baseTimestamp,
  hourlyProduction,
  warehouseCapacity,
  granaryCapacity,
  buildingDurationModifier,
  deliveries = [],
  departures = [],
  now,
  isFreeBuildingConstructionEnabled = false,
  isInstantBuildingConstructionEnabled = false,
}: ProjectScheduledBuildingUpgradesReadinessArgs): Map<
  ScheduledBuildingUpgrade['id'],
  ScheduledBuildingUpgradeReadiness
> => {
  const readinessById = new Map<
    ScheduledBuildingUpgrade['id'],
    ScheduledBuildingUpgradeReadiness
  >();

  if (scheduledUpgrades.length === 0) {
    return readinessById;
  }

  const lanes = buildQueueLanes(activeUpgrades, scheduledUpgrades, tribe, now);
  const cancelledFieldIds = new Set<BuildingField['id']>();

  const storage: StorageSnapshot = {
    baseResources,
    baseTimestamp,
    hourlyProduction,
    warehouseCapacity,
    granaryCapacity,
  };
  // Anything that arrived by the base timestamp is already in storage.
  const pendingDeliveries = deliveries.filter(
    ({ arrivesAt }) => arrivesAt > baseTimestamp,
  );
  // Upgrade costs and departures.
  const spending: ResourceChange[] = [];
  const pendingDepartures = [...departures];

  const projectWithDeliveries = (
    includedDeliveries: IncomingDelivery[],
    timestamp: number,
  ) =>
    projectResourcesAt(
      storage,
      [
        ...spending,
        ...includedDeliveries.map(({ arrivesAt, resources }) => ({
          timestamp: arrivesAt,
          resources,
        })),
      ].toSorted((a, b) => a.timestamp - b.timestamp),
      timestamp,
    );

  const sendDeparturesUntil = (timestamp: number) => {
    while (
      pendingDepartures.length > 0 &&
      pendingDepartures[0].leavesAt <= timestamp
    ) {
      const { leavesAt, resources, isSkippedWhenUnaffordable } =
        pendingDepartures.shift()!;
      const { wood, clay, iron, wheat } = resources;

      if (isSkippedWhenUnaffordable) {
        const available = projectWithDeliveries(
          pendingDeliveries.filter(({ arrivesAt }) => arrivesAt < leavesAt),
          leavesAt,
        );

        if (hasAny(getMissingResources([wood, clay, iron, wheat], available))) {
          pendingDepartures.length = 0;
          return;
        }
      }

      spending.push({
        timestamp: leavesAt,
        resources: { wood: -wood, clay: -clay, iron: -iron, wheat: -wheat },
      });
    }
  };

  while (true) {
    const lane = getNextLane(lanes);

    if (!lane) {
      break;
    }

    const nextItem = lane.items.shift();

    if (!nextItem) {
      continue;
    }

    const { upgrade } = nextItem;
    const startsAt = lane.availableAt;

    // Lanes are taken in order of start time, so nothing leaves out of turn.
    sendDeparturesUntil(startsAt);

    // An upgrade is cancelled if it cannot be paid for when its slot opens, so
    // later deliveries do not help.
    const timelyDeliveries = pendingDeliveries.filter(
      ({ arrivesAt }) => arrivesAt < startsAt,
    );
    const projectedResourcesAtStart = projectWithDeliveries(
      timelyDeliveries,
      startsAt,
    );

    if (cancelledFieldIds.has(upgrade.buildingFieldId)) {
      readinessById.set(upgrade.id, {
        id: upgrade.id,
        status: 'cancelled-by-earlier-upgrade',
        startsAt,
        projectedResourcesAtStart,
        missingResources: [0, 0, 0, 0],
      });
      continue;
    }

    const cost = isFreeBuildingConstructionEnabled
      ? [0, 0, 0, 0]
      : calculateBuildingCostForLevel(upgrade.buildingId, upgrade.level);
    const missingResources = getMissingResources(
      cost,
      projectedResourcesAtStart,
    );

    if (hasAny(missingResources)) {
      const lateDelivery = getLateDelivery(
        pendingDeliveries,
        missingResources,
        startsAt,
      );

      cancelledFieldIds.add(upgrade.buildingFieldId);
      readinessById.set(upgrade.id, {
        id: upgrade.id,
        status: 'missing-resources',
        startsAt,
        projectedResourcesAtStart,
        missingResources,
        ...(lateDelivery && { lateDelivery }),
      });
      continue;
    }

    const requiredDeliveryCount = timelyDeliveries.findIndex(
      (_, count) =>
        !hasAny(
          getMissingResources(
            cost,
            projectWithDeliveries(timelyDeliveries.slice(0, count), startsAt),
          ),
        ),
    );
    // No shorter list of deliveries is enough, so the last one is needed too.
    const lastRequiredDelivery =
      requiredDeliveryCount === -1
        ? timelyDeliveries.at(-1)
        : timelyDeliveries[requiredDeliveryCount - 1];

    if (!isFreeBuildingConstructionEnabled) {
      const [wood, clay, iron, wheat] = cost;
      spending.push({
        timestamp: startsAt,
        resources: { wood: -wood, clay: -clay, iron: -iron, wheat: -wheat },
      });
    }

    const duration = isInstantBuildingConstructionEnabled
      ? 0
      : calculateBuildingDurationForLevel(upgrade.buildingId, upgrade.level) *
        buildingDurationModifier;

    lane.availableAt = startsAt + duration;

    readinessById.set(upgrade.id, {
      id: upgrade.id,
      status: 'ready',
      startsAt,
      projectedResourcesAtStart,
      missingResources: [0, 0, 0, 0],
      ...(lastRequiredDelivery && {
        reliesOnDeliveryAt: lastRequiredDelivery.arrivesAt,
      }),
    });
  }

  return readinessById;
};

// Everything the projection needs about the current village's queue and storage.
export const useBuildingQueueProjectionInput = (
  scheduledUpgradesOverride?: ScheduledBuildingUpgrade[],
): Omit<
  ProjectScheduledBuildingUpgradesReadinessArgs,
  'departures' | 'now'
> => {
  const { currentVillage } = useCurrentVillage();
  const tribe = useTribe();
  const { buildingUpgradeEvents } = use(CurrentVillageBuildingQueueContext);
  const {
    hourlyWoodProduction,
    hourlyClayProduction,
    hourlyIronProduction,
    hourlyWheatProduction,
    computedWarehouseCapacityEffect,
    computedGranaryCapacityEffect,
  } = use(CurrentVillageComputedEffectsContext);
  const { total: buildingDurationModifier } =
    useComputedEffect('buildingDuration');
  const { developerSettings } = useDeveloperSettings();
  const deliveries = useIncomingDeliveries();

  const activeUpgrades = useMemo<ActiveBuildingUpgradeSlot[]>(() => {
    const active: ActiveBuildingUpgradeSlot[] = [];

    for (const event of buildingUpgradeEvents) {
      if (event.type !== 'scheduledBuildingUpgrade') {
        active.push({
          buildingFieldId: event.buildingFieldId,
          endsAt: event.startsAt + event.duration,
        });
      }
    }

    return active;
  }, [buildingUpgradeEvents]);

  const scheduledUpgrades = useMemo(() => {
    if (scheduledUpgradesOverride) {
      return scheduledUpgradesOverride;
    }

    return buildingUpgradeEvents.filter(
      (event): event is ScheduledBuildingUpgrade =>
        event.type === 'scheduledBuildingUpgrade',
    );
  }, [buildingUpgradeEvents, scheduledUpgradesOverride]);

  const { wood, clay, iron, wheat } = currentVillage.resources;
  const { lastUpdatedAt } = currentVillage;
  const warehouseCapacity = computedWarehouseCapacityEffect.total;
  const granaryCapacity = computedGranaryCapacityEffect.total;
  const {
    isFreeBuildingConstructionEnabled,
    isInstantBuildingConstructionEnabled,
  } = developerSettings;

  return useMemo(
    () => ({
      activeUpgrades,
      scheduledUpgrades,
      tribe,
      baseResources: { wood, clay, iron, wheat },
      baseTimestamp: lastUpdatedAt,
      hourlyProduction: {
        wood: hourlyWoodProduction,
        clay: hourlyClayProduction,
        iron: hourlyIronProduction,
        wheat: hourlyWheatProduction,
      },
      warehouseCapacity,
      granaryCapacity,
      buildingDurationModifier,
      deliveries,
      isFreeBuildingConstructionEnabled,
      isInstantBuildingConstructionEnabled,
    }),
    [
      activeUpgrades,
      scheduledUpgrades,
      tribe,
      wood,
      clay,
      iron,
      wheat,
      lastUpdatedAt,
      hourlyWoodProduction,
      hourlyClayProduction,
      hourlyIronProduction,
      hourlyWheatProduction,
      warehouseCapacity,
      granaryCapacity,
      buildingDurationModifier,
      deliveries,
      isFreeBuildingConstructionEnabled,
      isInstantBuildingConstructionEnabled,
    ],
  );
};

export const useScheduledBuildingUpgradeReadiness = (
  scheduledUpgradesOverride?: ScheduledBuildingUpgrade[],
) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { formatNumber } = intl;
  const projectionInput = useBuildingQueueProjectionInput(
    scheduledUpgradesOverride,
  );
  // Tooltips count down in minutes, so the queue does not re-render each second.
  // Rounded up here so that rounding the time left does not add a minute.
  const currentMinute = useSyncExternalStore(subscribeToTimer, () =>
    Math.ceil(getCurrentTime() / MINUTE_MS),
  );

  const readinessById = useMemo(
    () =>
      projectScheduledBuildingUpgradesReadiness({
        ...projectionInput,
        now: getCurrentTime(),
      }),
    [projectionInput],
  );

  const queueEndsAt = useMemo(
    () =>
      projectConstructionQueueEndTime({
        ...projectionInput,
        now: getCurrentTime(),
      }),
    [projectionInput],
  );

  const atRiskCount = useMemo(() => {
    let count = 0;

    for (const entry of readinessById.values()) {
      if (entry.status !== 'ready') {
        count += 1;
      }
    }

    return count;
  }, [readinessById]);

  const getReadinessTooltip = useCallback(
    (readiness?: ScheduledBuildingUpgradeReadiness): string | undefined => {
      const formatMinutes = (milliseconds: number) =>
        formatDuration(
          Math.max(1, Math.ceil(milliseconds / MINUTE_MS)) * MINUTE_MS,
          intl,
          { omitZeroSeconds: true },
        );

      const formatResources = ([
        woodAmount,
        clayAmount,
        ironAmount,
        wheatAmount,
      ]: [number, number, number, number]) => {
        const parts: string[] = [];

        if (woodAmount > 0) {
          parts.push(
            t('{{amount}} wood', { amount: formatNumber(woodAmount) }),
          );
        }

        if (clayAmount > 0) {
          parts.push(
            t('{{amount}} clay', { amount: formatNumber(clayAmount) }),
          );
        }

        if (ironAmount > 0) {
          parts.push(
            t('{{amount}} iron', { amount: formatNumber(ironAmount) }),
          );
        }

        if (wheatAmount > 0) {
          parts.push(
            t('{{amount}} wheat', { amount: formatNumber(wheatAmount) }),
          );
        }

        return intl.list.format(parts);
      };

      if (!readiness) {
        return undefined;
      }

      if (readiness.status === 'ready') {
        return readiness.reliesOnDeliveryAt === undefined
          ? undefined
          : t('Relies on a delivery arriving in {{time}}.', {
              time: formatMinutes(
                readiness.reliesOnDeliveryAt - currentMinute * MINUTE_MS,
              ),
            });
      }

      if (readiness.status === 'cancelled-by-earlier-upgrade') {
        return t(
          'Will be cancelled if an earlier upgrade on this field does not have enough resources.',
        );
      }

      const shortfall = t(
        'Not enough resources when this starts. Projected shortfall: {{resources}}.',
        { resources: formatResources(readiness.missingResources) },
      );

      if (!readiness.lateDelivery) {
        return shortfall;
      }

      const { resources, lateBy } = readiness.lateDelivery;

      return `${shortfall} ${t(
        'A delivery of {{resources}} arrives {{time}} too late.',
        { resources: formatResources(resources), time: formatMinutes(lateBy) },
      )}`;
    },
    [currentMinute, formatNumber, intl, t],
  );

  return {
    readinessById,
    atRiskCount,
    getReadinessTooltip,
    queueEndsAt,
  };
};
