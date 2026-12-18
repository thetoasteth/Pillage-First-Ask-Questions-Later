import { useWindowEvent } from '@mantine/hooks';
import { clsx } from 'clsx';
import {
  type FormEvent,
  Suspense,
  type UIEvent,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LuCornerDownLeft, LuLocateFixed } from 'react-icons/lu';
import { useLocation, useSearchParams } from 'react-router';
import type { ITooltip as ReactTooltipProps } from 'react-tooltip';
import {
  Grid,
  type GridImperativeAPI,
  List,
  type ListImperativeAPI,
} from 'react-window';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import type { Tile } from '@pillage-first/types/models/tile';
import {
  calculateGridLayout,
  coordinatesToTileId,
} from '@pillage-first/utils/map';
import {
  Cell,
  type MapTileLabels,
  type MapTroopMovementIconType,
} from 'app/(game)/(village-slug)/(map)/components/cell';
import { MapFilters } from 'app/(game)/(village-slug)/(map)/components/map-filters';
import {
  MapRulerCell,
  MapRulerGridCell,
} from 'app/(game)/(village-slug)/(map)/components/map-ruler-cell';
import {
  type MapSendResourcesAction,
  MapSendResourcesModal,
} from 'app/(game)/(village-slug)/(map)/components/map-send-resources-modal';
import {
  type MapSendTroopsAction,
  MapSendTroopsModal,
} from 'app/(game)/(village-slug)/(map)/components/map-send-troops-modal';
import { useMapFilters } from 'app/(game)/(village-slug)/(map)/hooks/use-map-filters';
import { useMapMarkers } from 'app/(game)/(village-slug)/(map)/hooks/use-map-markers';
import { MapContext } from 'app/(game)/(village-slug)/(map)/providers/map-context';
import { MapProvider } from 'app/(game)/(village-slug)/(map)/providers/map-provider';
import { recordLastMainScreen } from 'app/(game)/(village-slug)/fixed-width-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { useMap } from 'app/(game)/(village-slug)/hooks/use-map';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import { useReputations } from 'app/(game)/(village-slug)/hooks/use-reputations';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { useVillageTroopMovements } from 'app/(game)/(village-slug)/hooks/use-village-troop-movements';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { PageContents } from 'app/components/page-contents';
import { Tooltip } from 'app/components/tooltip';
import { Dialog } from 'app/components/ui/dialog';
import { Input } from 'app/components/ui/input';
import { useDialog } from 'app/hooks/use-dialog';
import { useWindowSize } from 'app/hooks/use-window-size';
import { lazyWithRetry } from 'app/utils/imports';
import { TileTooltip } from './components/tile-tooltip';

const TileDialog = lazyWithRetry(async () => ({
  default: (
    await import('app/(game)/(village-slug)/(map)/components/tile-modal')
  ).TileDialog,
}));

// Height/width of ruler on the left-bottom.
const RULER_SIZE = 20;
const DRAG_CLICK_THRESHOLD = 6;
const DEFAULT_DESKTOP_TOP_OFFSET = 88;
const DEFAULT_MOBILE_BOTTOM_OFFSET = 90;
const KEYBOARD_PAN_STEP = 2;
const URL_SYNC_DEBOUNCE_MS = 250;

const parseOptionalClampedCoordinate = (
  raw: string | null,
  halfSize: number,
): number | null => {
  if (raw === null || raw.trim() === '') {
    return null;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return Math.min(halfSize, Math.max(-halfSize, Math.trunc(parsed)));
};

const isEditableElement = (element: Element | null): boolean => {
  if (!(element instanceof HTMLElement)) {
    return false;
  }

  const tagName = element.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    element.isContentEditable
  );
};

type MapNavigationBarProps = {
  center: Coordinates;
  halfSize: number;
  onJumpToCoordinates: (coordinates: Coordinates) => void;
  onCenterCurrentVillage: () => void;
};

const MapNavigationBar = ({
  center,
  halfSize,
  onJumpToCoordinates,
  onCenterCurrentVillage,
}: MapNavigationBarProps) => {
  const { t } = useTranslation();
  const [xInput, setXInput] = useState<string>(String(center.x));
  const [yInput, setYInput] = useState<string>(String(center.y));
  const [isEditing, setIsEditing] = useState<boolean>(false);

  useEffect(() => {
    if (!isEditing) {
      setXInput(String(center.x));
      setYInput(String(center.y));
    }
  }, [center.x, center.y, isEditing]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsedX = parseOptionalClampedCoordinate(xInput, halfSize);
    const parsedY = parseOptionalClampedCoordinate(yInput, halfSize);

    const nextX = parsedX ?? center.x;
    const nextY = parsedY ?? center.y;

    setXInput(String(nextX));
    setYInput(String(nextY));
    setIsEditing(false);
    onJumpToCoordinates({ x: nextX, y: nextY });

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  return (
    <div className="pointer-events-auto absolute bottom-7 left-7 z-20 flex items-center gap-1.5 rounded-md border border-border bg-background/90 px-2 py-1 shadow-md backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1"
        onFocus={() => setIsEditing(true)}
        onBlur={(event) => {
          const nextFocused = event.relatedTarget;
          if (
            !(nextFocused instanceof Node) ||
            !event.currentTarget.contains(nextFocused)
          ) {
            setIsEditing(false);
            setXInput(String(center.x));
            setYInput(String(center.y));
          }
        }}
      >
        <span
          aria-hidden="true"
          className="text-xs text-muted-foreground select-none"
        >
          (
        </span>
        <Input
          type="text"
          inputMode="numeric"
          aria-label={t('X coordinate')}
          value={xInput}
          onChange={(event) => {
            const raw = event.target.value.trim();
            if (raw === '' || raw === '-' || /^-?\d+$/.test(raw)) {
              setXInput(raw);
            }
          }}
          className="h-7 w-12! px-1.5 text-center text-xs tabular-nums"
        />
        <span
          aria-hidden="true"
          className="text-xs text-muted-foreground select-none"
        >
          |
        </span>
        <Input
          type="text"
          inputMode="numeric"
          aria-label={t('Y coordinate')}
          value={yInput}
          onChange={(event) => {
            const raw = event.target.value.trim();
            if (raw === '' || raw === '-' || /^-?\d+$/.test(raw)) {
              setYInput(raw);
            }
          }}
          className="h-7 w-12! px-1.5 text-center text-xs tabular-nums"
        />
        <span
          aria-hidden="true"
          className="text-xs text-muted-foreground select-none"
        >
          )
        </span>
        <button
          type="submit"
          aria-label={t('Go to coordinates')}
          data-tooltip-id="general-tooltip"
          data-tooltip-content={t('Go to coordinates')}
          className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LuCornerDownLeft className="size-3.5" />
        </button>
      </form>
      <span
        aria-hidden="true"
        className="h-4 w-px bg-border"
      />
      <button
        type="button"
        onClick={onCenterCurrentVillage}
        aria-label={t('Center on current village')}
        data-tooltip-id="general-tooltip"
        data-tooltip-content={t('Center on current village')}
        className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LuLocateFixed className="size-3.5" />
      </button>
    </div>
  );
};

const MapPageContents = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const {
    isOpen: isTileModalOpened,
    openModal,
    closeModal: closeTileModal,
    data,
  } = useDialog<Tile>();
  const {
    isOpen: isSendTroopsModalOpen,
    openModal: openSendTroopsModal,
    closeModal: closeSendTroopsModal,
    data: sendTroopsModalData,
  } = useDialog<MapSendTroopsAction>();
  const {
    isOpen: isSendResourcesModalOpen,
    openModal: openSendResourcesModal,
    closeModal: closeSendResourcesModal,
    data: sendResourcesModalData,
  } = useDialog<MapSendResourcesAction>();
  const { map } = useMap();
  const { mapSize } = useServer();
  const { height, width } = useWindowSize();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { areMobileDetailsVisible } = use(GameLayoutContext);
  const { mapFilters } = useMapFilters();
  const { mapMarkersByTileId, createMapMarker, deleteMapMarker } =
    useMapMarkers();
  const { troopMovements } = useVillageTroopMovements();
  const {
    gridSize,
    tileSize,
    magnification,
    increaseMagnification,
    decreaseMagnification,
  } = use(MapContext);
  const { currentVillage } = useCurrentVillage();
  const location = useLocation();
  const { preferences } = usePreferences();
  const { getReputation } = useReputations();

  const { halfSize } = calculateGridLayout(mapSize);
  const { x: villageX, y: villageY } = currentVillage.coordinates;

  const parsedUrlX = parseOptionalClampedCoordinate(
    searchParams.get('x'),
    halfSize,
  );
  const parsedUrlY = parseOptionalClampedCoordinate(
    searchParams.get('y'),
    halfSize,
  );
  const hasExplicitUrlTarget = parsedUrlX !== null && parsedUrlY !== null;

  const startingX = parsedUrlX ?? villageX;
  const startingY = parsedUrlY ?? villageY;

  const [highlightedTileId, setHighlightedTileId] = useState<number | null>(
    () =>
      hasExplicitUrlTarget
        ? coordinatesToTileId({ x: startingX, y: startingY }, mapSize)
        : null,
  );
  const [displayedCenter, setDisplayedCenter] = useState<Coordinates>({
    x: startingX,
    y: startingY,
  });

  const mapContainerRef = useRef<HTMLElement | null>(null);
  const [mapDimensions, setMapDimensions] = useState<{
    width: number;
    height: number;
  }>(() => ({
    width,
    height: Math.max(
      200,
      height -
        (isWiderThanLg
          ? DEFAULT_DESKTOP_TOP_OFFSET
          : DEFAULT_DESKTOP_TOP_OFFSET + DEFAULT_MOBILE_BOTTOM_OFFSET),
    ),
  }));

  const measureMapContainer = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const container = mapContainerRef.current;
    const nextWidth = Math.max(
      1,
      Math.floor(container?.clientWidth || window.innerWidth),
    );
    const topOffset = container
      ? Math.max(0, Math.ceil(container.getBoundingClientRect().top))
      : DEFAULT_DESKTOP_TOP_OFFSET;
    const mobileNav = !isWiderThanLg
      ? document.querySelector('header.fixed')
      : null;
    const bottomOffset = isWiderThanLg
      ? 0
      : Math.ceil(
          mobileNav?.getBoundingClientRect().height ??
            DEFAULT_MOBILE_BOTTOM_OFFSET,
        );
    const nextHeight = Math.max(
      200,
      Math.floor(window.innerHeight - topOffset - bottomOffset),
    );

    setMapDimensions((prev) =>
      prev.width === nextWidth && prev.height === nextHeight
        ? prev
        : { width: nextWidth, height: nextHeight },
    );
  }, [isWiderThanLg]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Re-measure when mobile header height or window size changes
  useLayoutEffect(() => {
    measureMapContainer();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => {
      measureMapContainer();
    });

    if (mapContainerRef.current) {
      observer.observe(mapContainerRef.current);
    }

    const topHeader = document.querySelector('header');
    if (topHeader) {
      observer.observe(topHeader);
    }

    const mobileBottomNav = document.querySelector('header.fixed');
    if (mobileBottomNav) {
      observer.observe(mobileBottomNav);
    }

    return () => {
      observer.disconnect();
    };
  }, [measureMapContainer, height, width, areMobileDetailsVisible]);

  const mapWidth = mapDimensions.width;
  const mapHeight = mapDimensions.height;

  const [mapGrid, setMapGrid] = useState<GridImperativeAPI | null>(null);

  const [leftMapRuler, setLeftMapRuler] = useState<ListImperativeAPI | null>(
    null,
  );
  const [bottomMapRuler, setBottomMapRuler] =
    useState<GridImperativeAPI | null>(null);

  const isScrolling = useRef<boolean>(false);
  const [isDragScrolling, setIsDragScrolling] = useState<boolean>(false);
  const didDragScroll = useRef<boolean>(false);
  const dragScrollFrame = useRef<number | null>(null);
  const pendingDragScroll = useRef<Coordinates | null>(null);
  const urlSyncTimeoutRef = useRef<number | null>(null);
  const currentCenterTile = useRef<Coordinates>({
    x: startingX,
    y: startingY,
  });
  const dragStartPosition = useRef<Coordinates>({
    x: 0,
    y: 0,
  });
  const lastPointerPosition = useRef<Coordinates>({
    x: 0,
    y: 0,
  });

  const tileLabels = useMemo<MapTileLabels>(
    () => ({
      abandonedValley: t('Abandoned valley'),
      occupiedOasis: t('Occupied oasis'),
      unoccupiedOasis: t('Unoccupied oasis'),
      wilderness: t('Wilderness'),
    }),
    [t],
  );

  const troopMovementsByTileId = useMemo(() => {
    const iconSetsByTileId = new Map<number, Set<MapTroopMovementIconType>>();

    const addIcon = (tileId: number, icon: MapTroopMovementIconType) => {
      let icons = iconSetsByTileId.get(tileId);
      if (!icons) {
        icons = new Set<MapTroopMovementIconType>();
        iconSetsByTileId.set(tileId, icons);
      }
      icons.add(icon);
    };

    for (const movement of troopMovements) {
      if (movement.type === 'troopMovementAdventure') {
        continue;
      }

      const isOutgoing =
        movement.type === 'troopMovementReturn'
          ? movement.targetTileId !== currentVillage.tileId
          : movement.originatingTileId === currentVillage.tileId;
      const remoteTileId = isOutgoing
        ? movement.targetTileId
        : movement.originatingTileId;

      if (movement.type === 'troopMovementFindNewVillage') {
        addIcon(movement.targetTileId, 'findNewVillage');
        continue;
      }

      if (
        movement.type === 'troopMovementAttack' ||
        movement.type === 'troopMovementRaid' ||
        movement.type === 'troopMovementOasisOccupation'
      ) {
        addIcon(
          remoteTileId,
          isOutgoing
            ? 'offensiveMovementOutgoing'
            : 'offensiveMovementIncoming',
        );
        continue;
      }

      addIcon(
        remoteTileId,
        isOutgoing ? 'deploymentOutgoing' : 'deploymentIncoming',
      );
    }

    const result = new Map<number, MapTroopMovementIconType[]>();
    for (const [tileId, icons] of iconSetsByTileId) {
      result.set(tileId, [...icons]);
    }

    return result;
  }, [currentVillage.tileId, troopMovements]);

  const fixedGridData = useMemo(() => {
    return {
      map,
      gridSize,
      mapFilters,
      magnification,
      preferences,
      currentVillageTileId: currentVillage.tileId,
      highlightedTileId,
      tileLabels,
      getReputation,
      mapMarkersByTileId,
      troopMovementsByTileId,
      createMapMarker,
      deleteMapMarker,
      onClick: (tileId: number) => {
        if (didDragScroll.current) {
          didDragScroll.current = false;
          return;
        }

        const tile = map[tileId - 1];

        openModal(tile);
      },
    };
  }, [
    map,
    mapFilters,
    gridSize,
    magnification,
    currentVillage.tileId,
    highlightedTileId,
    tileLabels,
    openModal,
    preferences,
    getReputation,
    mapMarkersByTileId,
    troopMovementsByTileId,
    createMapMarker,
    deleteMapMarker,
  ]);

  const openMapSendTroopsModal = useCallback(
    (action: MapSendTroopsAction) => {
      closeTileModal();
      openSendTroopsModal(action);
    },
    [closeTileModal, openSendTroopsModal],
  );

  const openMapSendResourcesModal = useCallback(
    (action: MapSendResourcesAction) => {
      closeTileModal();
      openSendResourcesModal(action);
    },
    [closeTileModal, openSendResourcesModal],
  );

  const scheduleUrlSync = useCallback(
    (coords: Coordinates) => {
      if (typeof window === 'undefined') {
        return;
      }

      const clampedX = Math.min(
        halfSize,
        Math.max(-halfSize, Math.round(coords.x)),
      );
      const clampedY = Math.min(
        halfSize,
        Math.max(-halfSize, Math.round(coords.y)),
      );

      setDisplayedCenter((prev) =>
        prev.x === clampedX && prev.y === clampedY
          ? prev
          : { x: clampedX, y: clampedY },
      );

      if (urlSyncTimeoutRef.current !== null) {
        window.clearTimeout(urlSyncTimeoutRef.current);
      }

      urlSyncTimeoutRef.current = window.setTimeout(() => {
        urlSyncTimeoutRef.current = null;
        const url = new URL(window.location.href);
        const nextX = String(clampedX);
        const nextY = String(clampedY);

        if (
          url.searchParams.get('x') === nextX &&
          url.searchParams.get('y') === nextY
        ) {
          return;
        }

        url.searchParams.set('x', nextX);
        url.searchParams.set('y', nextY);
        window.history.replaceState(
          window.history.state,
          '',
          `${url.pathname}${url.search}${url.hash}`,
        );
      }, URL_SYNC_DEBOUNCE_MS);
    },
    [halfSize],
  );

  useEffect(() => {
    return () => {
      if (urlSyncTimeoutRef.current !== null) {
        window.clearTimeout(urlSyncTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const node = mapGrid?.element;
    if (!node) {
      return;
    }

    const controller = new AbortController();

    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) {
        return;
      }

      event.preventDefault();

      const { clientX, clientY } = event;

      dragStartPosition.current = {
        x: clientX,
        y: clientY,
      };
      lastPointerPosition.current = {
        x: clientX,
        y: clientY,
      };
      pendingDragScroll.current = null;
      didDragScroll.current = false;

      isScrolling.current = true;
      setIsDragScrolling(true);
    };

    node.addEventListener('mousedown', handleMouseDown, {
      signal: controller.signal,
      passive: false,
    });

    return () => {
      controller.abort();
    };
  }, [mapGrid]);

  const syncRulers = useCallback(
    (scrollX: number, scrollY: number) => {
      bottomMapRuler?.element?.scrollTo({
        left: scrollX + RULER_SIZE,
      });
      leftMapRuler?.element?.scrollTo({
        top: scrollY,
      });
    },
    [bottomMapRuler, leftMapRuler],
  );

  useWindowEvent('mousemove', ({ clientX, clientY }) => {
    const node = mapGrid?.element;

    if (!isScrolling.current || !node) {
      return;
    }

    const deltaX = clientX - lastPointerPosition.current.x;
    const deltaY = clientY - lastPointerPosition.current.y;

    const totalDeltaX = clientX - dragStartPosition.current.x;
    const totalDeltaY = clientY - dragStartPosition.current.y;

    if (Math.hypot(totalDeltaX, totalDeltaY) > DRAG_CLICK_THRESHOLD) {
      didDragScroll.current = true;
    }

    lastPointerPosition.current = {
      x: clientX,
      y: clientY,
    };

    const currentScroll = pendingDragScroll.current ?? {
      x: node.scrollLeft,
      y: node.scrollTop,
    };

    pendingDragScroll.current = {
      x: currentScroll.x - deltaX,
      y: currentScroll.y - deltaY,
    };

    if (dragScrollFrame.current !== null) {
      return;
    }

    dragScrollFrame.current = window.requestAnimationFrame(() => {
      dragScrollFrame.current = null;

      const nextScroll = pendingDragScroll.current;
      if (!nextScroll) {
        return;
      }

      pendingDragScroll.current = null;
      node.scrollLeft = nextScroll.x;
      node.scrollTop = nextScroll.y;
      syncRulers(nextScroll.x, nextScroll.y);
    });
  });

  const updateCurrentCenterTile = useCallback(
    (scrollX: number, scrollY: number) => {
      const nextX = (scrollX + mapWidth / 2) / tileSize - gridSize / 2;
      const nextY = gridSize / 2 - (scrollY + mapHeight / 2) / tileSize;
      currentCenterTile.current = { x: nextX, y: nextY };
      scheduleUrlSync({ x: nextX, y: nextY });
    },
    [tileSize, gridSize, mapWidth, mapHeight, scheduleUrlSync],
  );

  useWindowEvent('mouseup', () => {
    if (!isScrolling.current) {
      return;
    }

    const node = mapGrid?.element;

    if (node && pendingDragScroll.current) {
      node.scrollLeft = pendingDragScroll.current.x;
      node.scrollTop = pendingDragScroll.current.y;
      syncRulers(pendingDragScroll.current.x, pendingDragScroll.current.y);
      pendingDragScroll.current = null;
    }

    if (dragScrollFrame.current !== null) {
      window.cancelAnimationFrame(dragScrollFrame.current);
      dragScrollFrame.current = null;
    }

    isScrolling.current = false;
    setIsDragScrolling(false);

    if (node) {
      updateCurrentCenterTile(node.scrollLeft, node.scrollTop);
    }
  });

  const scrollLeft = useCallback(
    (tileX: number) => {
      return tileSize * (tileX + gridSize / 2) - mapWidth / 2;
    },
    [gridSize, mapWidth, tileSize],
  );

  const scrollTop = useCallback(
    (tileY: number) => {
      return tileSize * (-tileY + gridSize / 2) - mapHeight / 2;
    },
    [gridSize, mapHeight, tileSize],
  );

  const offsetX = scrollLeft(currentCenterTile.current.x);
  const offsetY = scrollTop(currentCenterTile.current.y);

  const syncScroll = useCallback(
    (scrollX: number, scrollY: number, behavior: ScrollBehavior = 'auto') => {
      mapGrid?.element?.scrollTo({
        left: scrollX,
        top: scrollY,
        behavior,
      });
      leftMapRuler?.element?.scrollTo({
        top: scrollY,
        behavior,
      });
      bottomMapRuler?.element?.scrollTo({
        left: scrollX + RULER_SIZE,
        behavior,
      });
    },
    [bottomMapRuler, leftMapRuler, mapGrid],
  );

  const panToCoordinates = useCallback(
    (
      coords: Coordinates,
      {
        behavior = 'smooth',
        highlight = false,
      }: { behavior?: ScrollBehavior; highlight?: boolean } = {},
    ) => {
      const clampedX = Math.min(
        halfSize,
        Math.max(-halfSize, Math.round(coords.x)),
      );
      const clampedY = Math.min(
        halfSize,
        Math.max(-halfSize, Math.round(coords.y)),
      );

      currentCenterTile.current = { x: clampedX, y: clampedY };
      syncScroll(scrollLeft(clampedX), scrollTop(clampedY), behavior);
      scheduleUrlSync({ x: clampedX, y: clampedY });

      if (highlight) {
        setHighlightedTileId(
          coordinatesToTileId({ x: clampedX, y: clampedY }, mapSize),
        );
      }
    },
    [halfSize, mapSize, scheduleUrlSync, scrollLeft, scrollTop, syncScroll],
  );

  const handleCenterCurrentVillage = useCallback(() => {
    setHighlightedTileId(null);
    panToCoordinates(currentVillage.coordinates, {
      behavior: 'smooth',
      highlight: false,
    });
  }, [currentVillage.coordinates, panToCoordinates]);

  const handleJumpToCoordinates = useCallback(
    (coords: Coordinates) => {
      panToCoordinates(coords, { behavior: 'smooth', highlight: true });
    },
    [panToCoordinates],
  );

  useWindowEvent('keydown', (event) => {
    if (
      isTileModalOpened ||
      isSendTroopsModalOpen ||
      isSendResourcesModalOpen ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      isEditableElement(document.activeElement)
    ) {
      return;
    }

    const key = event.key;

    if (key === 'ArrowUp' || key === 'w' || key === 'W') {
      event.preventDefault();
      panToCoordinates({
        x: currentCenterTile.current.x,
        y: currentCenterTile.current.y + KEYBOARD_PAN_STEP,
      });
      return;
    }

    if (key === 'ArrowDown' || key === 's' || key === 'S') {
      event.preventDefault();
      panToCoordinates({
        x: currentCenterTile.current.x,
        y: currentCenterTile.current.y - KEYBOARD_PAN_STEP,
      });
      return;
    }

    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      event.preventDefault();
      panToCoordinates({
        x: currentCenterTile.current.x - KEYBOARD_PAN_STEP,
        y: currentCenterTile.current.y,
      });
      return;
    }

    if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      event.preventDefault();
      panToCoordinates({
        x: currentCenterTile.current.x + KEYBOARD_PAN_STEP,
        y: currentCenterTile.current.y,
      });
      return;
    }

    if (key === '+' || key === '=') {
      event.preventDefault();
      increaseMagnification();
      return;
    }

    if (key === '-' || key === '_') {
      event.preventDefault();
      decreaseMagnification();
      return;
    }

    if (key === 'Home') {
      event.preventDefault();
      handleCenterCurrentVillage();
    }
  });

  const onScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      const { scrollTop: nextScrollTop, scrollLeft: nextScrollLeft } =
        event.currentTarget;

      if (isScrolling.current) {
        return;
      }

      syncRulers(nextScrollLeft, nextScrollTop);
      updateCurrentCenterTile(nextScrollLeft, nextScrollTop);
    },
    [syncRulers, updateCurrentCenterTile],
  );

  const isInitialRender = useRef<boolean>(true);

  useLayoutEffect(() => {
    syncScroll(offsetX, offsetY);
  }, [offsetX, offsetY, syncScroll]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: We intentionally only want to react on location.key and nothing else
  useEffect(() => {
    if (isInitialRender.current) {
      isInitialRender.current = false;
      return;
    }

    const scrollX = scrollLeft(startingX);
    const scrollY = scrollTop(startingY);

    syncScroll(scrollX, scrollY, 'smooth');

    currentCenterTile.current = { x: startingX, y: startingY };
    setDisplayedCenter({ x: startingX, y: startingY });
    setHighlightedTileId(
      hasExplicitUrlTarget
        ? coordinatesToTileId({ x: startingX, y: startingY }, mapSize)
        : null,
    );
  }, [location.key]);

  const renderTooltip = useCallback(
    ({
      activeAnchor,
    }: Parameters<NonNullable<ReactTooltipProps['render']>>[0]) => {
      const tileIdAttr = activeAnchor?.getAttribute('data-tile-id');

      if (!tileIdAttr) {
        return null;
      }

      const tileId = Number.parseInt(tileIdAttr, 10);

      if (!tileId) {
        return null;
      }

      const tile = map[tileId - 1];
      const mapMarker = mapMarkersByTileId.get(tileId);

      return (
        <Suspense fallback={null}>
          <TileTooltip
            mapMarker={mapMarker}
            tile={tile}
          />
        </Suspense>
      );
    },
    [map, mapMarkersByTileId],
  );

  return (
    <main
      ref={mapContainerRef}
      style={{ height: mapHeight }}
      className="relative w-full overflow-x-hidden overflow-y-hidden scrollbar-hidden"
    >
      <Dialog
        open={isTileModalOpened}
        onOpenChange={(open) => !open && closeTileModal()}
      >
        <Suspense fallback={null}>
          <TileDialog
            createMapMarker={(marker) => {
              createMapMarker(marker, { onSuccess: closeTileModal });
            }}
            deleteMapMarker={deleteMapMarker}
            mapMarkersByTileId={mapMarkersByTileId}
            tile={data!}
            onCenterTile={handleJumpToCoordinates}
            onClose={closeTileModal}
            onAttackOrRaid={(tile) => {
              const isOasis = tile.type === 'oasis';
              const isTargetUnoccupiedOasis =
                tile.type === 'oasis' && tile.owner === null;

              openMapSendTroopsModal({
                mode: 'attack-or-raid',
                offensiveAction: isOasis ? 'raid' : 'attack',
                isOffensiveActionSelectionEnabled: !isOasis,
                target: {
                  tileId: tile.id,
                  tribe: tile.owner?.tribe,
                  isUnoccupiedOasis: isTargetUnoccupiedOasis,
                  isOasis,
                },
              });
            }}
            onFoundNewVillage={(tile) => {
              openMapSendTroopsModal({
                mode: 'found-new-village',
                target: {
                  tileId: tile.id,
                },
              });
            }}
            onReinforceVillage={(tile) => {
              const isOasis = tile.type === 'oasis';
              openMapSendTroopsModal({
                mode: 'reinforcement',
                isRelocationEnabled: !isOasis,
                target: {
                  tileId: tile.id,
                  isOasis,
                },
              });
            }}
            onSendResources={(tile) => {
              openMapSendResourcesModal({
                targetVillage: {
                  id: tile.ownerVillage.id,
                  tileId: tile.id,
                  coordinates: tile.coordinates,
                  name: tile.ownerVillage.name,
                },
              });
            }}
          />
        </Suspense>
      </Dialog>
      <MapSendTroopsModal
        action={sendTroopsModalData}
        isOpen={isSendTroopsModalOpen}
        onClose={closeSendTroopsModal}
      />
      <MapSendResourcesModal
        action={sendResourcesModalData}
        isOpen={isSendResourcesModalOpen}
        onClose={closeSendResourcesModal}
      />
      <Tooltip
        anchorSelect="[data-tile-id]"
        className="text-xs!"
        closeEvents={{
          mouseleave: true,
        }}
        hidden={
          !isWiderThanLg ||
          !mapFilters.shouldShowTileTooltips ||
          isTileModalOpened ||
          isDragScrolling
        }
        render={renderTooltip}
      />
      <Grid
        key={tileSize}
        className={clsx(
          'scrollbar-hidden bg-[#8EBF64] transition-[height] duration-300 ease-out lg:transition-none',
          isDragScrolling ? 'cursor-grabbing' : 'cursor-grab',
        )}
        gridRef={setMapGrid}
        columnCount={gridSize}
        columnWidth={tileSize}
        rowCount={gridSize}
        rowHeight={tileSize}
        style={{
          height: mapHeight,
          width: mapWidth,
        }}
        cellComponent={Cell}
        cellProps={fixedGridData}
        onScroll={onScroll}
        overscanCount={isDragScrolling ? 0 : 1}
      />
      {/* Y-axis ruler */}
      <div className="absolute left-0 top-0 z-10 non-selectable pointer-events-none">
        <List
          className="scrollbar-hidden transition-[height] duration-300 ease-out lg:transition-none"
          listRef={setLeftMapRuler}
          rowHeight={tileSize}
          rowCount={gridSize}
          style={{
            height: Math.max(0, mapHeight - RULER_SIZE),
            width: RULER_SIZE,
          }}
          rowComponent={MapRulerCell}
          rowProps={{
            layout: 'vertical',
          }}
          overscanCount={1}
        />
      </div>
      {/* Ruler intersection corner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-10 size-5 border-t border-r border-border/50 bg-background/80 backdrop-blur-xs"
      />
      {/* X-axis ruler */}
      <div className="absolute bottom-0 left-5 z-10 non-selectable pointer-events-none">
        <Grid
          className="scrollbar-hidden will-change-scroll"
          gridRef={setBottomMapRuler}
          columnWidth={tileSize}
          columnCount={gridSize}
          rowHeight={RULER_SIZE}
          rowCount={1}
          style={{
            height: RULER_SIZE,
            width: Math.max(0, mapWidth - RULER_SIZE),
          }}
          cellComponent={MapRulerGridCell}
          cellProps={{
            layout: 'horizontal',
          }}
          overscanCount={1}
        />
      </div>
      <MapNavigationBar
        center={displayedCenter}
        halfSize={halfSize}
        onJumpToCoordinates={handleJumpToCoordinates}
        onCenterCurrentVillage={handleCenterCurrentVillage}
      />
      <MapFilters />
    </main>
  );
};

const MapPage = () => {
  const pageTitleSuffix = useGamePageTitleSuffix();

  const { t } = useTranslation();

  useEffect(() => {
    recordLastMainScreen('map');
  }, []);

  const title = `${t('Map')} | ${pageTitleSuffix}`;

  return (
    <PageContents>
      <title>{title}</title>
      <MapProvider>
        <MapPageContents />
      </MapProvider>
    </PageContents>
  );
};

export default MapPage;
