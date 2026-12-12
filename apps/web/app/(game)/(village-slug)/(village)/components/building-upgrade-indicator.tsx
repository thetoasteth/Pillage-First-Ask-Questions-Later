import {
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
  use,
} from 'react';
import { useTranslation } from 'react-i18next';
import { MdUpgrade } from 'react-icons/md';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { BuildingEvent } from '@pillage-first/types/models/game-event';
import {
  BorderIndicator,
  type BorderIndicatorBackgroundVariant,
  type BorderIndicatorBorderVariant,
} from 'app/(game)/(village-slug)/components/border-indicator';
import { BuildingUpgradeStatusContext } from 'app/(game)/(village-slug)/providers/building-upgrade-status-provider';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';

type StaticButtonProps = {
  buildingField: BuildingField;
  backgroundVariant: BorderIndicatorBackgroundVariant;
  isOrbiting: boolean;
  variant: BorderIndicatorBorderVariant;
};

const StaticButton = ({
  buildingField,
  backgroundVariant,
  isOrbiting,
  variant,
}: StaticButtonProps) => {
  const { level } = buildingField;
  return (
    <div className="rounded-full non-selectable transition-transform relative pointer-events-none flex items-center justify-center">
      <BorderIndicator
        backgroundVariant={backgroundVariant}
        isOrbiting={isOrbiting}
        variant={variant}
      >
        {level}
      </BorderIndicator>
    </div>
  );
};

type UpgradeButtonProps = {
  buildingField: BuildingField;
  nextLevel: number;
  backgroundVariant: BorderIndicatorBackgroundVariant;
  isOrbiting: boolean;
  onUpgrade: () => void;
  variant: BorderIndicatorBorderVariant;
};

const UpgradeButton = ({
  buildingField,
  nextLevel,
  backgroundVariant,
  isOrbiting,
  onUpgrade,
  variant,
}: UpgradeButtonProps) => {
  const { t } = useTranslation();
  const { level, buildingId } = buildingField;

  const onUpgradeButtonClick = (event: ReactMouseEvent | ReactTouchEvent) => {
    event.stopPropagation();
    event.preventDefault();
    onUpgrade();
  };

  return (
    <button
      className="group/upgrade hover:scale-125 active:scale-110 rounded-full non-selectable cursor-pointer pointer-events-auto transition-transform relative z-10 flex items-center justify-center focus:outline-hidden focus:ring-2 focus:ring-black/80 dark:focus:ring-ring"
      type="button"
      aria-label={t('Upgrade {{building}} to level {{level}}', {
        building: t(`BUILDINGS.${buildingId}.NAME`),
        level: nextLevel,
      })}
      onClick={onUpgradeButtonClick}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <BorderIndicator
        backgroundVariant={backgroundVariant}
        isOrbiting={isOrbiting}
        variant={variant}
      >
        <span className="transition-opacity duration-150 group-hover/upgrade:opacity-0">
          {level}
        </span>
        <MdUpgrade className="pointer-events-none absolute inset-0 m-auto size-4 text-emerald-700 dark:text-emerald-300 opacity-0 transition-opacity duration-150 group-hover/upgrade:opacity-100" />
      </BorderIndicator>
    </button>
  );
};

type BuildingUpgradeIndicatorProps = {
  isHovered: boolean;
  buildingField: BuildingField;
  nextLevel: number;
  buildingEvent: BuildingEvent | undefined;
  onUpgrade: () => void;
};

export const BuildingUpgradeIndicator = ({
  buildingField,
  nextLevel,
  buildingEvent,
  onUpgrade,
}: BuildingUpgradeIndicatorProps) => {
  const { variant, canUpgrade } = use(BuildingUpgradeStatusContext);
  const { buildingUpgradeEventCountByFieldId } = use(
    CurrentVillageBuildingQueueContext,
  );
  const hasActiveOrScheduledUpgrade = buildingUpgradeEventCountByFieldId.has(
    buildingField.id,
  );

  const backgroundVariant = ((): BorderIndicatorBackgroundVariant => {
    if (buildingEvent || hasActiveOrScheduledUpgrade) {
      return 'orange';
    }

    return 'white';
  })();

  const isActivelyUpgrading = Boolean(
    buildingEvent && buildingEvent.level > buildingEvent.previousLevel,
  );

  const ChildComponent = canUpgrade ? UpgradeButton : StaticButton;

  // TODO: Transitions needs to added here, the icon currently just pops in
  return (
    <ChildComponent
      buildingField={buildingField}
      nextLevel={nextLevel}
      backgroundVariant={backgroundVariant}
      isOrbiting={isActivelyUpgrading}
      onUpgrade={onUpgrade}
      variant={variant}
    />
  );
};
