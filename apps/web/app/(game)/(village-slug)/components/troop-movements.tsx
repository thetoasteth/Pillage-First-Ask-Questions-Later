import { clsx } from 'clsx';
import { Suspense, use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TroopMovementCategory } from '@pillage-first/types/dtos/troop-movement';
import { MerchantMovements } from 'app/(game)/(village-slug)/components/merchant-movements';
import { MovementBadge } from 'app/(game)/(village-slug)/components/movement-badge';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useVillageTroopMovementStats } from 'app/(game)/(village-slug)/hooks/use-village-troop-movement-stats';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { Icon } from 'app/components/icon';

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

  return (
    <MovementBadge
      icon={
        <Icon
          type={type}
          shouldShowTooltip={false}
          className={clsx(
            'size-4 lg:size-6',
            isIncomingAttack && 'animate-scale-pulse',
          )}
        />
      }
      tooltipContent={`${label} (${count})`}
      count={count}
      earliestResolvesAt={earliestResolvesAt}
      href={href}
      isDangerous={isIncomingAttack}
    />
  );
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
      <Suspense fallback={null}>
        <MerchantMovements />
      </Suspense>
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
