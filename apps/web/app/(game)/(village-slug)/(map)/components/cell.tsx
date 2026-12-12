import { clsx } from 'clsx';
import type { CellComponentProps } from 'react-window';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { MapFilters } from '@pillage-first/types/models/map-filters';
import type { MapMarker } from '@pillage-first/types/models/map-marker';
import type { Preferences } from '@pillage-first/types/models/preferences';
import { decodeGraphicsProperty } from '@pillage-first/utils/map';
import {
  BorderIndicator,
  type BorderIndicatorBorderVariant,
} from 'app/(game)/(village-slug)/components/border-indicator';
import {
  BORDER_TILES_OASIS_VARIANTS,
  type useMap,
} from 'app/(game)/(village-slug)/hooks/use-map';
import type { useReputations } from 'app/(game)/(village-slug)/hooks/use-reputations';
import { Icon } from 'app/components/icon';
import type { IconType } from 'app/components/icons/icons';
import { getOasisBonusIconType } from 'app/components/icons/utils/icons';
import cellStyles from './cell.module.scss';

type Tile = ReturnType<typeof useMap>['map'][0];

export type MapTroopMovementIconType = Extract<
  IconType,
  | 'deploymentOutgoing'
  | 'deploymentIncoming'
  | 'offensiveMovementOutgoing'
  | 'offensiveMovementIncoming'
  | 'findNewVillage'
>;

export type MapTileLabels = {
  abandonedValley: string;
  occupiedOasis: string;
  unoccupiedOasis: string;
  wilderness: string;
};

type CellBaseProps = {
  map: Tile[];
  gridSize: number;
  mapFilters: MapFilters;
  magnification: number;
  preferences: Preferences;
  currentVillageTileId: number;
  highlightedTileId: number | null;
  tileLabels: MapTileLabels;
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  troopMovementsByTileId: ReadonlyMap<number, MapTroopMovementIconType[]>;
  createMapMarker: (args: {
    tileId: number;
    description: string;
    color: MapMarker['color'];
    icon: MapMarker['icon'];
  }) => void;
  deleteMapMarker: (args: { tileId: number }) => void;
  onClick: (tileId: number) => void;
  getReputation: ReturnType<typeof useReputations>['getReputation'];
};

const wheatFields = new Set(['00018', '11115', '3339']);

const troopMovementBorderVariant: Record<
  MapTroopMovementIconType,
  BorderIndicatorBorderVariant
> = {
  deploymentOutgoing: 'yellow',
  deploymentIncoming: 'green',
  offensiveMovementOutgoing: 'orange',
  offensiveMovementIncoming: 'red',
  findNewVillage: 'blue',
};

type CellIconsProps = CellBaseProps & {
  tile: NonNullable<Tile>;
};

const CellIcons = (props: CellIconsProps) => {
  const { tile, mapFilters, magnification } = props;
  const { shouldShowOasisIcons, shouldShowWheatFields } = mapFilters;

  const tileIconClasses = clsx(
    cellStyles['tile-icon'],
    cellStyles[`tile-icon-magnification-${magnification}`],
  );

  if (
    shouldShowWheatFields &&
    tile.type === 'free' &&
    wheatFields.has(tile.attributes.resourceFieldComposition)
  ) {
    return (
      <BorderIndicator
        className={tileIconClasses}
        variant="yellow"
      >
        <Icon
          type="wheat"
          shouldShowTooltip={false}
        />
      </BorderIndicator>
    );
  }

  if (
    shouldShowOasisIcons &&
    tile.type === 'oasis' &&
    tile.attributes.bonusType !== null
  ) {
    const { oasisResource } = decodeGraphicsProperty(
      tile.attributes.oasisGraphics,
    );

    const oasisVariant: BorderIndicatorBorderVariant =
      tile.owner?.id === PLAYER_ID
        ? 'blue'
        : tile.owner !== null
          ? 'red'
          : 'green';

    return (
      <BorderIndicator
        className={tileIconClasses}
        variant={oasisVariant}
      >
        <Icon
          type={getOasisBonusIconType(oasisResource, tile.attributes.bonusType)}
          shouldShowTooltip={false}
        />
      </BorderIndicator>
    );
  }

  return null;
};

const getTileClassNames = (
  tile: NonNullable<Tile>,
  getReputation: CellBaseProps['getReputation'],
  magnification: number,
  shouldShowFactionReputation: boolean,
): string => {
  if (tile.type === 'free' && tile.owner === null) {
    const { resourceFieldComposition } = tile.attributes;
    return clsx(
      cellStyles.tile,
      cellStyles[`unoccupied-tile-${resourceFieldComposition}`],
    );
  }

  if (
    tile.type === 'free' &&
    tile.owner !== null &&
    tile.ownerVillage !== null
  ) {
    const { faction, tribe } = tile.owner;
    const population = tile.ownerVillage.population;
    const villageSize =
      population < 250 ? 'sm' : population < 750 ? 'md' : 'lg';
    const reputationLevel =
      faction === 'player' ? 'player' : getReputation(faction).reputationLevel;

    return clsx(
      cellStyles.tile,
      cellStyles['occupied-tile'],
      cellStyles[`occupied-tile-${tribe}-${villageSize}`],
      cellStyles[`occupied-tile-magnification-${magnification}`],
      shouldShowFactionReputation &&
        cellStyles[`occupied-tile-reputation-${reputationLevel}`],
    );
  }

  if (tile.type === 'oasis') {
    const { oasisResource, oasisGroup, oasisGroupPositions, variant } =
      decodeGraphicsProperty(tile.attributes.oasisGraphics);

    return clsx(
      cellStyles.tile,
      cellStyles[
        `oasis-tile-${oasisResource}-${oasisGroup}-${oasisGroupPositions}-${variant}`
      ],
    );
  }

  return '';
};

const getTileAriaLabel = (tile: NonNullable<Tile>, labels: MapTileLabels) => {
  const coords = `(${tile.coordinates.x}|${tile.coordinates.y})`;

  if (tile.type === 'oasis') {
    if (tile.attributes.bonusType === null) {
      return `${coords} ${labels.wilderness}`;
    }

    return tile.owner !== null
      ? `${coords} ${labels.occupiedOasis}`
      : `${coords} ${labels.unoccupiedOasis}`;
  }

  if (tile.ownerVillage !== null) {
    return `${coords} ${tile.ownerVillage.name}`;
  }

  return `${coords} ${labels.abandonedValley}`;
};

export const Cell = ({
  ariaAttributes,
  style,
  rowIndex,
  columnIndex,
  map,
  gridSize,
  mapFilters,
  magnification,
  currentVillageTileId,
  highlightedTileId,
  tileLabels,
  troopMovementsByTileId,
  onClick,
  getReputation,
  ...cellProps
}: CellComponentProps<CellBaseProps>) => {
  const tileIndex = gridSize * rowIndex + columnIndex;
  const tileId = tileIndex + 1;

  const tile = map[tileIndex];
  const isBorderTile =
    tile.type === 'oasis' &&
    tile.attributes.bonusType === null &&
    BORDER_TILES_OASIS_VARIANTS.has(tile.attributes.oasisGraphics);

  if (isBorderTile) {
    return (
      <div
        aria-hidden="true"
        style={style}
        className={clsx(
          cellStyles.tile,
          cellStyles[`border-tile-${tile.attributes.oasisGraphics}`],
        )}
      />
    );
  }

  const marker = cellProps.mapMarkersByTileId.get(tile.id);
  const troopMovementIcons = mapFilters.shouldShowTroopMovements
    ? troopMovementsByTileId.get(tile.id)
    : undefined;
  const isCurrentVillage = tile.id === currentVillageTileId;
  const isHighlighted = highlightedTileId === tile.id;

  const className = getTileClassNames(
    tile,
    getReputation,
    magnification,
    mapFilters.shouldShowFactionReputation,
  );

  return (
    <button
      {...ariaAttributes}
      aria-label={getTileAriaLabel(tile, tileLabels)}
      onClick={() => onClick(tileId)}
      type="button"
      style={style}
      data-tile-id={tileId}
      className={clsx(
        className,
        'focus-visible:z-30 focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2',
      )}
    >
      {isCurrentVillage && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[1px] ring-2 ring-inset ring-sky-400/90 shadow-[inset_0_0_8px_rgba(56,189,248,0.45)]"
        />
      )}
      {isHighlighted && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[1px] ring-2 ring-inset ring-amber-400 shadow-[inset_0_0_12px_rgba(251,191,36,0.65)] animate-pulse"
        />
      )}
      {troopMovementIcons && troopMovementIcons.length > 0 && (
        <span
          className={clsx(
            'flex items-center gap-0.5',
            cellStyles['troop-movements'],
            cellStyles[`troop-movements-magnification-${magnification}`],
          )}
        >
          {troopMovementIcons.map((movementIcon) => (
            <BorderIndicator
              key={movementIcon}
              size="compact"
              variant={troopMovementBorderVariant[movementIcon]}
            >
              <Icon
                type={movementIcon}
                className="size-3"
                shouldShowTooltip={false}
              />
            </BorderIndicator>
          ))}
        </span>
      )}
      {marker && (
        <span
          className={clsx(
            'inline-flex items-center justify-center rounded-full bg-black/45 p-0.5',
            cellStyles['map-marker'],
            cellStyles[`map-marker-magnification-${magnification}`],
          )}
        >
          <Icon
            className="size-3.5 md:size-5"
            style={{ color: marker.color }}
            type={marker.icon}
            shouldShowTooltip={false}
          />
        </span>
      )}
      <CellIcons
        tile={tile}
        map={map}
        gridSize={gridSize}
        mapFilters={mapFilters}
        magnification={magnification}
        currentVillageTileId={currentVillageTileId}
        highlightedTileId={highlightedTileId}
        tileLabels={tileLabels}
        troopMovementsByTileId={troopMovementsByTileId}
        onClick={onClick}
        getReputation={getReputation}
        {...cellProps}
      />
    </button>
  );
};
