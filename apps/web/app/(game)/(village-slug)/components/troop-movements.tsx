import { clsx } from 'clsx';
import { Suspense, use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { TroopMovementCategory } from '@pillage-first/types/dtos/troop-movement';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useVillageTroopMovementStats } from 'app/(game)/(village-slug)/hooks/use-village-troop-movement-stats';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { Icon } from 'app/components/icon';
import { Separator } from 'app/components/ui/separator';

type TroopMovementProps = {
  type: TroopMovementCategory | 'huntingParty' | 'gatheringTrip';
  count: number;
  earliestResolvesAt: number;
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

const TroopMovement = ({
  type,
  count,
  earliestResolvesAt,
  href,
}: TroopMovementProps) => {
  const { t } = useTranslation();
  const isIncomingAttack = type === 'offensiveMovementIncoming';
  const label = t(MOVEMENT_TYPE_LABEL_KEYS[type]);
  const tooltipContent = `${label} (${count})`;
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
        <Countdown endsAt={earliestResolvesAt} />
      </span>
      <Separator orientation="vertical" />
      <span className="inline-flex min-w-4 lg:min-w-6 justify-end">
        {count > 9 ? '9+' : count}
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
      count={huntersLodgeHuntEvents.length}
      earliestResolvesAt={huntersLodgeHuntEvents[0].resolvesAt}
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
      count={gatherersHutGatheringTripEvents.length}
      earliestResolvesAt={gatherersHutGatheringTripEvents[0].resolvesAt}
      href={gatherersHutLink}
    />
  );
};

const TroopMovementsContent = () => {
  const { currentVillage } = useCurrentVillage();
  const stats = useVillageTroopMovementStats();
  const { areMobileDetailsVisible } = use(GameLayoutContext);

  const rallyPoint = useMemo(() => {
    return currentVillage.buildingFields.find((field) => field.id === 39);
  }, [currentVillage.buildingFields]);

  const rallyPointLink = useMemo(() => {
    return rallyPoint && rallyPoint.level >= 1
      ? 'village/39?tab=troop-movements'
      : undefined;
  }, [rallyPoint]);

  const findNewVillage = stats.get('findNewVillage');
  const adventure = stats.get('adventure');
  const deploymentOutgoing = stats.get('deploymentOutgoing');
  const deploymentIncoming = stats.get('deploymentIncoming');
  const offensiveMovementOutgoing = stats.get('offensiveMovementOutgoing');
  const offensiveMovementIncoming = stats.get('offensiveMovementIncoming');

  return (
    <aside
      className={clsx(
        areMobileDetailsVisible ? 'top-36' : 'top-32',
        'flex flex-col gap-1 lg:gap-2 fixed left-safe lg:top-40 z-20 transition-[left,top] ease-out',
      )}
    >
      {findNewVillage && (
        <TroopMovement
          {...findNewVillage}
          href={rallyPointLink}
        />
      )}
      {adventure && (
        <TroopMovement
          {...adventure}
          href={rallyPointLink}
        />
      )}
      <HuntersLodgeHuntMovement />
      <GatherersHutGatheringTripMovement />
      {deploymentOutgoing && (
        <TroopMovement
          {...deploymentOutgoing}
          href={rallyPointLink}
        />
      )}
      {deploymentIncoming && (
        <TroopMovement
          {...deploymentIncoming}
          href={rallyPointLink}
        />
      )}
      {offensiveMovementOutgoing && (
        <TroopMovement
          {...offensiveMovementOutgoing}
          href={rallyPointLink}
        />
      )}
      {offensiveMovementIncoming && (
        <TroopMovement
          {...offensiveMovementIncoming}
          href={rallyPointLink}
        />
      )}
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
