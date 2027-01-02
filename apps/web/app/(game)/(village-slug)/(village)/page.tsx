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
  LuCheck,
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuChevronUp,
  LuEye,
  LuEyeOff,
  LuMove,
  LuZoomIn,
  LuZoomOut,
} from 'react-icons/lu';
import { Link } from 'react-router';
import type { ITooltip as ReactTooltipProps } from 'react-tooltip';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/(village)/+types/page';
import { BuildingField } from 'app/(game)/(village-slug)/(village)/components/building-field';
import {
  isWallBuilding,
  ResourcesBackdrop,
  VillageBackdrop,
  VillageWallForeground,
} from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import {
  findNearestSwappableSlot,
  getEffectiveSlotPosition,
  getRallyPointVisualSlotId,
  isDraggableCircleFieldId,
  planCircleSlotSwap,
  useRearrangeBuildingFields,
} from 'app/(game)/(village-slug)/(village)/hooks/use-rearrange-building-fields';
import {
  type ActiveBuildingDrag,
  VillageMapContext,
} from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import { DEFAULT_VILLAGE_SLOT_POSITIONS } from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';
import {
  setRallyPointVisualSlot,
  swapVillageSlotFlips,
  toggleVillageSlotFlip,
  useVillageLayout,
} from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import { BuildingFieldTooltip } from 'app/(game)/(village-slug)/components/building-field-tooltip';
import { recordLastMainScreen } from 'app/(game)/(village-slug)/fixed-width-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useBookmarks } from 'app/(game)/(village-slug)/hooks/use-bookmarks';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import layoutStyles from 'app/(game)/(village-slug)/layout.module.scss';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { Icon } from 'app/components/icon';
import { PageContents } from 'app/components/page-contents';
import { Tooltip } from 'app/components/tooltip';
import { useIntl } from 'app/hooks/use-intl';

const TOTAL_VILLAGE_BUILDING_SLOTS = 22;
const SHOW_LEVEL_BADGES_STORAGE_KEY = 'pillage-first:show-level-badges';
const SHOW_LEVEL_BADGES_STORAGE_KEYS = {
  resources: 'pillage-first:show-level-badges:resources',
  village: 'pillage-first:show-level-badges:village',
} as const;
const MOBILE_MAP_ZOOM_STORAGE_KEY = 'pillage-first:mobile-map-zoomed';
const PAN_EDGE_THRESHOLD_PX = 8;
const DRAG_ACTIVATION_THRESHOLD_PX = 8;

const VillageCenterTooltip = () => {
  const { formatNumber } = useIntl();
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
  const { serverSlug } = useServer();
  const { bookmarks } = useBookmarks();
  const { rearrangeBuildingFields } = useRearrangeBuildingFields();
  const villageLayoutKey = `${serverSlug}:${currentVillage.id}`;
  const villageLayout = useVillageLayout(villageLayoutKey);
  const rallyPointVisualSlotId = useMemo(
    () => getRallyPointVisualSlotId(villageLayout),
    [villageLayout],
  );
  const [showLevelBadgesByScreen, setShowLevelBadgesByScreen] = useState({
    resources: true,
    village: true,
  });
  const [isMobileZoomed, setIsMobileZoomed] = useState(true);
  const [isRearrangingMode, setIsRearrangingMode] = useState(false);
  const [selectedSwapFieldId, setSelectedSwapFieldId] = useState<number | null>(
    null,
  );
  const [activeDrag, setActiveDrag] = useState<ActiveBuildingDrag | null>(null);
  const suppressNextClickRef = useRef(false);
  const dragSessionRef = useRef<{
    active: boolean;
    didDrag: boolean;
    pointerId: number;
    sourceFieldId: number;
    startClientX: number;
    startClientY: number;
    offsetLeftPct: number;
    offsetTopPct: number;
    snapTargetFieldId: number | null;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sceneContainerRef = useRef<HTMLDivElement>(null);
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

  const isResourcesPageOpen = matches.some(
    (match) => match?.id === 'resources-page',
  );
  const isVillagePageOpen = matches.some(
    (match) => match?.id === 'village-page',
  );
  const badgeScreenKey = isResourcesPageOpen ? 'resources' : 'village';
  const showLevelBadges = showLevelBadgesByScreen[badgeScreenKey];

  useEffect(() => {
    try {
      const legacySaved = window.localStorage.getItem(
        SHOW_LEVEL_BADGES_STORAGE_KEY,
      );
      const savedResources = window.localStorage.getItem(
        SHOW_LEVEL_BADGES_STORAGE_KEYS.resources,
      );
      const savedVillage = window.localStorage.getItem(
        SHOW_LEVEL_BADGES_STORAGE_KEYS.village,
      );
      setShowLevelBadgesByScreen({
        resources: (savedResources ?? legacySaved) !== 'false',
        village: (savedVillage ?? legacySaved) !== 'false',
      });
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
    setShowLevelBadgesByScreen((prev) => {
      const next = !prev[badgeScreenKey];
      try {
        window.localStorage.setItem(
          SHOW_LEVEL_BADGES_STORAGE_KEYS[badgeScreenKey],
          String(next),
        );
      } catch {
        // Ignore storage access errors in restricted environments
      }
      return {
        ...prev,
        [badgeScreenKey]: next,
      };
    });
  }, [badgeScreenKey]);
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

  // Reset move mode when leaving the Village screen or changing villages.
  useEffect(() => {
    if (!isVillagePageOpen) {
      setIsRearrangingMode(false);
      setSelectedSwapFieldId(null);
      setActiveDrag(null);
      dragSessionRef.current = null;
    }
  }, [isVillagePageOpen]);

  const previousVillageIdRef = useRef(currentVillage.id);

  useEffect(() => {
    if (previousVillageIdRef.current === currentVillage.id) {
      return;
    }
    previousVillageIdRef.current = currentVillage.id;
    setSelectedSwapFieldId(null);
    setActiveDrag(null);
    dragSessionRef.current = null;
  }, [currentVillage.id]);

  const toggleBuildingFlip = useCallback(
    (fieldId: number) => {
      if (!isDraggableCircleFieldId(fieldId)) {
        return;
      }
      toggleVillageSlotFlip(villageLayoutKey, fieldId);
    },
    [villageLayoutKey],
  );

  const commitSlotSwap = useCallback(
    (sourceFieldId: number, targetFieldId: number) => {
      const plan = planCircleSlotSwap(
        sourceFieldId,
        targetFieldId,
        buildingFieldById,
        rallyPointVisualSlotId,
      );
      if (plan.sqlUpdates.length > 0) {
        rearrangeBuildingFields(plan.sqlUpdates);
        if (plan.sqlUpdates.length === 2) {
          swapVillageSlotFlips(
            villageLayoutKey,
            plan.sqlUpdates[0]!.buildingFieldId,
            plan.sqlUpdates[1]!.buildingFieldId,
          );
        }
      }
      if (plan.nextRallyPointVisualSlotId !== null) {
        const targetPos =
          DEFAULT_VILLAGE_SLOT_POSITIONS[plan.nextRallyPointVisualSlotId] ??
          null;
        setRallyPointVisualSlot(
          villageLayoutKey,
          plan.nextRallyPointVisualSlotId,
          targetPos,
        );
      }
    },
    [
      buildingFieldById,
      rallyPointVisualSlotId,
      rearrangeBuildingFields,
      villageLayoutKey,
    ],
  );

  const handleRearrangeSlotTap = useCallback(
    (fieldId: number) => {
      if (!isRearrangingMode || !isDraggableCircleFieldId(fieldId)) {
        return;
      }
      if (selectedSwapFieldId === null) {
        if (buildingFieldById.has(fieldId)) {
          setSelectedSwapFieldId(fieldId);
        }
        return;
      }
      if (selectedSwapFieldId === fieldId) {
        setSelectedSwapFieldId(null);
        return;
      }
      commitSlotSwap(selectedSwapFieldId, fieldId);
      setSelectedSwapFieldId(null);
    },
    [buildingFieldById, commitSlotSwap, isRearrangingMode, selectedSwapFieldId],
  );

  const toggleRearrangingMode = useCallback(() => {
    setIsRearrangingMode((prev) => {
      const next = !prev;
      if (!next) {
        setSelectedSwapFieldId(null);
        setActiveDrag(null);
        dragSessionRef.current = null;
      }
      return next;
    });
  }, []);

  const startBuildingDrag = useCallback(
    (fieldId: number, event: ReactPointerEvent<HTMLElement>) => {
      if (!isVillagePageOpen || !isDraggableCircleFieldId(fieldId)) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      // On touch devices, only drag buildings when Move mode is active so
      // normal finger drags keep panning the zoomed scene.
      if (event.pointerType !== 'mouse' && !isRearrangingMode) {
        return;
      }
      // Never hijack clicks on upgrade level badges.
      if ((event.target as HTMLElement | null)?.closest('button')) {
        return;
      }
      const scene = sceneContainerRef.current;
      const originPos = getEffectiveSlotPosition(
        fieldId,
        rallyPointVisualSlotId,
      );
      if (!scene || !originPos) {
        return;
      }
      const rect = scene.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const pointerLeftPct = ((event.clientX - rect.left) / rect.width) * 100;
      const pointerTopPct = ((event.clientY - rect.top) / rect.height) * 100;

      // Prevent desktop mouse-panning in narrow viewports from fighting building drag.
      mouseDragRef.current.active = false;
      suppressNextClickRef.current = false;

      dragSessionRef.current = {
        active: true,
        didDrag: false,
        pointerId: event.pointerId,
        sourceFieldId: fieldId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        offsetLeftPct: originPos.left - pointerLeftPct,
        offsetTopPct: originPos.top - pointerTopPct,
        snapTargetFieldId: null,
      };
    },
    [isRearrangingMode, isVillagePageOpen, rallyPointVisualSlotId],
  );

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session?.active || event.pointerId !== session.pointerId) {
        return;
      }
      const scene = sceneContainerRef.current;
      if (!scene) {
        return;
      }
      const dx = event.clientX - session.startClientX;
      const dy = event.clientY - session.startClientY;
      if (!session.didDrag) {
        if (Math.hypot(dx, dy) < DRAG_ACTIVATION_THRESHOLD_PX) {
          return;
        }
        session.didDrag = true;
        setSelectedSwapFieldId(null);
      }

      event.preventDefault();
      const rect = scene.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const rawLeftPct =
        ((event.clientX - rect.left) / rect.width) * 100 +
        session.offsetLeftPct;
      const rawTopPct =
        ((event.clientY - rect.top) / rect.height) * 100 + session.offsetTopPct;
      const leftPct = Math.min(92, Math.max(8, rawLeftPct));
      const topPct = Math.min(86, Math.max(12, rawTopPct));
      const snapTargetFieldId = findNearestSwappableSlot(
        leftPct,
        topPct,
        session.sourceFieldId,
        undefined,
        rallyPointVisualSlotId,
      );
      session.snapTargetFieldId = snapTargetFieldId;

      setActiveDrag({
        sourceFieldId: session.sourceFieldId,
        leftPct,
        topPct,
        snapTargetFieldId,
      });
    };

    const finishDrag = (event: PointerEvent, commit: boolean) => {
      const session = dragSessionRef.current;
      if (!session?.active || event.pointerId !== session.pointerId) {
        return;
      }
      dragSessionRef.current = null;
      setActiveDrag(null);

      if (session.didDrag) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
        if (
          commit &&
          session.snapTargetFieldId !== null &&
          session.snapTargetFieldId !== session.sourceFieldId
        ) {
          commitSlotSwap(session.sourceFieldId, session.snapTargetFieldId);
        }
      }
    };

    const handlePointerUp = (event: PointerEvent) => finishDrag(event, true);
    const handlePointerCancel = (event: PointerEvent) =>
      finishDrag(event, false);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (dragSessionRef.current?.active) {
        dragSessionRef.current = null;
        setActiveDrag(null);
        return;
      }
      if (isRearrangingMode) {
        setIsRearrangingMode(false);
        setSelectedSwapFieldId(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, {
      passive: false,
    });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [commitSlotSwap, isRearrangingMode, rallyPointVisualSlotId]);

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
      activeDrag,
      bookmarks,
      currentVillage,
      handleRearrangeSlotTap,
      isRearrangingMode,
      isWiderThanLg,
      rallyPointVisualSlotId,
      sceneContainerRef,
      selectedSwapFieldId,
      showLevelBadges,
      startBuildingDrag,
      suppressNextClickRef,
      toggleBuildingFlip,
      villageLayout,
    }),
    [
      activeDrag,
      bookmarks,
      currentVillage,
      handleRearrangeSlotTap,
      isRearrangingMode,
      isWiderThanLg,
      rallyPointVisualSlotId,
      selectedSwapFieldId,
      showLevelBadges,
      startBuildingDrag,
      toggleBuildingFlip,
      villageLayout,
    ],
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
    void isResourcesPageOpen;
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

  const panByDirection = useCallback((dx: -1 | 0 | 1, dy: -1 | 0 | 1) => {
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
  }, []);

  // Allow click-and-drag panning with a mouse in narrow desktop windows
  // (touch devices already use native inertial touch-pan-x / touch-pan-y).
  const handleMousePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (
        !isZoomedMobileView ||
        event.pointerType !== 'mouse' ||
        dragSessionRef.current?.active
      ) {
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
      return;
    }
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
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
        hidden={!isWiderThanLg || activeDrag !== null}
        render={renderTooltip}
      />
      <main
        className={clsx(
          'relative isolate z-0 mx-auto flex w-full flex-col lg:flex-1 lg:items-center lg:justify-center lg:px-4 lg:pt-19 lg:pb-2 lg:mt-0 lg:mb-0 lg:h-auto lg:max-h-none',
          isZoomedMobileView
            ? 'h-[calc(100dvh-10.25rem)] standalone:h-[calc(100dvh-12rem)] overflow-hidden'
            : 'items-center justify-center px-safe h-[calc(100dvh-10.25rem)] standalone:h-[calc(100dvh-12rem)] overflow-hidden',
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
                : 'flex w-full items-center justify-center px-2 lg:px-0',
            )}
          >
            <div
              ref={sceneContainerRef}
              className={clsx(
                '@container relative isolate z-0 aspect-16/10 shrink-0',
                isZoomedMobileView
                  ? 'h-full min-h-[540px] w-auto'
                  : 'w-[min(100%,max(160px,calc((100dvh_-_11rem)_*_1.6)))] max-w-5xl lg:max-w-none lg:w-[min(calc(100vw_-_8.5rem),calc((100dvh_-_15rem)_*_1.6),1536px)]',
              )}
            >
              {isResourcesPageOpen ? (
                <ResourcesBackdrop
                  buildingFieldById={buildingFieldById}
                  resourceFieldComposition={
                    currentVillage.resourceFieldComposition
                  }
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
              {isVillagePageOpen && (
                <VillageWallForeground
                  wallLevel={wallLevel}
                  fullBleed={isZoomedMobileView}
                />
              )}
              {isResourcesPageOpen && (
                <Link
                  to="../village"
                  data-village-center="true"
                  className="absolute left-1/2 top-1/2 z-48 size-[17.5cqw] -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={t('Enter village')}
                />
              )}
              {isVillagePageOpen && isRearrangingMode && (
                <div className="pointer-events-auto absolute top-3 left-1/2 z-80 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-200/40 bg-stone-950/75 px-3 py-1 text-xs text-amber-50 shadow-md backdrop-blur-sm">
                  <span>
                    {selectedSwapFieldId !== null
                      ? t('Tap a plot or building to swap')
                      : t('Drag or tap buildings to swap or flip')}
                  </span>
                  <button
                    type="button"
                    onClick={toggleRearrangingMode}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2 py-0.5 text-[11px] font-semibold text-stone-950 transition-colors hover:bg-amber-300 cursor-pointer"
                  >
                    <LuCheck className="size-3" />
                    {t('Done')}
                  </button>
                </div>
              )}
              {isWiderThanLg && (
                <div className="absolute top-3 right-3 z-80 flex items-center gap-1.5">
                  {isVillagePageOpen && (
                    <button
                      type="button"
                      onClick={toggleRearrangingMode}
                      aria-label={
                        isRearrangingMode
                          ? t('Done moving buildings')
                          : t('Move buildings')
                      }
                      aria-pressed={isRearrangingMode}
                      data-tooltip-id="general-tooltip"
                      data-tooltip-content={
                        isRearrangingMode
                          ? t('Done arranging buildings')
                          : t('Move or flip buildings (or drag any building)')
                      }
                      className={clsx(
                        floatingOverlayControlClassName,
                        isRearrangingMode
                          ? 'border-amber-300/80! bg-amber-500/85! text-stone-950! opacity-100'
                          : 'opacity-55',
                      )}
                    >
                      {isRearrangingMode ? (
                        <LuCheck className="size-3.5" />
                      ) : (
                        <LuMove className="size-3.5" />
                      )}
                    </button>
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
                    className={clsx(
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
                </div>
              )}
            </div>
          </div>

          {!isWiderThanLg && (
            <>
              {/* Pinned top-right mobile view controls (move buildings + zoom toggle + level badges) */}
              <div className="pointer-events-none absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
                {isVillagePageOpen && (
                  <button
                    type="button"
                    onClick={toggleRearrangingMode}
                    aria-label={
                      isRearrangingMode
                        ? t('Done moving buildings')
                        : t('Move buildings')
                    }
                    aria-pressed={isRearrangingMode}
                    className={clsx(
                      'pointer-events-auto',
                      floatingOverlayControlClassName,
                      isRearrangingMode
                        ? 'border-amber-300/80! bg-amber-500/85! text-stone-950! opacity-100'
                        : 'opacity-85',
                    )}
                  >
                    {isRearrangingMode ? (
                      <LuCheck className="size-3.5" />
                    ) : (
                      <LuMove className="size-3.5" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleMobileZoom}
                  aria-label={
                    isMobileZoomed ? t('Fit whole scene') : t('Zoom into scene')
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
                <div className="pointer-events-none absolute inset-0 z-10">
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
                        'absolute bottom-12 left-1/2 -translate-x-1/2',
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
