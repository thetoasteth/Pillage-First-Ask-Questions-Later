import { clsx } from 'clsx';
import {
  type PointerEvent as ReactPointerEvent,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuChevronUp,
  LuEye,
  LuEyeOff,
  LuZoomIn,
  LuZoomOut,
} from 'react-icons/lu';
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
import { recordLastMainScreen } from 'app/(game)/(village-slug)/fixed-width-layout';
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
const MOBILE_MAP_ZOOM_STORAGE_KEY = 'pillage-first:mobile-map-zoomed';
const PAN_EDGE_THRESHOLD_PX = 8;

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
  const [isMobileZoomed, setIsMobileZoomed] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const mouseDragRef = useRef<{
    active: boolean;
    didDrag: boolean;
    scrollLeft: number;
    scrollTop: number;
    startX: number;
    startY: number;
  }>({
    active: false,
    didDrag: false,
    scrollLeft: 0,
    scrollTop: 0,
    startX: 0,
    startY: 0,
  });
  const [canPan, setCanPan] = useState({
    down: false,
    left: false,
    right: false,
    up: false,
  });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SHOW_LEVEL_BADGES_STORAGE_KEY);
      if (saved === 'false') {
        setShowLevelBadges(false);
      }
      const savedZoom = window.localStorage.getItem(
        MOBILE_MAP_ZOOM_STORAGE_KEY,
      );
      if (savedZoom === 'false') {
        setIsMobileZoomed(false);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, []);

  const toggleMobileZoom = useCallback(() => {
    setIsMobileZoomed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MOBILE_MAP_ZOOM_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors in restricted environments
      }
      return next;
    });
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
    recordLastMainScreen(isResourcesPageOpen ? 'resources' : 'village');
  }, [isResourcesPageOpen]);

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

  const isZoomedMobileView = !isWiderThanLg && isMobileZoomed;

  const updatePanState = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || !isZoomedMobileView) {
      setCanPan({ down: false, left: false, right: false, up: false });
      return;
    }

    const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
    const next = {
      down: container.scrollTop < maxTop - PAN_EDGE_THRESHOLD_PX,
      left: container.scrollLeft > PAN_EDGE_THRESHOLD_PX,
      right: container.scrollLeft < maxLeft - PAN_EDGE_THRESHOLD_PX,
      up: container.scrollTop > PAN_EDGE_THRESHOLD_PX,
    };

    setCanPan((prev) =>
      prev.left === next.left &&
      prev.right === next.right &&
      prev.up === next.up &&
      prev.down === next.down
        ? prev
        : next,
    );
  }, [isZoomedMobileView]);

  // Center the zoomed mobile scene on the Main Building / center village when
  // opening or switching between Resources and Village.
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !isZoomedMobileView) {
      updatePanState();
      return;
    }

    const center = () => {
      const maxLeft = Math.max(
        0,
        container.scrollWidth - container.clientWidth,
      );
      const maxTop = Math.max(
        0,
        container.scrollHeight - container.clientHeight,
      );
      container.scrollLeft = Math.round(maxLeft / 2);
      container.scrollTop = Math.round(maxTop / 2);
      updatePanState();
    };

    center();
    const raf = window.requestAnimationFrame(center);
    return () => window.cancelAnimationFrame(raf);
  }, [isResourcesPageOpen, isZoomedMobileView, updatePanState]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !isZoomedMobileView) {
      return;
    }

    updatePanState();
    const onScroll = () => updatePanState();
    container.addEventListener('scroll', onScroll, { passive: true });
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => updatePanState())
        : null;
    observer?.observe(container);

    return () => {
      container.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [isZoomedMobileView, updatePanState]);

  const panByDirection = useCallback(
    (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => {
      const container = scrollContainerRef.current;
      if (!container) {
        return;
      }
      const stepX = Math.max(160, Math.round(container.clientWidth * 0.6));
      const stepY = Math.max(140, Math.round(container.clientHeight * 0.5));
      container.scrollBy({
        behavior: 'smooth',
        left: dx * stepX,
        top: dy * stepY,
      });
    },
    [],
  );

  // Allow click-and-drag panning with a mouse in narrow desktop windows
  // (touch devices already use native inertial touch-pan-x / touch-pan-y).
  const handleMousePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!isZoomedMobileView || event.pointerType !== 'mouse') {
        return;
      }
      const container = scrollContainerRef.current;
      if (!container) {
        return;
      }
      mouseDragRef.current = {
        active: true,
        didDrag: false,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
        startX: event.clientX,
        startY: event.clientY,
      };
    },
    [isZoomedMobileView],
  );

  const handleMousePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = mouseDragRef.current;
      if (!drag.active || event.pointerType !== 'mouse') {
        return;
      }
      const container = scrollContainerRef.current;
      if (!container) {
        return;
      }
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.didDrag && Math.hypot(dx, dy) > 6) {
        drag.didDrag = true;
      }
      if (drag.didDrag) {
        container.scrollLeft = drag.scrollLeft - dx;
        container.scrollTop = drag.scrollTop - dy;
      }
    },
    [],
  );

  const handleMousePointerUp = useCallback(() => {
    mouseDragRef.current.active = false;
  }, []);

  const handleClickCapture = useCallback((event: React.MouseEvent) => {
    if (mouseDragRef.current.didDrag) {
      mouseDragRef.current.didDrag = false;
      event.preventDefault();
      event.stopPropagation();
    }
  }, []);

  const panArrowButtonClassName =
    'pointer-events-auto inline-flex size-9 items-center justify-center rounded-full border border-white/25 bg-stone-950/55 text-white shadow-md backdrop-blur-sm transition-[opacity,transform,background-color] hover:bg-stone-950/75 active:scale-90 cursor-pointer';

  const floatingOverlayControlClassName =
    'inline-flex size-7 lg:size-8 items-center justify-center rounded-full border border-white/25 bg-stone-950/50 text-white/90 shadow-sm backdrop-blur-[2px] transition-[background-color,border-color,color,opacity,transform] hover:border-white/30 hover:bg-stone-950/65 hover:text-white hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:scale-95 cursor-pointer';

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
      <main
        className={clsx(
          'relative mx-auto flex flex-col lg:flex-1 lg:w-full lg:items-center lg:justify-center lg:px-4 lg:pt-19 lg:pb-2 lg:mt-0 lg:mb-0 lg:h-auto lg:max-h-none',
          isZoomedMobileView
            ? 'h-[calc(100dvh-10.25rem)] standalone:h-[calc(100dvh-12rem)] w-full overflow-hidden'
            : 'items-center justify-center px-safe h-[calc(100dvh-10.25rem)] standalone:h-[calc(100dvh-12rem)] overflow-x-hidden',
        )}
      >
        <VillageMapContext value={villageMapContextValue}>
          <div
            ref={scrollContainerRef}
            onPointerDown={handleMousePointerDown}
            onPointerMove={handleMousePointerMove}
            onPointerUp={handleMousePointerUp}
            onPointerCancel={handleMousePointerUp}
            onClickCapture={handleClickCapture}
            className={clsx(
              isZoomedMobileView
                ? 'flex size-full overflow-auto scrollbar-hidden touch-pan-x touch-pan-y select-none'
                : 'flex w-full items-center justify-center',
            )}
          >
            <div
              className={clsx(
                '@container relative isolate z-0 aspect-16/10 shrink-0',
                isZoomedMobileView
                  ? 'h-full min-h-[540px] w-auto'
                  : 'w-full max-w-5xl lg:max-w-none lg:w-[min(calc(100vw_-_8.5rem),calc((100dvh_-_15rem)_*_1.6),1536px)]',
              )}
            >
              {isResourcesPageOpen ? (
                <ResourcesBackdrop
                  wallLevel={wallLevel}
                  fullBleed={isZoomedMobileView}
                />
              ) : (
                <VillageBackdrop
                  wallLevel={wallLevel}
                  fullBleed={isZoomedMobileView}
                />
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
                  className="absolute left-1/2 top-1/2 z-48 size-[17.5cqw] -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={t('Enter village')}
                />
              )}
              {isWiderThanLg && (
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
                  className={clsx(
                    'absolute top-3 right-3 z-49',
                    floatingOverlayControlClassName,
                    showLevelBadges ? 'opacity-55' : 'opacity-80',
                  )}
                >
                  {showLevelBadges ? (
                    <LuEye className="size-3.5" />
                  ) : (
                    <LuEyeOff className="size-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {!isWiderThanLg && (
            <>
              {/* Pinned top-right mobile view controls (zoom toggle + level badges) */}
              <div className="pointer-events-none absolute top-2.5 right-2.5 z-49 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMobileZoom}
                  aria-label={
                    isMobileZoomed
                      ? t('Fit whole scene')
                      : t('Zoom into scene')
                  }
                  aria-pressed={isMobileZoomed}
                  className={clsx(
                    'pointer-events-auto opacity-85',
                    floatingOverlayControlClassName,
                  )}
                >
                  {isMobileZoomed ? (
                    <LuZoomOut className="size-3.5" />
                  ) : (
                    <LuZoomIn className="size-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={toggleLevelBadges}
                  aria-label={
                    showLevelBadges
                      ? t('Hide level badges')
                      : t('Show level badges')
                  }
                  aria-pressed={!showLevelBadges}
                  className={clsx(
                    'pointer-events-auto',
                    floatingOverlayControlClassName,
                    showLevelBadges ? 'opacity-65' : 'opacity-90',
                  )}
                >
                  {showLevelBadges ? (
                    <LuEye className="size-3.5" />
                  ) : (
                    <LuEyeOff className="size-3.5" />
                  )}
                </button>
              </div>

              {/* Directional edge pan arrows when zoomed in */}
              {isZoomedMobileView && (
                <div className="pointer-events-none absolute inset-0 z-40">
                  {canPan.left && (
                    <button
                      type="button"
                      aria-label={t('Pan left')}
                      onClick={() => panByDirection(-1, 0)}
                      className={clsx(
                        'absolute left-2 top-1/2 -translate-y-1/2',
                        panArrowButtonClassName,
                      )}
                    >
                      <LuChevronLeft className="size-5" />
                    </button>
                  )}
                  {canPan.right && (
                    <button
                      type="button"
                      aria-label={t('Pan right')}
                      onClick={() => panByDirection(1, 0)}
                      className={clsx(
                        'absolute right-2 top-1/2 -translate-y-1/2',
                        panArrowButtonClassName,
                      )}
                    >
                      <LuChevronRight className="size-5" />
                    </button>
                  )}
                  {canPan.up && (
                    <button
                      type="button"
                      aria-label={t('Pan up')}
                      onClick={() => panByDirection(0, -1)}
                      className={clsx(
                        'absolute top-2.5 left-1/2 -translate-x-1/2',
                        panArrowButtonClassName,
                      )}
                    >
                      <LuChevronUp className="size-5" />
                    </button>
                  )}
                  {canPan.down && (
                    <button
                      type="button"
                      aria-label={t('Pan down')}
                      onClick={() => panByDirection(0, 1)}
                      className={clsx(
                        'absolute bottom-2.5 left-1/2 -translate-x-1/2',
                        panArrowButtonClassName,
                      )}
                    >
                      <LuChevronDown className="size-5" />
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </VillageMapContext>
      </main>
    </PageContents>
  );
};

export default VillagePage;
