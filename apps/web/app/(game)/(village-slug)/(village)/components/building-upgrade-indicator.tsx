import { clsx } from 'clsx';
import {
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
  use,
} from 'react';
import { useTranslation } from 'react-i18next';
import { MdUpgrade } from 'react-icons/md';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { BuildingEvent } from '@pillage-first/types/models/game-event';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import {
  BorderIndicator,
  type BorderIndicatorBackgroundVariant,
  type BorderIndicatorBorderVariant,
} from 'app/(game)/(village-slug)/components/border-indicator';
import { BuildingUpgradeStatusContext } from 'app/(game)/(village-slug)/providers/building-upgrade-status-provider';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CookieContext } from 'app/providers/cookie-context';

type StaticButtonProps = {
  buildingField: BuildingField;
  backgroundVariant: BorderIndicatorBackgroundVariant;
  forceLightSurface: boolean;
  isOrbiting: boolean;
  isAlwaysVisible: boolean;
  showLevelBadges: boolean;
  variant: BorderIndicatorBorderVariant;
};

const StaticButton = ({
  buildingField,
  backgroundVariant,
  forceLightSurface,
  isOrbiting,
  isAlwaysVisible,
  showLevelBadges,
  variant,
}: StaticButtonProps) => {
  const { level } = buildingField;
  return (
    <div
      className={clsx(
        'rounded-full non-selectable transition-[transform,opacity] duration-200 relative pointer-events-none flex items-center justify-center',
        isAlwaysVisible || showLevelBadges
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
      )}
    >
      <BorderIndicator
        backgroundVariant={backgroundVariant}
        forceLightSurface={forceLightSurface}
        isOrbiting={isOrbiting}
        size="compact"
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
  forceLightSurface: boolean;
  isOrbiting: boolean;
  isAlwaysVisible: boolean;
  showLevelBadges: boolean;
  onUpgrade: () => void;
  variant: BorderIndicatorBorderVariant;
};

const UpgradeButton = ({
  buildingField,
  nextLevel,
  backgroundVariant,
  forceLightSurface,
  isOrbiting,
  isAlwaysVisible,
  showLevelBadges,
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
      className={clsx(
        'group/upgrade hover:scale-125 active:scale-110 rounded-full non-selectable cursor-pointer transition-[transform,opacity] duration-200 relative z-10 flex items-center justify-center focus:outline-hidden focus:ring-2',
        forceLightSurface
          ? 'focus:ring-black/80'
          : 'focus:ring-black/80 dark:focus:ring-ring',
        isAlwaysVisible || showLevelBadges
          ? 'pointer-events-auto opacity-100'
          : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100',
      )}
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
        forceLightSurface={forceLightSurface}
        isOrbiting={isOrbiting}
        size="compact"
        variant={variant}
      >
        <span className="transition-opacity duration-150 group-hover/upgrade:opacity-0">
          {level}
        </span>
        <MdUpgrade
          className={clsx(
            'pointer-events-none absolute inset-0 m-auto size-3.5 opacity-0 transition-opacity duration-150 group-hover/upgrade:opacity-100',
            forceLightSurface
              ? 'text-emerald-700'
              : 'text-emerald-700 dark:text-emerald-300',
          )}
        />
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
  const { showLevelBadges, isWiderThanLg } = use(VillageMapContext);
  const { uiColorScheme, shouldUseLightLevelBadgesInDarkMode } =
    use(CookieContext);
  const { variant, canUpgrade } = use(BuildingUpgradeStatusContext);
  const { buildingUpgradeEventCountByFieldId } = use(
    CurrentVillageBuildingQueueContext,
  );
  const forceLightSurface =
    uiColorScheme === 'dark' && shouldUseLightLevelBadgesInDarkMode;
  const hasActiveOrScheduledUpgrade = buildingUpgradeEventCountByFieldId.has(
    buildingField.id,
  );
  const isUpgradingOrQueued = Boolean(
    buildingEvent || hasActiveOrScheduledUpgrade,
  );

  const backgroundVariant = ((): BorderIndicatorBackgroundVariant => {
    if (isUpgradingOrQueued) {
      return 'orange';
    }

    return 'white';
  })();

  const isActivelyUpgrading = Boolean(
    buildingEvent && buildingEvent.level > buildingEvent.previousLevel,
  );

  const ChildComponent =
    canUpgrade && isWiderThanLg ? UpgradeButton : StaticButton;

  // TODO: Transitions needs to added here, the icon currently just pops in
  return (
    <ChildComponent
      buildingField={buildingField}
      nextLevel={nextLevel}
      backgroundVariant={backgroundVariant}
      forceLightSurface={forceLightSurface}
      isOrbiting={isActivelyUpgrading}
      isAlwaysVisible={isUpgradingOrQueued}
      showLevelBadges={showLevelBadges}
      onUpgrade={onUpgrade}
      variant={variant}
    />
  );
};
