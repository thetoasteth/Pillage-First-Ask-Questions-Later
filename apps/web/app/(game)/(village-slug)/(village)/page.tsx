import { use, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuEye, LuEyeOff } from 'react-icons/lu';
import { Link } from 'react-router';
import type { ITooltip as ReactTooltipProps } from 'react-tooltip';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import { formatNumber } from '@pillage-first/utils/format';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/(village)/+types/page';
import { BuildingField } from 'app/(game)/(village-slug)/(village)/components/building-field';
import {
  isWallBuilding,
  ResourcesBackdrop,
  VillageBackdrop,
} from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import { BuildingFieldTooltip } from 'app/(game)/(village-slug)/components/building-field-tooltip';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useBookmarks } from 'app/(game)/(village-slug)/hooks/use-bookmarks';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import layoutStyles from 'app/(game)/(village-slug)/layout.module.scss';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { Icon } from 'app/components/icon';
import { PageContents } from 'app/components/page-contents';
import { Tooltip } from 'app/components/tooltip';

const TOTAL_VILLAGE_BUILDING_SLOTS = 22;
const SHOW_LEVEL_BADGES_STORAGE_KEY = 'pillage-first:show-level-badges';

const VillageCenterTooltip = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const {
    computedWheatProductionEffect: { population },
    computedWarehouseCapacityEffect: { total: warehouseCapacity },
    computedGranaryCapacityEffect: { total: granaryCapacity },
  } = use(CurrentVillageComputedEffectsContext);
  const { buildingUpgradeEvents } = use(CurrentVillageBuildingQueueContext);

  const wallField = currentVillage.buildingFields.find((field) =>
    isWallBuilding(field.buildingId),
  );
  const wallLevel = wallField?.level ?? 0;

  let builtVillageBuildingCount = 0;
  for (const field of currentVillage.buildingFields) {
    if (field.id >= 19 && field.level > 0) {
      builtVillageBuildingCount += 1;
    }
  }

  return (
    <div className="flex flex-col gap-1 tabular-nums">
      <span className="font-semibold">
        {currentVillage.name} ({currentVillage.coordinates.x}|
        {currentVillage.coordinates.y})
      </span>
      <div className="flex items-center gap-3 text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Icon
            type="population"
            className="size-3.5"
            shouldShowTooltip={false}
          />
          <span>
            {t('Population')}:{' '}
            <strong className="font-medium text-foreground">
              {formatNumber(population)}
            </strong>
          </span>
        </span>
        <span>
          {t('Buildings')}:{' '}
          <strong className="font-medium text-foreground">
            {builtVillageBuildingCount}/{TOTAL_VILLAGE_BUILDING_SLOTS}
          </strong>
        </span>
      </div>
      <div className="flex items-center gap-3 text-muted-foreground">
        <span>
          {wallField
            ? t(`BUILDINGS.${wallField.buildingId}.NAME`)
            : t('Wall level')}
          :{' '}
          <strong className="font-medium text-foreground">
            {wallLevel > 0
              ? t('level {{level}}', { level: wallLevel })
              : t('None')}
          </strong>
        </span>
      </div>
      <div className="flex items-center gap-3 text-muted-foreground">
        <span>
          {t('BUILDINGS.WAREHOUSE.NAME')}:{' '}
          <strong className="font-medium text-foreground">
            {formatNumber(warehouseCapacity)}
          </strong>
        </span>
        <span>
          {t('BUILDINGS.GRANARY.NAME')}:{' '}
          <strong className="font-medium text-foreground">
            {formatNumber(granaryCapacity)}
          </strong>
        </span>
      </div>
      {buildingUpgradeEvents.length > 0 && (
        <span className="text-muted-foreground">
          {t('Construction')}:{' '}
          <strong className="font-medium text-foreground">
            {buildingUpgradeEvents.length}/5
          </strong>
        </span>
      )}
      <span className="pt-0.5 text-2xs text-muted-foreground">
        {t('Click to enter village')}
      </span>
    </div>
  );
};

const resourceViewBuildingFieldIds = Array.from(
  { length: 18 },
  (_, i) => i + 1,
);
const villageViewBuildingFieldIds = Array.from(
  { length: 22 },
  (_, i) => i + 19,
);

const VillagePage = (props: Route.ComponentProps) => {
  const pageTitleSuffix = useGamePageTitleSuffix();
  const { matches } = props;


  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { currentVillage } = useCurrentVillage();
  const { bookmarks } = useBookmarks();
  const [showLevelBadges, setShowLevelBadges] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SHOW_LEVEL_BADGES_STORAGE_KEY);
      if (saved === 'false') {
        setShowLevelBadges(false);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, []);

  const toggleLevelBadges = useCallback(() => {
    setShowLevelBadges((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SHOW_LEVEL_BADGES_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors in restricted environments
      }
      return next;
    });
  }, []);
  const buildingFieldById = useMemo(
    () =>
      new Map<BuildingFieldType['id'], BuildingFieldType>(
        currentVillage.buildingFields.map((buildingField) => [
          buildingField.id,
          buildingField,
        ]),
      ),
    [currentVillage.buildingFields],
  );

  const isResourcesPageOpen = matches.some(
    (match) => match?.id === 'resources-page',
  );
  const isVillagePageOpen = matches.some(
    (match) => match?.id === 'village-page',
  );

  const renderTooltip = useCallback(
    ({
      activeAnchor,
    }: Parameters<NonNullable<ReactTooltipProps['render']>>[0]) => {
      if (activeAnchor?.hasAttribute('data-village-center')) {
        return <VillageCenterTooltip />;
      }

      const id = activeAnchor?.getAttribute('data-building-field-id');
      if (!id) {
        return null;
      }

      const buildingFieldId = Number(id);
      const buildingField = buildingFieldById.get(buildingFieldId);

      if (!buildingField) {
        if (buildingFieldId === 39) {
          return t('Rally Point site');
        }
        if (buildingFieldId === 40) {
          return t('Wall site');
        }
        if (buildingFieldId === 38) {
          return t('Main Building site');
        }
        return t('Building site');
      }

      return <BuildingFieldTooltip buildingField={buildingField} />;
    },
    [buildingFieldById, t],
  );

  useEffect(() => {
    const className = layoutStyles['background-image--village'];
    document.body.classList.toggle(className, isVillagePageOpen);

    return () => {
      document.body.classList.remove(className);
    };
  }, [isVillagePageOpen]);

  const title = `${isResourcesPageOpen ? t('Resources') : t('Village')} | ${pageTitleSuffix}`;
  const buildingFieldIds = isResourcesPageOpen
    ? resourceViewBuildingFieldIds
    : villageViewBuildingFieldIds;

  const wallLevel = useMemo(() => {
    const wallField = currentVillage.buildingFields.find((field) =>
      isWallBuilding(field.buildingId),
    );
    return wallField?.level ?? 0;
  }, [currentVillage.buildingFields]);

  const villageMapContextValue = useMemo(
    () => ({
      bookmarks,
      currentVillage,
      isWiderThanLg,
      showLevelBadges,
    }),
    [bookmarks, currentVillage, isWiderThanLg, showLevelBadges],
  );

  return (
    <PageContents>
      <title>{title}</title>
      <Tooltip
        anchorSelect="[data-building-field-id], [data-village-center]"
        className="text-xs!"
        closeEvents={{
          mouseleave: true,
        }}
        hidden={!isWiderThanLg}
        render={renderTooltip}
      />
      <main className="flex flex-col items-center justify-center mx-auto px-safe lg:px-4 lg:mt-20 lg:mb-6 max-h-[calc(100dvh-12rem)] standalone:max-h-[calc(100dvh-15rem)] h-screen lg:h-auto lg:max-h-none overflow-x-hidden">
        <VillageMapContext value={villageMapContextValue}>
          <div className="relative isolate z-0 aspect-16/10 scrollbar-hidden max-w-5xl w-full">
            {isResourcesPageOpen ? (
              <ResourcesBackdrop wallLevel={wallLevel} />
            ) : (
              <VillageBackdrop wallLevel={wallLevel} />
            )}
            {buildingFieldIds.map((buildingFieldId) => (
              <BuildingField
                buildingField={buildingFieldById.get(buildingFieldId) ?? null}
                buildingFieldId={buildingFieldId}
                key={buildingFieldId}
              />
            ))}
            {isResourcesPageOpen && (
              <Link
                to="../village"
                data-village-center="true"
                className="absolute left-1/2 top-1/2 z-48 size-20 sm:size-26 lg:size-44 -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t('Enter village')}
              />
            )}
            <button
              type="button"
              onClick={toggleLevelBadges}
              aria-label={
                showLevelBadges
                  ? t('Hide level badges')
                  : t('Show level badges')
              }
              aria-pressed={!showLevelBadges}
              data-tooltip-id="general-tooltip"
              data-tooltip-content={
                showLevelBadges
                  ? t('Hide level badges')
                  : t('Show level badges')
              }
              className={`absolute top-2 right-2 lg:top-3 lg:right-3 z-49 inline-flex size-7 lg:size-8 items-center justify-center rounded-full border border-white/25 bg-stone-950/45 text-white/90 shadow-sm backdrop-blur-[2px] transition-[background-color,border-color,color,opacity,transform] hover:border-white/30 hover:bg-stone-950/50 hover:text-white hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:scale-95 cursor-pointer ${showLevelBadges ? 'opacity-55' : 'opacity-80'}`}
            >
              {showLevelBadges ? (
                <LuEye className="size-3.5" />
              ) : (
                <LuEyeOff className="size-3.5" />
              )}
            </button>
          </div>
        </VillageMapContext>
      </main>
    </PageContents>
  );
};

export default VillagePage;
