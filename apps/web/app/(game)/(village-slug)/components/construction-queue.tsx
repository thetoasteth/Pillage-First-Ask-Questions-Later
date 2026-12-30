import { useClickOutside } from '@mantine/hooks';
import { clsx } from 'clsx';
import { Suspense, use, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImHammer } from 'react-icons/im';
import { IoIosArrowRoundForward } from 'react-icons/io';
import {
  LuChevronDown,
  LuChevronUp,
  LuCircleAlert,
  LuClock,
  LuConstruction,
  LuDices,
  LuGripVertical,
  LuLock,
  LuLockOpen,
  LuPackage,
} from 'react-icons/lu';
import { MdCancel } from 'react-icons/md';
import {
  calculateBuildingCostForLevel,
  calculateBuildingDurationForLevel,
  MAX_BUILDING_QUEUE_LENGTH,
} from '@pillage-first/game-assets/utils/buildings';
import type { Resources as ResourceTotals } from '@pillage-first/types/models/resource';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { ScheduledUpgradeReadinessPopover } from 'app/(game)/(village-slug)/components/scheduled-upgrade-readiness-popover';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useCancelConstruction } from 'app/(game)/(village-slug)/hooks/use-cancel-construction';
import { useComputedEffect } from 'app/(game)/(village-slug)/hooks/use-computed-effect';
import {
  type ConstructionQueueDragHandlers,
  useConstructionQueueDrag,
} from 'app/(game)/(village-slug)/hooks/use-construction-queue-drag';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useHudPanelLock } from 'app/(game)/(village-slug)/hooks/use-hud-panel-lock';
import {
  type ScheduledBuildingUpgradeReadiness,
  useScheduledBuildingUpgradeReadiness,
} from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import {
  type ScheduledBuildingUpgrade,
  useScheduledBuildingUpgrades,
} from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';
import {
  type BuildingUpgradeQueueEntry,
  CurrentVillageBuildingQueueContext,
  getBuildingUpgradeQueueEntryKey,
} from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { getCurrentTime } from 'app/(game)/utils/timer';
import { Icon } from 'app/components/icon';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  VERTICAL_ONLY_COLLISION_AVOIDANCE,
} from 'app/components/ui/popover';
import { useIntl } from 'app/hooks/use-intl';
import { formatFutureTimestamp, formatTime } from 'app/utils/time';

const CONSTRUCTION_QUEUE_LOCK_STORAGE_KEY =
  'pillage-first:construction-queue-locked';

const emptySlotClassName =
  'flex size-12 items-center justify-center rounded-sm border bg-card transition-colors';

type DropTargetStatus = 'valid' | 'invalid';

const getBuildingUpgradeCost = ({
  buildingId,
  level,
}: Pick<BuildingUpgradeQueueEntry, 'buildingId' | 'level'>): number[] =>
  calculateBuildingCostForLevel(buildingId, level);

const getTotalBuildingUpgradeCost = (
  events: Pick<BuildingUpgradeQueueEntry, 'buildingId' | 'level'>[],
): number[] => {
  const totalCost = [0, 0, 0, 0];

  for (const event of events) {
    const eventCost = getBuildingUpgradeCost(event);

    for (const [index, cost] of eventCost.entries()) {
      totalCost[index] += cost;
    }
  }

  return totalCost;
};

type ConstructionQueueCostProps = {
  resources: number[];
  availableResources?: ResourceTotals;
  label?: string;
  className?: string;
};

const ConstructionQueueCost = ({
  availableResources,
  className,
  label,
  resources,
}: ConstructionQueueCostProps) => (
  <span
    className={clsx(
      'flex max-w-full flex-wrap items-center gap-1 text-xs text-foreground [&>span]:whitespace-nowrap',
      className,
    )}
  >
    {label && <span className="text-muted-foreground">{label}:</span>}
    <Resources
      availableResources={availableResources}
      iconClassName="size-4"
      resources={resources}
    />
  </span>
);

type ConstructionQueueBuildingProps = {
  buildingEvent: BuildingUpgradeQueueEntry;
  isDragging?: boolean;
  dragHandlers?: ConstructionQueueDragHandlers;
  dropTargetStatus?: DropTargetStatus;
  readiness?: ScheduledBuildingUpgradeReadiness;
  readinessTooltip?: string;
  isReadinessPopoverOpen?: boolean;
  onReadinessPopoverOpenChange?: (open: boolean) => void;
  // Rendered inside the padded queue panel (fully rounded) rather than flush to the screen edge.
  isNested?: boolean;
  onCancel: (buildingEvent: BuildingUpgradeQueueEntry) => void;
};

const ConstructionQueueBuilding = ({
  buildingEvent,
  isDragging = false,
  isNested = false,
  dragHandlers,
  dropTargetStatus,
  readiness,
  readinessTooltip,
  isReadinessPopoverOpen,
  onReadinessPopoverOpenChange,
  onCancel,
}: ConstructionQueueBuildingProps) => {
  const { t } = useTranslation();
  const { total: buildingDurationModifier } =
    useComputedEffect('buildingDuration');
  const isScheduledEvent = buildingEvent.type === 'scheduledBuildingUpgrade';
  const scheduledEventCost = isScheduledEvent
    ? getBuildingUpgradeCost(buildingEvent)
    : null;
  const isMissingResources = readiness?.status === 'missing-resources';
  const isCancelledByEarlierUpgrade =
    readiness?.status === 'cancelled-by-earlier-upgrade';
  const isAtRisk = isMissingResources || isCancelledByEarlierUpgrade;
  const reliesOnDelivery = readiness?.reliesOnDeliveryAt !== undefined;
  const hasInteractiveReadiness = isScheduledEvent && Boolean(readinessTooltip);

  const infoContent = (
    <>
      <span className="flex items-center gap-2">
        <span className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">
          {isScheduledEvent &&
            (isAtRisk ? (
              <LuCircleAlert
                aria-hidden="true"
                className={clsx(
                  'shrink-0 text-sm',
                  isMissingResources ? 'text-destructive' : 'text-warning',
                )}
              />
            ) : reliesOnDelivery ? (
              <LuPackage
                aria-hidden="true"
                className="shrink-0 text-sm text-muted-foreground"
              />
            ) : (
              <LuClock
                aria-label={t('Scheduled construction')}
                className="shrink-0 text-sm text-muted-foreground"
              />
            ))}
          <b className="truncate">
            {t(`BUILDINGS.${buildingEvent.buildingId}.NAME`)}
          </b>
          <span className="inline-flex shrink-0 items-center text-sm">
            ({buildingEvent.level - 1} <IoIosArrowRoundForward />{' '}
            {buildingEvent.level})
          </span>
        </span>
        {isScheduledEvent && (
          <span
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground"
            title={t('Upgrade duration')}
          >
            <Icon
              type="buildingDuration"
              className="size-4"
            />
            {formatTime(
              calculateBuildingDurationForLevel(
                buildingEvent.buildingId,
                buildingEvent.level,
              ) * buildingDurationModifier,
            )}
          </span>
        )}
      </span>
      {!isScheduledEvent && (
        <span className="text-sm">
          <Countdown endsAt={buildingEvent.startsAt + buildingEvent.duration} />
        </span>
      )}
      {scheduledEventCost && (
        <ConstructionQueueCost
          availableResources={
            isMissingResources
              ? readiness?.projectedResourcesAtStart
              : undefined
          }
          resources={scheduledEventCost}
        />
      )}
    </>
  );

  return (
    <div
      className={clsx(
        'relative flex items-center gap-2 overflow-hidden border bg-card/95 backdrop-blur-md px-2.5 py-1.5 shadow-md transition-[background-color,border-color,color,opacity] non-selectable',
        isNested ? 'rounded-sm' : 'rounded-r-lg border-l-0',
        isMissingResources
          ? 'border-destructive/50'
          : isCancelledByEarlierUpgrade
            ? 'border-warning/50'
            : 'border-border',
        isDragging && 'opacity-60',
        dropTargetStatus === 'valid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-emerald-400/20 before:content-['']",
        dropTargetStatus === 'invalid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-red-500/15 before:content-['']",
      )}
    >
      {isScheduledEvent && dragHandlers ? (
        <button
          aria-label={t('Reorder scheduled construction')}
          className="cursor-grab touch-none active:cursor-grabbing"
          onPointerCancel={dragHandlers.onDragEnd}
          onPointerDown={(event) =>
            dragHandlers.onDragStart(event, buildingEvent.id)
          }
          onPointerMove={dragHandlers.onDragMove}
          onPointerUp={dragHandlers.onDragEnd}
          type="button"
        >
          <LuGripVertical className="text-xl px-1 box-content text-muted-foreground lg:text-2xl" />
        </button>
      ) : (
        <LuConstruction
          aria-label={t('Under construction')}
          className="text-xl px-1 box-content text-muted-foreground lg:text-2xl"
        />
      )}

      {hasInteractiveReadiness ? (
        <ScheduledUpgradeReadinessPopover
          className="flex min-w-0 flex-1 flex-col border-x border-border px-2 transition-colors"
          message={readinessTooltip}
          onOpenChange={onReadinessPopoverOpenChange}
          open={isReadinessPopoverOpen}
          readiness={readiness}
        >
          {infoContent}
        </ScheduledUpgradeReadinessPopover>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col border-x border-border px-2 transition-colors">
          {infoContent}
        </div>
      )}

      <button
        aria-label={t('Cancel building construction')}
        onClick={() => onCancel(buildingEvent)}
        type="button"
      >
        <MdCancel className="text-xl text-red-400 lg:text-2xl" />
      </button>
    </div>
  );
};

type CompactConstructionQueueBuildingProps = {
  buildingEvent: BuildingUpgradeQueueEntry;
  isDragging: boolean;
  isSelected: boolean;
  onClick: () => void;
  dragHandlers: ConstructionQueueDragHandlers;
  dropTargetStatus?: DropTargetStatus;
  readiness?: ScheduledBuildingUpgradeReadiness;
  readinessTooltip?: string;
};

const CompactConstructionQueueBuilding = ({
  buildingEvent,
  isDragging,
  isSelected,
  onClick,
  dragHandlers,
  dropTargetStatus,
  readiness,
  readinessTooltip,
}: CompactConstructionQueueBuildingProps) => {
  const { t } = useTranslation();
  const isScheduledEvent = buildingEvent.type === 'scheduledBuildingUpgrade';
  const isMissingResources = readiness?.status === 'missing-resources';
  const isCancelledByEarlierUpgrade =
    readiness?.status === 'cancelled-by-earlier-upgrade';
  const isAtRisk = isMissingResources || isCancelledByEarlierUpgrade;
  const reliesOnDelivery = readiness?.reliesOnDeliveryAt !== undefined;

  return (
    <button
      aria-label={t(`BUILDINGS.${buildingEvent.buildingId}.NAME`)}
      aria-pressed={isSelected}
      className={clsx(
        'relative flex h-12 min-w-12 flex-col overflow-hidden rounded-sm border bg-card transition-[background-color,border-color,color,opacity] non-selectable',
        isSelected
          ? 'border-primary/70'
          : isMissingResources
            ? 'border-destructive/60'
            : isCancelledByEarlierUpgrade
              ? 'border-warning/60'
              : 'border-border',
        isDragging && 'opacity-60',
        dropTargetStatus === 'valid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-emerald-400/20 before:content-['']",
        dropTargetStatus === 'invalid' &&
          "before:pointer-events-none before:absolute before:inset-0 before:bg-red-500/15 before:content-['']",
        isScheduledEvent
          ? 'items-center justify-center touch-none cursor-grab active:cursor-grabbing'
          : 'cursor-pointer',
      )}
      data-tooltip-content={readinessTooltip}
      data-tooltip-id={readinessTooltip ? 'general-tooltip' : undefined}
      onClick={onClick}
      onPointerCancel={isScheduledEvent ? dragHandlers.onDragEnd : undefined}
      onPointerDown={
        isScheduledEvent
          ? (event) => dragHandlers.onDragStart(event, buildingEvent.id)
          : undefined
      }
      onPointerMove={isScheduledEvent ? dragHandlers.onDragMove : undefined}
      onPointerUp={isScheduledEvent ? dragHandlers.onDragEnd : undefined}
      type="button"
    >
      {isScheduledEvent ? (
        <>
          <LuConstruction className="text-2xl text-muted-foreground" />
          {isAtRisk && (
            <LuCircleAlert
              aria-hidden="true"
              className={clsx(
                'absolute top-0.5 right-0.5 size-3.5',
                isMissingResources ? 'text-destructive' : 'text-warning',
              )}
            />
          )}
          {reliesOnDelivery && (
            <LuPackage
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 size-3.5 text-muted-foreground"
            />
          )}
          <LuGripVertical className="absolute bottom-0 right-0 text-xs text-muted-foreground" />
        </>
      ) : (
        <>
          <span className="flex flex-1 items-center justify-center px-1.5">
            <LuConstruction className="text-[22px] text-muted-foreground" />
          </span>
          <Countdown
            className="w-full border-t border-border bg-background px-1 py-0.5 text-center text-2xs leading-none transition-colors"
            endsAt={buildingEvent.startsAt + buildingEvent.duration}
          />
        </>
      )}
    </button>
  );
};

type ConstructionQueueEventSlotProps = {
  event: BuildingUpgradeQueueEntry;
  showDetails: boolean;
  draggedId: number | null;
  dropSourceId: number | null;
  selectedEventKey: string | null;
  dragHandlers: ConstructionQueueDragHandlers;
  validDropTargetIds: Set<number>;
  readiness?: ScheduledBuildingUpgradeReadiness;
  readinessTooltip?: string;
  isReadinessPopoverOpen?: boolean;
  onReadinessPopoverOpenChange?: (open: boolean) => void;
  onCancel: (buildingEvent: BuildingUpgradeQueueEntry) => void;
  onSelect: (event: BuildingUpgradeQueueEntry) => void;
};

const ConstructionQueueEventSlot = ({
  event,
  showDetails,
  draggedId,
  dropSourceId,
  selectedEventKey,
  dragHandlers,
  validDropTargetIds,
  readiness,
  readinessTooltip,
  isReadinessPopoverOpen,
  onReadinessPopoverOpenChange,
  onCancel,
  onSelect,
}: ConstructionQueueEventSlotProps) => {
  const eventKey = getBuildingUpgradeQueueEntryKey(event);
  const isScheduledEvent = event.type === 'scheduledBuildingUpgrade';
  const isDragging = isScheduledEvent && event.id === draggedId;
  const dropTargetStatus =
    isScheduledEvent && dropSourceId !== null && event.id !== dropSourceId
      ? validDropTargetIds.has(event.id)
        ? 'valid'
        : 'invalid'
      : undefined;

  return (
    <li
      className={clsx(!showDetails && 'flex shrink-0')}
      data-scheduled-upgrade-id={isScheduledEvent ? event.id : undefined}
    >
      {showDetails ? (
        <ConstructionQueueBuilding
          buildingEvent={event}
          dropTargetStatus={dropTargetStatus}
          dragHandlers={dragHandlers}
          isDragging={isDragging}
          isNested
          isReadinessPopoverOpen={isReadinessPopoverOpen}
          onCancel={onCancel}
          onReadinessPopoverOpenChange={onReadinessPopoverOpenChange}
          readiness={readiness}
          readinessTooltip={readinessTooltip}
        />
      ) : (
        <CompactConstructionQueueBuilding
          buildingEvent={event}
          dropTargetStatus={dropTargetStatus}
          dragHandlers={dragHandlers}
          isDragging={isDragging}
          isSelected={eventKey === selectedEventKey}
          onClick={() => onSelect(event)}
          readiness={readiness}
          readinessTooltip={readinessTooltip}
        />
      )}
    </li>
  );
};

type ConstructionQueueContentProps = {
  isExtended: boolean;
  isLocked: boolean;
  onClose: () => void;
  onToggle: () => void;
  onToggleLock: () => void;
  onOpenTavern?: () => void;
};

const ConstructionQueueContent = ({
  isExtended,
  isLocked,
  onClose,
  onToggle,
  onToggleLock,
  onOpenTavern,
}: ConstructionQueueContentProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { mutate: cancelConstruction } = useCancelConstruction();
  const { cancelScheduledBuildingUpgrade, reorderScheduledBuildingUpgrades } =
    useScheduledBuildingUpgrades();
  const { buildingUpgradeEvents } = use(CurrentVillageBuildingQueueContext);
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const [selectedEventKey, setSelectedEventKey] = useState<string | null>(null);
  const [openPopoverKey, setOpenPopoverKey] = useState<string | null>(null);
  const openPopoverKeyRef = useRef<string | null>(null);
  const suppressNextOutsideCloseRef = useRef(false);

  const closePopover = useCallback(() => {
    openPopoverKeyRef.current = null;
    suppressNextOutsideCloseRef.current = false;
    setOpenPopoverKey(null);
  }, []);

  const handlePopoverOpenChange = useCallback(
    (popoverKey: string, nextOpen: boolean) => {
      if (nextOpen) {
        openPopoverKeyRef.current = popoverKey;
        suppressNextOutsideCloseRef.current = false;
        setOpenPopoverKey(popoverKey);
        return;
      }

      if (openPopoverKeyRef.current === popoverKey) {
        openPopoverKeyRef.current = null;
        suppressNextOutsideCloseRef.current = true;
        setOpenPopoverKey(null);
        window.setTimeout(() => {
          suppressNextOutsideCloseRef.current = false;
        }, 0);
      }
    },
    [],
  );

  const activeEvents = useMemo(
    () =>
      buildingUpgradeEvents.filter(
        (event) => event.type !== 'scheduledBuildingUpgrade',
      ),
    [buildingUpgradeEvents],
  );

  const scheduledEvents = useMemo(
    () =>
      buildingUpgradeEvents.filter(
        (event): event is ScheduledBuildingUpgrade =>
          event.type === 'scheduledBuildingUpgrade',
      ),
    [buildingUpgradeEvents],
  );

  const {
    dragHandlers,
    draggedId,
    orderedEvents: orderedScheduledEvents,
    validDropTargetIds,
  } = useConstructionQueueDrag(
    scheduledEvents,
    reorderScheduledBuildingUpgrades,
  );

  const { readinessById, atRiskCount, getReadinessTooltip, queueEndsAt } =
    useScheduledBuildingUpgradeReadiness(orderedScheduledEvents);

  const atRiskTooltip =
    atRiskCount > 0
      ? t(
          '{{count}} scheduled upgrade will not have enough resources in time',
          { count: atRiskCount },
        )
      : undefined;

  const totalScheduledConstructionCost = useMemo(
    () => getTotalBuildingUpgradeCost(orderedScheduledEvents),
    [orderedScheduledEvents],
  );

  const cancelBuildingUpgradeQueueEntry = useCallback(
    (buildingEvent: BuildingUpgradeQueueEntry) => {
      if (buildingEvent.type === 'scheduledBuildingUpgrade') {
        cancelScheduledBuildingUpgrade({
          scheduledUpgradeId: buildingEvent.id,
        });
        return;
      }

      cancelConstruction({ eventId: buildingEvent.id });
    },
    [cancelConstruction, cancelScheduledBuildingUpgrade],
  );

  const orderedEvents = [...activeEvents, ...orderedScheduledEvents];
  const selectedEvent = orderedEvents.find(
    (event) => getBuildingUpgradeQueueEntryKey(event) === selectedEventKey,
  );
  const dropSourceId = draggedId;

  const containerRef = useClickOutside<HTMLElement>(() => {
    if (
      openPopoverKeyRef.current !== null ||
      suppressNextOutsideCloseRef.current
    ) {
      return;
    }

    if (!isLocked) {
      onClose();
    }

    setSelectedEventKey(null);
  });

  // Queues of older game worlds may be longer than the limit
  const emptySlotsCount = Math.max(
    0,
    MAX_BUILDING_QUEUE_LENGTH - orderedEvents.length,
  );

  const slots = [
    ...orderedEvents.map((event) => ({
      type: 'building' as const,
      event,
    })),
    ...Array.from({ length: emptySlotsCount }, (_, index) => {
      const slotIndex = orderedEvents.length + index;

      return {
        type: 'empty',
        id: `empty-slot-${slotIndex}`,
      } as const;
    }),
  ];

  const visibleSlots = slots.slice(0, 1);

  const totalCost = orderedScheduledEvents.length > 0 && (
    <div className="flex min-w-0 justify-center self-stretch rounded-r-lg border border-l-0 border-border bg-card/95 backdrop-blur-sm px-2.5 py-1.5 shadow-sm transition-[background-color,border-color,color]">
      <ConstructionQueueCost
        className="justify-center"
        label={t('Scheduled cost')}
        resources={totalScheduledConstructionCost}
      />
    </div>
  );

  const renderSlot = (slot: (typeof slots)[number], showDetails: boolean) => {
    if (slot.type !== 'building') {
      const isActiveDockSlot = !showDetails && isExtended;
      return (
        <li
          className={clsx(!showDetails && 'flex shrink-0')}
          key={slot.id}
        >
          <span
            className={clsx(
              emptySlotClassName,
              isActiveDockSlot
                ? 'border-primary/70 text-foreground'
                : 'border-border text-muted-foreground',
            )}
          >
            <ImHammer className="text-2xl" />
          </span>
        </li>
      );
    }

    const scheduledUpgradeId =
      slot.event.type === 'scheduledBuildingUpgrade'
        ? slot.event.id
        : undefined;
    const readinessPopoverKey =
      scheduledUpgradeId !== undefined
        ? `readiness-${scheduledUpgradeId}`
        : undefined;
    const readiness =
      scheduledUpgradeId !== undefined
        ? readinessById.get(scheduledUpgradeId)
        : undefined;

    return (
      <ConstructionQueueEventSlot
        dragHandlers={dragHandlers}
        dropSourceId={dropSourceId}
        draggedId={draggedId}
        event={slot.event}
        isReadinessPopoverOpen={
          readinessPopoverKey !== undefined &&
          openPopoverKey === readinessPopoverKey
        }
        key={getBuildingUpgradeQueueEntryKey(slot.event)}
        onCancel={cancelBuildingUpgradeQueueEntry}
        onReadinessPopoverOpenChange={
          readinessPopoverKey !== undefined
            ? (nextOpen) =>
                handlePopoverOpenChange(readinessPopoverKey, nextOpen)
            : undefined
        }
        onSelect={(event) => {
          const key = getBuildingUpgradeQueueEntryKey(event);
          setSelectedEventKey((current) => (current === key ? null : key));
        }}
        readiness={readiness}
        readinessTooltip={getReadinessTooltip(readiness)}
        selectedEventKey={
          !showDetails && isExtended
            ? getBuildingUpgradeQueueEntryKey(slot.event)
            : selectedEventKey
        }
        showDetails={showDetails}
        validDropTargetIds={validDropTargetIds}
      />
    );
  };

  const selectedScheduledUpgradeId =
    selectedEvent?.type === 'scheduledBuildingUpgrade'
      ? selectedEvent.id
      : undefined;
  const selectedReadinessPopoverKey =
    selectedScheduledUpgradeId !== undefined
      ? `readiness-${selectedScheduledUpgradeId}`
      : undefined;
  const selectedEventReadiness =
    selectedScheduledUpgradeId !== undefined
      ? readinessById.get(selectedScheduledUpgradeId)
      : undefined;

  const shouldShowQueueTotalTime =
    orderedEvents.length > 1 && queueEndsAt != null;
  const queueFinishTooltip = useMemo(() => {
    if (!shouldShowQueueTotalTime || queueEndsAt == null) {
      return undefined;
    }

    const { isToday, formattedDate } = formatFutureTimestamp(
      queueEndsAt,
      getCurrentTime(),
      intl,
    );

    return t(
      isToday
        ? 'Queue finishes at {{formattedDate}}'
        : 'Queue finishes on {{formattedDate}}',
      { formattedDate },
    );
  }, [intl, queueEndsAt, shouldShowQueueTotalTime, t]);
  const isQueueTimePopoverOpen = openPopoverKey === 'queue-total-time';

  const isDismissibleOpen =
    (isExtended && !isLocked) || (!isExtended && Boolean(selectedEvent));

  return (
    <aside
      className={clsx(
        'fixed bottom-[calc(max(var(--twsa-inset-bottom),2rem)+4.5rem)] left-safe flex max-w-[calc(100vw-var(--twsa-inset-left)-var(--twsa-inset-right)-1rem)] flex-col items-start gap-1 transition-[bottom,color,left] lg:bottom-14',
        isExtended ? 'z-30 lg:z-25' : 'z-30 lg:z-10',
      )}
      data-dismissible-hud-open={isDismissibleOpen ? 'true' : undefined}
      ref={containerRef}
    >
      {!isExtended && selectedEvent && (
        <ConstructionQueueBuilding
          buildingEvent={selectedEvent}
          isDragging={false}
          isReadinessPopoverOpen={
            selectedReadinessPopoverKey !== undefined &&
            openPopoverKey === selectedReadinessPopoverKey
          }
          onCancel={cancelBuildingUpgradeQueueEntry}
          onReadinessPopoverOpenChange={
            selectedReadinessPopoverKey !== undefined
              ? (nextOpen) =>
                  handlePopoverOpenChange(selectedReadinessPopoverKey, nextOpen)
              : undefined
          }
          readiness={selectedEventReadiness}
          readinessTooltip={getReadinessTooltip(selectedEventReadiness)}
        />
      )}
      {isExtended && (
        <>
          {totalCost}
          <ul className="flex max-w-full flex-col items-stretch gap-1 overflow-visible rounded-r-lg border border-l-0 border-border bg-card/95 backdrop-blur-md p-1 shadow-md transition-[background-color,border-color,color]">
            <li
              className={clsx(
                'flex items-center gap-2 px-1 pt-0.5',
                orderedEvents.length > 0 ? 'justify-between' : 'justify-center',
              )}
            >
              {orderedEvents.length > 0 && (
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t('Construction queue')}
                  </span>
                  {shouldShowQueueTotalTime &&
                    queueEndsAt != null &&
                    queueFinishTooltip && (
                      <Popover
                        open={isQueueTimePopoverOpen}
                        onOpenChange={(nextOpen) =>
                          handlePopoverOpenChange('queue-total-time', nextOpen)
                        }
                      >
                        <PopoverTrigger
                          render={
                            <button
                              aria-label={queueFinishTooltip}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xs text-2xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                              data-tooltip-content={
                                !isQueueTimePopoverOpen
                                  ? queueFinishTooltip
                                  : undefined
                              }
                              data-tooltip-id={
                                !isQueueTimePopoverOpen
                                  ? 'general-tooltip'
                                  : undefined
                              }
                              type="button"
                            >
                              <span
                                aria-hidden="true"
                                className="text-muted-foreground/60"
                              >
                                ·
                              </span>
                              <Icon
                                className="size-3"
                                shouldShowTooltip={false}
                                type="buildingDuration"
                              />
                              <Countdown endsAt={queueEndsAt} />
                            </button>
                          }
                        />
                        <PopoverContent
                          align="start"
                          className="w-max max-w-[min(18rem,calc(100vw-2rem))] px-3 py-2 text-left text-xs leading-snug"
                          collisionAvoidance={VERTICAL_ONLY_COLLISION_AVOIDANCE}
                          side="top"
                          sideOffset={6}
                        >
                          <div className="flex items-center gap-1.5">
                            <LuClock
                              aria-hidden="true"
                              className="size-3.5 shrink-0 text-muted-foreground"
                            />
                            <span>{queueFinishTooltip}</span>
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                </div>
              )}
              <button
                aria-label={
                  isLocked
                    ? t('Unlock construction queue')
                    : t('Lock construction queue open')
                }
                aria-pressed={isLocked}
                className={clsx(
                  'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm transition-colors hover:bg-accent hover:text-foreground',
                  isLocked ? 'text-foreground' : 'text-muted-foreground',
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
            </li>
            {slots.map((slot) => renderSlot(slot, true))}
            {orderedEvents.length > 0 && onOpenTavern && (
              <li className="pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!isLocked) {
                      onClose();
                    }
                    onOpenTavern();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-sm border border-border/70 bg-muted/60 px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <LuDices className="size-3.5 shrink-0" />
                  <span>{t('Waiting? Visit Tavern')}</span>
                </button>
              </li>
            )}
          </ul>
        </>
      )}
      {!isWiderThanLg && !isExtended && orderedEvents.length === 0 ? (
        <button
          aria-expanded={false}
          aria-label={t('Expand construction queue')}
          className="inline-flex items-center gap-1.5 rounded-r-full border border-l-0 border-border bg-card/85 px-2.5 py-1.5 text-muted-foreground shadow-md backdrop-blur-md transition-colors active:scale-95"
          onClick={onToggle}
          type="button"
        >
          <ImHammer className="size-3.5" />
          <span className="text-xs font-semibold tabular-nums leading-none">
            0/{MAX_BUILDING_QUEUE_LENGTH}
          </span>
        </button>
      ) : (
        <ul className="flex max-w-full items-stretch gap-1 overflow-x-auto rounded-r-lg border border-l-0 border-border bg-card/95 backdrop-blur-md p-1 shadow-md transition-[background-color,border-color,color]">
          {visibleSlots.map((slot) => renderSlot(slot, false))}

          <li className="flex shrink-0">
            <button
              aria-expanded={isExtended}
              aria-label={
                isExtended
                  ? t('Close construction queue')
                  : t('Expand construction queue')
              }
              className={clsx(
                'flex h-12 min-w-10 flex-col items-center justify-center gap-0.5 rounded-sm border bg-muted px-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                atRiskCount > 0 ? 'border-destructive/60' : 'border-border',
              )}
              data-tooltip-content={atRiskTooltip}
              data-tooltip-id={atRiskTooltip ? 'general-tooltip' : undefined}
              onClick={() => {
                closePopover();
                setSelectedEventKey(null);
                onToggle();
              }}
              type="button"
            >
              {isExtended ? (
                <LuChevronDown className="size-5" />
              ) : (
                <LuChevronUp className="size-5" />
              )}
              <span
                className={clsx(
                  'inline-flex items-center justify-center gap-0.5 text-center text-xs font-semibold tabular-nums leading-none',
                  atRiskCount > 0 && 'text-destructive',
                )}
              >
                {atRiskCount > 0 && (
                  <LuCircleAlert
                    aria-hidden="true"
                    className="size-3 shrink-0"
                  />
                )}
                {orderedEvents.length}/{MAX_BUILDING_QUEUE_LENGTH}
              </span>
            </button>
          </li>
        </ul>
      )}
    </aside>
  );
};

type ConstructionQueueProps = {
  onOpenTavern?: () => void;
};

export const ConstructionQueue = ({
  onOpenTavern,
}: ConstructionQueueProps = {}) => {
  const { shouldShowSidebars } = useGameLayoutState();
  const [isExtended, setIsExtended] = useState<boolean>(false);
  const { isLocked, toggleLock } = useHudPanelLock(
    CONSTRUCTION_QUEUE_LOCK_STORAGE_KEY,
  );

  if (!shouldShowSidebars) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <ConstructionQueueContent
        isExtended={isExtended}
        isLocked={isLocked}
        onClose={() => setIsExtended(false)}
        onOpenTavern={onOpenTavern}
        onToggle={() => setIsExtended((current) => !current)}
        onToggleLock={toggleLock}
      />
    </Suspense>
  );
};
