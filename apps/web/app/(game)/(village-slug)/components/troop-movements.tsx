import { clsx } from 'clsx';
import { Suspense, use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useVillageTroopMovements } from 'app/(game)/(village-slug)/hooks/use-village-troop-movements';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { Icon } from 'app/components/icon';
import type { IconType } from 'app/components/icons/icons';
import { Separator } from 'app/components/ui/separator';

type MovementEvent = {
  resolvesAt: number;
};

type TroopMovementProps = {
  type: Extract<
    IconType,
    | 'deploymentOutgoing'
    | 'deploymentIncoming'
    | 'offensiveMovementOutgoing'
    | 'offensiveMovementIncoming'
    | 'adventure'
    | 'findNewVillage'
    | 'huntingParty'
    | 'gatheringTrip'
  >;
  events: MovementEvent[];
  href?: string;
};

const MOVEMENT_TYPE_LABEL_KEYS: Record<TroopMovementProps['type'], string> = {
  deploymentOutgoing: 'Outgoing reinforcement or relocation',
  deploymentIncoming: 'Incoming reinforcement or return',
  offensiveMovementOutgoing: 'Outgoing attack or raid',
  offensiveMovementIncoming: 'Incoming attack',
  adventure: 'Hero adventure',
  findNewVillage: 'Settlers founding new village',
  huntingParty: 'Hunting party',
  gatheringTrip: 'Gathering expedition',
};

const TroopMovement = ({ type, events, href }: TroopMovementProps) => {
  const { t } = useTranslation();

  if (events.length === 0) {
    return null;
  }

  const [earliestEvent] = events;
  const isIncomingAttack = type === 'offensiveMovementIncoming';
  const label = t(MOVEMENT_TYPE_LABEL_KEYS[type]);
  const tooltipContent = `${label} (${events.length})`;

  const content = (
    <div
      data-tooltip-id="general-tooltip"
      data-tooltip-content={tooltipContent}
      className={clsx(
        'inline-flex gap-1.5 backdrop-blur-md border border-l-0 items-center rounded-r-md py-1 px-2.5 lg:py-1.5 shadow-md font-semibold text-xs lg:text-sm tabular-nums transition-[background-color,border-color,box-shadow]',
        isIncomingAttack
          ? 'border-destructive/70 bg-destructive/10 text-destructive hover:bg-destructive/20'
          : 'bg-card/95 border-border hover:bg-accent',
      )}
    >
      {!href && <span className="sr-only">{tooltipContent}</span>}
      <span className="inline-flex gap-2 min-w-16">
        <Icon
          type={type}
          shouldShowTooltip={false}
          className={clsx(
            'size-4 lg:size-6',
            isIncomingAttack && 'animate-scale-pulse',
          )}
        />
        <Countdown endsAt={earliestEvent.resolvesAt} />
      </span>
      <Separator orientation="vertical" />
      <span className="inline-flex min-w-4 lg:min-w-6 justify-end">
        {events.length > 9 ? '9+' : events.length}
      </span>
    </div>
  );

  if (href) {
    return (
      <Link
        aria-label={tooltipContent}
        to={href}
        relative="path"
      >
        {content}
      </Link>
    );
  }

  return content;
};

const HuntersLodgeHuntMovement = () => {
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: huntersLodgeHuntEvents } =
    useEventsByType('huntersLodgeHunt');

  const huntersLodge = useMemo(() => {
    return currentVillage.buildingFields.find(
      (field) => field.buildingId === 'HUNTERS_LODGE',
    );
  }, [currentVillage.buildingFields]);

  const huntersLodgeLink = useMemo(() => {
    return huntersLodge && huntersLodge.level >= 1
      ? `village/${huntersLodge.id}?tab=hunting-party`
      : undefined;
  }, [huntersLodge]);

  if (huntersLodgeHuntEvents.length === 0) {
    return null;
  }

  return (
    <TroopMovement
      type="huntingParty"
      events={huntersLodgeHuntEvents}
      href={huntersLodgeLink}
    />
  );
};

const GatherersHutGatheringTripMovement = () => {
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: gatherersHutGatheringTripEvents } = useEventsByType(
    'gatherersHutGatheringTrip',
  );

  const gatherersHut = useMemo(() => {
    return currentVillage.buildingFields.find(
      (field) => field.buildingId === 'GATHERERS_HUT',
    );
  }, [currentVillage.buildingFields]);

  const gatherersHutLink = useMemo(() => {
    return gatherersHut && gatherersHut.level >= 1
      ? `village/${gatherersHut.id}?tab=gathering-expedition`
      : undefined;
  }, [gatherersHut]);

  if (gatherersHutGatheringTripEvents.length === 0) {
    return null;
  }

  return (
    <TroopMovement
      type="gatheringTrip"
      events={gatherersHutGatheringTripEvents}
      href={gatherersHutLink}
    />
  );
};

export const partitionTroopMovementEvents = (
  events: ReturnType<typeof useVillageTroopMovements>['troopMovements'],
  currentVillageId: number,
  currentTileId: number,
) => {
  // Raid, attack, oasis-occupation
  const outgoingOffensiveMovementEvents: typeof events = [];
  // Relocation, reinforcement
  const outgoingDeploymentMovementEvents: typeof events = [];
  // Raid, attack
  const incomingOffensiveMovementEvents: typeof events = [];
  // Relocation, reinforcement, return
  const incomingDeploymentMovementEvents: typeof events = [];
  const adventureMovementEvents: typeof events = [];
  const findNewVillageMovementEvents: typeof events = [];

  for (const event of events) {
    if (event.type === 'troopMovementFindNewVillage') {
      findNewVillageMovementEvents.push(event);
      continue;
    }
    if (event.type === 'troopMovementAdventure') {
      adventureMovementEvents.push(event);
      continue;
    }
    if (event.type === 'troopMovementReturn') {
      const isIncoming = event.targetTileId === currentTileId;

      const target = isIncoming
        ? incomingDeploymentMovementEvents
        : outgoingDeploymentMovementEvents;
      target.push(event);
      continue;
    }
    if (
      event.type === 'troopMovementReinforcements' ||
      event.type === 'troopMovementRelocation'
    ) {
      const isIncoming = event.originatingVillageId !== currentVillageId;

      const target = isIncoming
        ? incomingDeploymentMovementEvents
        : outgoingDeploymentMovementEvents;
      target.push(event);
      continue;
    }
    if (
      event.type === 'troopMovementAttack' ||
      event.type === 'troopMovementRaid'
    ) {
      const isIncoming = event.originatingVillageId !== currentVillageId;

      const target = isIncoming
        ? incomingOffensiveMovementEvents
        : outgoingOffensiveMovementEvents;
      target.push(event);
      continue;
    }
    if (event.type === 'troopMovementOasisOccupation') {
      outgoingOffensiveMovementEvents.push(event);
    }
  }

  return {
    outgoingOffensiveMovementEvents,
    outgoingDeploymentMovementEvents,
    incomingOffensiveMovementEvents,
    incomingDeploymentMovementEvents,
    adventureMovementEvents,
    findNewVillageMovementEvents,
  };
};

const TroopMovementsContent = () => {
  const { currentVillage } = useCurrentVillage();
  const { troopMovements } = useVillageTroopMovements();
  const { areMobileDetailsVisible } = use(GameLayoutContext);

  const {
    findNewVillageMovementEvents,
    outgoingOffensiveMovementEvents,
    incomingOffensiveMovementEvents,
    outgoingDeploymentMovementEvents,
    incomingDeploymentMovementEvents,
    adventureMovementEvents,
  } = partitionTroopMovementEvents(
    troopMovements,
    currentVillage.id,
    currentVillage.tileId,
  );

  const rallyPoint = useMemo(() => {
    return currentVillage.buildingFields.find((field) => field.id === 39);
  }, [currentVillage.buildingFields]);

  const rallyPointLink = useMemo(() => {
    return rallyPoint && rallyPoint.level >= 1
      ? 'village/39?tab=troop-movements'
      : undefined;
  }, [rallyPoint]);

  return (
    <aside
      className={clsx(
        areMobileDetailsVisible ? 'top-36' : 'top-32',
        'flex flex-col gap-1 lg:gap-2 fixed left-safe lg:top-40 z-20 transition-[left,top] ease-out',
      )}
    >
      <TroopMovement
        type="findNewVillage"
        events={findNewVillageMovementEvents}
        href={rallyPointLink}
      />
      <TroopMovement
        type="adventure"
        events={adventureMovementEvents}
        href={rallyPointLink}
      />
      <HuntersLodgeHuntMovement />
      <GatherersHutGatheringTripMovement />
      <TroopMovement
        type="deploymentOutgoing"
        events={outgoingDeploymentMovementEvents}
        href={rallyPointLink}
      />
      <TroopMovement
        type="deploymentIncoming"
        events={incomingDeploymentMovementEvents}
        href={rallyPointLink}
      />
      <TroopMovement
        type="offensiveMovementOutgoing"
        events={outgoingOffensiveMovementEvents}
        href={rallyPointLink}
      />
      <TroopMovement
        type="offensiveMovementIncoming"
        events={incomingOffensiveMovementEvents}
        href={rallyPointLink}
      />
    </aside>
  );
};

export const TroopMovements = () => {
  const { shouldShowSidebars } = useGameLayoutState();

  if (!shouldShowSidebars) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <TroopMovementsContent />
    </Suspense>
  );
};
