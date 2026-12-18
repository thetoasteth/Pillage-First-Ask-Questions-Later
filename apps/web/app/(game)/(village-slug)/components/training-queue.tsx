import { useClickOutside } from '@mantine/hooks';
import { clsx } from 'clsx';
import { Suspense, use, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GiCrossedSwords } from 'react-icons/gi';
import {
  LuChevronDown,
  LuChevronUp,
  LuClock,
  LuLock,
  LuLockOpen,
} from 'react-icons/lu';
import { Link, useMatch } from 'react-router';
import type { Building } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import type { Unit } from '@pillage-first/types/models/unit';
import { formatNumber } from '@pillage-first/utils/format';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useHudPanelLock } from 'app/(game)/(village-slug)/hooks/use-hud-panel-lock';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';

const TRAINING_QUEUE_LOCK_STORAGE_KEY = 'pillage-first:training-queue-locked';

const idleButtonClassName =
  'flex size-12 cursor-pointer items-center justify-center rounded-sm border bg-card transition-colors hover:bg-accent hover:text-foreground';

const TRAINING_BUILDING_ORDER: readonly Building['id'][] = [
  'BARRACKS',
  'GREAT_BARRACKS',
  'STABLE',
  'GREAT_STABLE',
  'WORKSHOP',
  'RESIDENCE',
  'COMMAND_CENTER',
  'HOSPITAL',
  'ASCLEPEION',
];

const HEALING_BUILDING_IDS = new Set<Building['id']>([
  'HOSPITAL',
  'ASCLEPEION',
]);

const RESIDENCE_TRAINING_BUILDING_IDS = new Set<Building['id']>([
  'RESIDENCE',
  'COMMAND_CENTER',
]);

export type TroopTrainingBatch = {
  batchId: string;
  buildingId: Building['id'];
  unitId: Unit['id'];
  count: number;
  startsAt: number;
  nextUnitEndsAt: number;
  endsAt: number;
  isActiveInBuilding: boolean;
};

export const groupTroopTrainingBatches = (
  events: GameEvent<'troopTraining'>[],
): TroopTrainingBatch[] => {
  const eventsByBatchId = new Map<string, GameEvent<'troopTraining'>[]>();

  for (const event of events) {
    const existing = eventsByBatchId.get(event.batchId);
    if (existing) {
      existing.push(event);
    } else {
      eventsByBatchId.set(event.batchId, [event]);
    }
  }

  const rawBatches: Omit<TroopTrainingBatch, 'isActiveInBuilding'>[] = [];

  for (const [batchId, batchEvents] of eventsByBatchId) {
    const [firstEvent] = batchEvents;
    let earliestStartsAt = firstEvent.startsAt;
    let earliestNextUnitEndsAt = firstEvent.startsAt + firstEvent.duration;
    let latestEndsAt = earliestNextUnitEndsAt;

    for (const event of batchEvents) {
      const eventEndsAt = event.startsAt + event.duration;
      if (event.startsAt < earliestStartsAt) {
        earliestStartsAt = event.startsAt;
      }
      if (eventEndsAt < earliestNextUnitEndsAt) {
        earliestNextUnitEndsAt = eventEndsAt;
      }
      if (eventEndsAt > latestEndsAt) {
        latestEndsAt = eventEndsAt;
      }
    }

    rawBatches.push({
      batchId,
      buildingId: firstEvent.buildingId,
      unitId: firstEvent.unitId,
      count: batchEvents.length,
      startsAt: earliestStartsAt,
      nextUnitEndsAt: earliestNextUnitEndsAt,
      endsAt: latestEndsAt,
    });
  }

  const earliestBatchIdByBuilding = new Map<Building['id'], string>();
  const earliestEndsAtByBuilding = new Map<Building['id'], number>();

  for (const batch of rawBatches) {
    const currentEarliest = earliestEndsAtByBuilding.get(batch.buildingId);
    if (
      currentEarliest === undefined ||
      batch.nextUnitEndsAt < currentEarliest
    ) {
      earliestEndsAtByBuilding.set(batch.buildingId, batch.nextUnitEndsAt);
      earliestBatchIdByBuilding.set(batch.buildingId, batch.batchId);
    }
  }

  const batches: TroopTrainingBatch[] = rawBatches.map((batch) => ({
    ...batch,
    isActiveInBuilding:
      earliestBatchIdByBuilding.get(batch.buildingId) === batch.batchId,
  }));

  batches.sort((left, right) => {
    if (left.isActiveInBuilding !== right.isActiveInBuilding) {
      return left.isActiveInBuilding ? -1 : 1;
    }

    if (left.nextUnitEndsAt !== right.nextUnitEndsAt) {
      return left.nextUnitEndsAt - right.nextUnitEndsAt;
    }

    return left.endsAt - right.endsAt;
  });

  return batches;
};

export type SmithyUnitImprovementItem = {
  id: number;
  unitId: Unit['id'];
  level: number;
  startsAt: number;
  endsAt: number;
};

export const normalizeSmithyUnitImprovements = (
  events: GameEvent<'unitImprovement'>[],
  villageId: number,
): SmithyUnitImprovementItem[] => {
  return events
    .filter((event) => event.villageId === villageId)
    .map((event) => ({
      id: event.id,
      unitId: event.unitId,
      level: event.level,
      startsAt: event.startsAt,
      endsAt: event.startsAt + event.duration,
    }))
    .sort((left, right) => {
      if (left.endsAt !== right.endsAt) {
        return left.endsAt - right.endsAt;
      }

      if (left.level !== right.level) {
        return left.level - right.level;
      }

      return left.id - right.id;
    });
};

const getTrainingBuildingLink = (
  buildingField: BuildingField | undefined,
): string | undefined => {
  if (!buildingField || buildingField.level < 1) {
    return undefined;
  }

  const tab = HEALING_BUILDING_IDS.has(buildingField.buildingId)
    ? 'heal'
    : 'train';

  return `village/${buildingField.id}?tab=${tab}`;
};

const getSmithyImprovementLink = (
  buildingField: BuildingField | undefined,
): string | undefined => {
  if (!buildingField || buildingField.level < 1) {
    return undefined;
  }

  return `village/${buildingField.id}?tab=unit-improvement`;
};

const getBuiltTrainingBuildings = (
  buildingFields: BuildingField[],
): BuildingField[] => {
  const fieldByBuildingId = new Map<Building['id'], BuildingField>();

  for (const field of buildingFields) {
    const minLevel = RESIDENCE_TRAINING_BUILDING_IDS.has(field.buildingId)
      ? 10
      : 1;
    if (field.level >= minLevel && !fieldByBuildingId.has(field.buildingId)) {
      fieldByBuildingId.set(field.buildingId, field);
    }
  }

  const orderedFields: BuildingField[] = [];
  for (const buildingId of TRAINING_BUILDING_ORDER) {
    const field = fieldByBuildingId.get(buildingId);
    if (field) {
      orderedFields.push(field);
    }
  }

  return orderedFields;
};

type TrainingQueueBatchCardProps = {
  batch: TroopTrainingBatch;
  href?: string;
  isNested?: boolean;
  onNavigate?: () => void;
};

const TrainingQueueBatchCard = ({
  batch,
  href,
  isNested = false,
  onNavigate,
}: TrainingQueueBatchCardProps) => {
  const { t } = useTranslation();

  const content = (
    <div
      className={clsx(
        'relative flex items-center gap-2 overflow-hidden border border-border bg-card/95 backdrop-blur-md px-2.5 py-1.5 shadow-md transition-[background-color,border-color,color] non-selectable',
        isNested ? 'rounded-sm' : 'rounded-l-lg border-r-0',
        href && 'hover:bg-accent',
      )}
    >
      <Icon
        className="size-6 shrink-0 lg:size-7"
        shouldShowTooltip={false}
        type={unitIdToUnitIconMapper(batch.unitId)}
      />

      <div className="flex min-w-0 flex-1 flex-col border-l border-border pl-2 transition-colors">
        <div className="flex items-center gap-1.5">
          {!batch.isActiveInBuilding && (
            <LuClock
              aria-label={t('Queued training')}
              className="shrink-0 text-xs text-muted-foreground"
            />
          )}
          <span className="truncate text-sm font-semibold tabular-nums text-foreground">
            {formatNumber(batch.count)}{' '}
            {t(`UNITS.${batch.unitId}.NAME`, { count: batch.count })}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            ({t(`BUILDINGS.${batch.buildingId}.NAME`)})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {batch.isActiveInBuilding && batch.count > 1 ? (
            <>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span>{t('Next in')}:</span>
                <Countdown
                  className="font-medium text-foreground"
                  endsAt={batch.nextUnitEndsAt}
                />
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span>{t('Total')}:</span>
                <Countdown endsAt={batch.endsAt} />
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span>{t('Time left')}:</span>
              <Countdown
                className="font-medium text-foreground"
                endsAt={batch.endsAt}
              />
            </span>
          )}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        onClick={onNavigate}
        to={href}
      >
        {content}
      </Link>
    );
  }

  return content;
};

type SmithyImprovementCardProps = {
  improvement: SmithyUnitImprovementItem;
  href?: string;
  isNested?: boolean;
  onNavigate?: () => void;
};

const SmithyImprovementCard = ({
  improvement,
  href,
  isNested = false,
  onNavigate,
}: SmithyImprovementCardProps) => {
  const { t } = useTranslation();
  const unitName = t(`UNITS.${improvement.unitId}.NAME`, { count: 1 });

  const content = (
    <div
      className={clsx(
        'relative flex items-center gap-2 overflow-hidden border border-border bg-card/95 backdrop-blur-md px-2.5 py-1.5 shadow-md transition-[background-color,border-color,color] non-selectable',
        isNested ? 'rounded-sm' : 'rounded-l-lg border-r-0',
        href && 'hover:bg-accent',
      )}
    >
      <Icon
        className="size-6 shrink-0 lg:size-7"
        shouldShowTooltip={false}
        subIcon="positiveChange"
        type={unitIdToUnitIconMapper(improvement.unitId)}
      />

      <div className="flex min-w-0 flex-1 flex-col border-l border-border pl-2 transition-colors">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-foreground">
            {unitName}
          </span>
          <span className="shrink-0 text-xs font-medium tabular-nums text-foreground">
            ({improvement.level - 1} &rarr; {improvement.level})
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            ({t('BUILDINGS.SMITHY.NAME')})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span>{t('Time left')}:</span>
            <Countdown
              className="font-medium text-foreground"
              endsAt={improvement.endsAt}
            />
          </span>
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        onClick={onNavigate}
        to={href}
      >
        {content}
      </Link>
    );
  }

  return content;
};

type CompactTrainingSlotProps = {
  batch: TroopTrainingBatch;
  isSelected: boolean;
  onClick: () => void;
};

const CompactTrainingSlot = ({
  batch,
  isSelected,
  onClick,
}: CompactTrainingSlotProps) => {
  const { t } = useTranslation();

  return (
    <button
      aria-label={t(`UNITS.${batch.unitId}.NAME`, { count: batch.count })}
      aria-pressed={isSelected}
      className={clsx(
        'relative flex h-12 min-w-12 cursor-pointer flex-col overflow-hidden rounded-sm border bg-card transition-[background-color,border-color,color] non-selectable hover:bg-accent',
        isSelected ? 'border-primary/70' : 'border-border',
      )}
      onClick={onClick}
      type="button"
    >
      <span className="flex flex-1 items-center justify-center px-1.5">
        <Icon
          className="size-5"
          shouldShowTooltip={false}
          type={unitIdToUnitIconMapper(batch.unitId)}
        />
      </span>
      <Countdown
        className="w-full border-t border-border bg-background px-1 py-0.5 text-center text-2xs leading-none transition-colors"
        endsAt={batch.nextUnitEndsAt}
      />
    </button>
  );
};

type CompactSmithySlotProps = {
  improvement: SmithyUnitImprovementItem;
  isSelected: boolean;
  onClick: () => void;
};

const CompactSmithySlot = ({
  improvement,
  isSelected,
  onClick,
}: CompactSmithySlotProps) => {
  const { t } = useTranslation();
  const unitName = t(`UNITS.${improvement.unitId}.NAME`, { count: 1 });

  return (
    <button
      aria-label={t('{{unitName}} level {{level}} ({{building}})', {
        unitName,
        level: improvement.level,
        building: t('BUILDINGS.SMITHY.NAME'),
      })}
      aria-pressed={isSelected}
      className={clsx(
        'relative flex h-12 min-w-12 cursor-pointer flex-col overflow-hidden rounded-sm border bg-card transition-[background-color,border-color,color] non-selectable hover:bg-accent',
        isSelected ? 'border-primary/70' : 'border-border',
      )}
      onClick={onClick}
      type="button"
    >
      <span className="flex flex-1 items-center justify-center px-1.5">
        <Icon
          className="size-5"
          shouldShowTooltip={false}
          subIcon="positiveChange"
          type={unitIdToUnitIconMapper(improvement.unitId)}
        />
      </span>
      <Countdown
        className="w-full border-t border-border bg-background px-1 py-0.5 text-center text-2xs leading-none transition-colors"
        endsAt={improvement.endsAt}
      />
    </button>
  );
};

type SelectedDockItem =
  | { kind: 'training'; batchId: string }
  | { kind: 'smithy'; improvementId: number };

type TrainingQueueContentProps = {
  isExtended: boolean;
  isLocked: boolean;
  onClose: () => void;
  onToggle: () => void;
  onToggleLock: () => void;
};

const TrainingQueueContent = ({
  isExtended,
  isLocked,
  onClose,
  onToggle,
  onToggleLock,
}: TrainingQueueContentProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: trainingEvents } = useEventsByType('troopTraining');
  const { eventsByType: unitImprovementEvents } =
    useEventsByType('unitImprovement');
  const { areMobileDetailsVisible } = use(GameLayoutContext);
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const [selectedDockItem, setSelectedDockItem] =
    useState<SelectedDockItem | null>(null);

  const batches = useMemo(
    () => groupTroopTrainingBatches(trainingEvents),
    [trainingEvents],
  );

  const smithyImprovements = useMemo(
    () =>
      normalizeSmithyUnitImprovements(unitImprovementEvents, currentVillage.id),
    [unitImprovementEvents, currentVillage.id],
  );

  const builtTrainingBuildings = useMemo(
    () => getBuiltTrainingBuildings(currentVillage.buildingFields),
    [currentVillage.buildingFields],
  );

  const buildingFieldByBuildingId = useMemo(() => {
    const map = new Map<Building['id'], BuildingField>();
    for (const field of currentVillage.buildingFields) {
      if (!map.has(field.buildingId)) {
        map.set(field.buildingId, field);
      }
    }
    return map;
  }, [currentVillage.buildingFields]);

  let totalUnitsInTraining = 0;
  for (const batch of batches) {
    totalUnitsInTraining += batch.count;
  }

  const hasActiveActivity = batches.length > 0 || smithyImprovements.length > 0;
  const dockBadgeCount =
    totalUnitsInTraining > 0 ? totalUnitsInTraining : smithyImprovements.length;

  const [soonestBatch] = batches;
  const [soonestSmithyImprovement] = smithyImprovements;
  const selectedBatch =
    selectedDockItem?.kind === 'training'
      ? batches.find((batch) => batch.batchId === selectedDockItem.batchId)
      : undefined;
  const selectedSmithyImprovement =
    selectedDockItem?.kind === 'smithy'
      ? smithyImprovements.find(
          (improvement) => improvement.id === selectedDockItem.improvementId,
        )
      : undefined;

  const smithyHref = getSmithyImprovementLink(
    buildingFieldByBuildingId.get('SMITHY'),
  );

  const containerRef = useClickOutside<HTMLElement>(() => {
    if (!isLocked) {
      onClose();
    }

    setSelectedDockItem(null);
  });

  if (!hasActiveActivity && builtTrainingBuildings.length === 0) {
    return null;
  }

  // Keep mobile clean when nothing is actively training or improving.
  if (!isWiderThanLg && !hasActiveActivity && !isExtended) {
    return null;
  }

  const handleNavigate = () => {
    if (!isLocked) {
      onClose();
    }
    setSelectedDockItem(null);
  };

  const isDismissibleOpen =
    (isExtended && !isLocked) ||
    (!isExtended && Boolean(selectedBatch || selectedSmithyImprovement));

  return (
    <aside
      className={clsx(
        areMobileDetailsVisible ? 'top-44' : 'top-36',
        'fixed right-safe z-20 flex max-w-[calc(100vw-var(--twsa-inset-left)-var(--twsa-inset-right)-1rem)] flex-col items-end gap-1 transition-[top,color,right] ease-out lg:top-40',
      )}
      data-dismissible-hud-open={isDismissibleOpen ? 'true' : undefined}
      ref={containerRef}
    >
      <ul className="flex max-w-full items-stretch gap-1 rounded-l-lg border border-r-0 border-border bg-card/95 backdrop-blur-md p-1 shadow-md transition-[background-color,border-color,color]">
        <li className="flex shrink-0">
          <button
            aria-expanded={isExtended}
            aria-label={
              isExtended
                ? t('Close training queue')
                : t('Expand training queue')
            }
            className="flex h-12 min-w-10 flex-col items-center justify-center gap-0.5 rounded-sm border border-border bg-muted px-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            onClick={() => {
              setSelectedDockItem(null);
              onToggle();
            }}
            type="button"
          >
            {isExtended ? (
              <LuChevronUp className="size-5" />
            ) : (
              <LuChevronDown className="size-5" />
            )}
            <span className="text-center text-xs font-semibold tabular-nums leading-none">
              {formatNumber(dockBadgeCount)}
            </span>
          </button>
        </li>

        {soonestBatch || soonestSmithyImprovement ? (
          <>
            {soonestBatch && (
              <li className="flex shrink-0">
                <CompactTrainingSlot
                  batch={soonestBatch}
                  isSelected={
                    isExtended ||
                    (selectedDockItem?.kind === 'training' &&
                      selectedDockItem.batchId === soonestBatch.batchId)
                  }
                  onClick={() => {
                    if (isExtended) {
                      onClose();
                      return;
                    }
                    setSelectedDockItem((current) =>
                      current?.kind === 'training' &&
                      current.batchId === soonestBatch.batchId
                        ? null
                        : { kind: 'training', batchId: soonestBatch.batchId },
                    );
                  }}
                />
              </li>
            )}
            {soonestSmithyImprovement && (
              <li className="flex shrink-0">
                <CompactSmithySlot
                  improvement={soonestSmithyImprovement}
                  isSelected={
                    isExtended ||
                    (selectedDockItem?.kind === 'smithy' &&
                      selectedDockItem.improvementId ===
                        soonestSmithyImprovement.id)
                  }
                  onClick={() => {
                    if (isExtended) {
                      onClose();
                      return;
                    }
                    setSelectedDockItem((current) =>
                      current?.kind === 'smithy' &&
                      current.improvementId === soonestSmithyImprovement.id
                        ? null
                        : {
                            kind: 'smithy',
                            improvementId: soonestSmithyImprovement.id,
                          },
                    );
                  }}
                />
              </li>
            )}
          </>
        ) : (
          <li className="flex shrink-0">
            <button
              aria-label={t('Troop training')}
              className={clsx(
                idleButtonClassName,
                isExtended
                  ? 'border-primary/70 text-foreground'
                  : 'border-border text-muted-foreground',
              )}
              onClick={onToggle}
              type="button"
            >
              <GiCrossedSwords className="text-[26px]" />
            </button>
          </li>
        )}
      </ul>

      {!isExtended && selectedBatch && (
        <TrainingQueueBatchCard
          batch={selectedBatch}
          href={getTrainingBuildingLink(
            buildingFieldByBuildingId.get(selectedBatch.buildingId),
          )}
          onNavigate={handleNavigate}
        />
      )}

      {!isExtended && selectedSmithyImprovement && (
        <SmithyImprovementCard
          href={smithyHref}
          improvement={selectedSmithyImprovement}
          onNavigate={handleNavigate}
        />
      )}

      {isExtended && (
        <div className="flex max-h-[min(24rem,50dvh)] max-w-full flex-col items-stretch gap-1 overflow-y-auto rounded-l-lg border border-r-0 border-border bg-card/95 backdrop-blur-md p-1 shadow-md transition-[background-color,border-color,color]">
          <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
            <span className="text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('Training queue')}
            </span>
            <button
              aria-label={
                isLocked
                  ? t('Unlock training queue')
                  : t('Lock training queue open')
              }
              aria-pressed={isLocked}
              className={clsx(
                'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border transition-colors',
                isLocked
                  ? 'border-primary/50 bg-primary/15 text-primary hover:bg-primary/25'
                  : 'border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground',
              )}
              data-tooltip-content={
                isLocked
                  ? t('Locked open — click to auto-collapse')
                  : t('Keep open')
              }
              data-tooltip-id="general-tooltip"
              onClick={onToggleLock}
              type="button"
            >
              {isLocked ? (
                <LuLock className="size-3.5" />
              ) : (
                <LuLockOpen className="size-3.5" />
              )}
            </button>
          </div>
          {hasActiveActivity ? (
            <>
              <ul className="flex flex-col items-stretch gap-1">
                {batches.map((batch) => (
                  <li key={batch.batchId}>
                    <TrainingQueueBatchCard
                      batch={batch}
                      href={getTrainingBuildingLink(
                        buildingFieldByBuildingId.get(batch.buildingId),
                      )}
                      isNested
                      onNavigate={handleNavigate}
                    />
                  </li>
                ))}
                {smithyImprovements.map((improvement) => (
                  <li key={`smithy-${improvement.id}`}>
                    <SmithyImprovementCard
                      href={smithyHref}
                      improvement={improvement}
                      isNested
                      onNavigate={handleNavigate}
                    />
                  </li>
                ))}
              </ul>
              {batches.length === 0 && builtTrainingBuildings.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 border-t border-border/60 px-1.5 pt-1.5 text-xs text-muted-foreground">
                  <span>{t('Train')}:</span>
                  {builtTrainingBuildings.map((field) => {
                    const href = getTrainingBuildingLink(field);
                    if (!href) {
                      return null;
                    }

                    return (
                      <Link
                        className="rounded-sm border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                        key={field.id}
                        onClick={handleNavigate}
                        to={href}
                      >
                        {t(`BUILDINGS.${field.buildingId}.NAME`)}
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-1.5 px-1.5 py-1 text-xs text-muted-foreground">
              <span>{t('No units are currently being trained')}</span>
              {builtTrainingBuildings.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {builtTrainingBuildings.map((field) => {
                    const href = getTrainingBuildingLink(field);
                    if (!href) {
                      return null;
                    }

                    return (
                      <Link
                        className="rounded-sm border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                        key={field.id}
                        onClick={handleNavigate}
                        to={href}
                      >
                        {t(`BUILDINGS.${field.buildingId}.NAME`)}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

export const TrainingQueue = () => {
  const { shouldShowSidebars } = useGameLayoutState();
  const isMapRoute = useMatch('/game/:serverSlug/:villageSlug/map') !== null;
  const [isExtended, setIsExtended] = useState<boolean>(false);
  const { isLocked, toggleLock } = useHudPanelLock(
    TRAINING_QUEUE_LOCK_STORAGE_KEY,
  );

  if (!shouldShowSidebars || isMapRoute) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <TrainingQueueContent
        isExtended={isExtended}
        isLocked={isLocked}
        onClose={() => setIsExtended(false)}
        onToggle={() => setIsExtended((current) => !current)}
        onToggleLock={toggleLock}
      />
    </Suspense>
  );
};
