import { use, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
} from '@pillage-first/game-assets/utils/buildings';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { Resources } from '@pillage-first/types/models/resource';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { formatNumber } from '@pillage-first/utils/format';
import { calculateCurrentAmount } from '@pillage-first/utils/game/calculate-current-resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useComputedEffect } from 'app/(game)/(village-slug)/hooks/use-computed-effect';
import { useDeveloperSettings } from 'app/(game)/(village-slug)/hooks/use-developer-settings';
import type { ScheduledBuildingUpgrade } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { getCurrentTime } from 'app/(game)/utils/timer';
import { useIntl } from 'app/hooks/use-intl';

export type ScheduledBuildingUpgradeReadinessStatus =
  | 'ready'
  | 'missing-resources'
  | 'cancelled-by-earlier-upgrade';

export type ScheduledBuildingUpgradeReadiness = {
  id: ScheduledBuildingUpgrade['id'];
  status: ScheduledBuildingUpgradeReadinessStatus;
  startsAt: number;
  projectedResourcesAtStart: Resources;
  missingResources: [number, number, number, number];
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
  now: number;
  isFreeBuildingConstructionEnabled?: boolean;
  isInstantBuildingConstructionEnabled?: boolean;
};

type SimulatedResourceState = {
  wood: { amount: number; lastUpdatedAt: number };
  clay: { amount: number; lastUpdatedAt: number };
  iron: { amount: number; lastUpdatedAt: number };
  wheat: { amount: number; lastUpdatedAt: number };
};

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

const advanceResourcesTo = (
  state: SimulatedResourceState,
  timestamp: number,
  hourlyProduction: Resources,
  warehouseCapacity: number,
  granaryCapacity: number,
): {
  nextState: SimulatedResourceState;
  snapshot: Resources;
} => {
  const wood = calculateCurrentAmount({
    lastKnownResourceAmount: state.wood.amount,
    lastUpdatedAt: state.wood.lastUpdatedAt,
    hourlyProduction: hourlyProduction.wood,
    storageCapacity: warehouseCapacity,
    timestamp,
  });
  const clay = calculateCurrentAmount({
    lastKnownResourceAmount: state.clay.amount,
    lastUpdatedAt: state.clay.lastUpdatedAt,
    hourlyProduction: hourlyProduction.clay,
    storageCapacity: warehouseCapacity,
    timestamp,
  });
  const iron = calculateCurrentAmount({
    lastKnownResourceAmount: state.iron.amount,
    lastUpdatedAt: state.iron.lastUpdatedAt,
    hourlyProduction: hourlyProduction.iron,
    storageCapacity: warehouseCapacity,
    timestamp,
  });
  const wheat = calculateCurrentAmount({
    lastKnownResourceAmount: state.wheat.amount,
    lastUpdatedAt: state.wheat.lastUpdatedAt,
    hourlyProduction: hourlyProduction.wheat,
    storageCapacity: granaryCapacity,
    timestamp,
  });

  return {
    nextState: {
      wood: {
        amount: wood.currentAmount,
        lastUpdatedAt: wood.lastEffectiveUpdate,
      },
      clay: {
        amount: clay.currentAmount,
        lastUpdatedAt: clay.lastEffectiveUpdate,
      },
      iron: {
        amount: iron.currentAmount,
        lastUpdatedAt: iron.lastEffectiveUpdate,
      },
      wheat: {
        amount: wheat.currentAmount,
        lastUpdatedAt: wheat.lastEffectiveUpdate,
      },
    },
    snapshot: {
      wood: wood.currentAmount,
      clay: clay.currentAmount,
      iron: iron.currentAmount,
      wheat: wheat.currentAmount,
    },
  };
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

  let resourceState: SimulatedResourceState = {
    wood: { amount: baseResources.wood, lastUpdatedAt: baseTimestamp },
    clay: { amount: baseResources.clay, lastUpdatedAt: baseTimestamp },
    iron: { amount: baseResources.iron, lastUpdatedAt: baseTimestamp },
    wheat: { amount: baseResources.wheat, lastUpdatedAt: baseTimestamp },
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
    const { nextState, snapshot: projectedResourcesAtStart } =
      advanceResourcesTo(
        resourceState,
        startsAt,
        hourlyProduction,
        warehouseCapacity,
        granaryCapacity,
      );
    resourceState = nextState;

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

    const [woodCost, clayCost, ironCost, wheatCost] =
      calculateBuildingCostForLevel(upgrade.buildingId, upgrade.level);

    const missingResources: [number, number, number, number] =
      isFreeBuildingConstructionEnabled
        ? [0, 0, 0, 0]
        : [
            Math.max(0, woodCost - projectedResourcesAtStart.wood),
            Math.max(0, clayCost - projectedResourcesAtStart.clay),
            Math.max(0, ironCost - projectedResourcesAtStart.iron),
            Math.max(0, wheatCost - projectedResourcesAtStart.wheat),
          ];

    const hasMissingResources = missingResources.some((amount) => amount > 0);

    if (hasMissingResources) {
      cancelledFieldIds.add(upgrade.buildingFieldId);
      readinessById.set(upgrade.id, {
        id: upgrade.id,
        status: 'missing-resources',
        startsAt,
        projectedResourcesAtStart,
        missingResources,
      });
      continue;
    }

    if (!isFreeBuildingConstructionEnabled) {
      resourceState = {
        wood: {
          amount: Math.max(0, projectedResourcesAtStart.wood - woodCost),
          lastUpdatedAt: startsAt,
        },
        clay: {
          amount: Math.max(0, projectedResourcesAtStart.clay - clayCost),
          lastUpdatedAt: startsAt,
        },
        iron: {
          amount: Math.max(0, projectedResourcesAtStart.iron - ironCost),
          lastUpdatedAt: startsAt,
        },
        wheat: {
          amount: Math.max(0, projectedResourcesAtStart.wheat - wheatCost),
          lastUpdatedAt: startsAt,
        },
      };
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
    });
  }

  return readinessById;
};

export const useScheduledBuildingUpgradeReadiness = (
  scheduledUpgradesOverride?: ScheduledBuildingUpgrade[],
) => {
  const { t } = useTranslation();
  const intl = useIntl();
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

  const readinessById = useMemo(
    () =>
      projectScheduledBuildingUpgradesReadiness({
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
        now: getCurrentTime(),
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
      isFreeBuildingConstructionEnabled,
      isInstantBuildingConstructionEnabled,
    ],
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
      if (!readiness || readiness.status === 'ready') {
        return undefined;
      }

      if (readiness.status === 'cancelled-by-earlier-upgrade') {
        return t(
          'Will be cancelled if an earlier upgrade on this field does not have enough resources.',
        );
      }

      const [woodDiff, clayDiff, ironDiff, wheatDiff] =
        readiness.missingResources;
      const missingParts: string[] = [];

      if (woodDiff > 0) {
        missingParts.push(
          t('{{amount}} wood', { amount: formatNumber(woodDiff) }),
        );
      }

      if (clayDiff > 0) {
        missingParts.push(
          t('{{amount}} clay', { amount: formatNumber(clayDiff) }),
        );
      }

      if (ironDiff > 0) {
        missingParts.push(
          t('{{amount}} iron', { amount: formatNumber(ironDiff) }),
        );
      }

      if (wheatDiff > 0) {
        missingParts.push(
          t('{{amount}} wheat', { amount: formatNumber(wheatDiff) }),
        );
      }

      return t(
        'Not enough resources when this starts. Projected shortfall: {{resources}}.',
        {
          resources: intl.list.format(missingParts),
        },
      );
    },
    [intl, t],
  );

  return {
    readinessById,
    atRiskCount,
    getReadinessTooltip,
  };
};
