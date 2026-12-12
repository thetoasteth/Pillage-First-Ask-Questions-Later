import { memo, type ReactNode } from 'react';
import type { BuildingId } from '@pillage-first/types/models/building';

type BuildingIllustrationProps = {
  buildingId: BuildingId;
  level: number;
  fieldId?: number;
  className?: string;
};

/* ============================================================
 * RESOURCE BIOME ZONES — Soft watercolor feathered terrain PNGs
 * ============================================================ */

const ResourceBiomePatch = ({ href }: { href: string }) => (
  <image
    href={href}
    x="0"
    y="0"
    width="100"
    height="100"
    preserveAspectRatio="xMidYMid meet"
  />
);

/* ============================================================
 * VILLAGE BUILDING SPRITES — Hand-painted transparent PNGs
 * ============================================================ */

const PaintedBuildingSprite = ({ href }: { href: string }) => (
  <image
    href={href}
    x="0"
    y="0"
    width="100"
    height="100"
    preserveAspectRatio="xMidYMid meet"
  />
);

/* ============================================================
 * GATEHOUSE WALL MARKER — The perimeter wall IS the visual
 * ============================================================ */

const GatehouseWallMarker = ({ level }: { level: number }) => (
  <>
    <circle
      cx="50"
      cy="50"
      r="24"
      fill="#292524"
      opacity={level > 0 ? 0.35 : 0.5}
      stroke="#fde68a"
      strokeWidth="2"
      strokeOpacity={level > 0 ? 0.55 : 0.75}
    />
    <path
      d="M 38 59 L 38 44 L 43 44 L 43 47 L 47 47 L 47 44 L 53 44 L 53 47 L 57 47 L 57 44 L 62 44 L 62 59 Z"
      fill="#fef3c7"
      opacity="0.92"
    />
    <path
      d="M 46 59 L 46 52 Q 50 48.5 54 52 L 54 59 Z"
      fill="#292524"
    />
  </>
);

const renderBuildingArtwork = (
  buildingId: BuildingId,
  level: number,
): ReactNode => {
  const isResourceField =
    buildingId === 'WOODCUTTER' ||
    buildingId === 'CLAY_PIT' ||
    buildingId === 'IRON_MINE' ||
    buildingId === 'WHEAT_FIELD';

  const isWall =
    buildingId === 'ROMAN_WALL' ||
    buildingId === 'GAUL_WALL' ||
    buildingId === 'TEUTONIC_WALL' ||
    buildingId === 'HUN_WALL' ||
    buildingId === 'EGYPTIAN_WALL' ||
    buildingId === 'SPARTAN_WALL' ||
    buildingId === 'NATURE_WALL' ||
    buildingId === 'NATAR_WALL';

  if (isWall) {
    return <GatehouseWallMarker level={level} />;
  }

  if (!isResourceField && level === 0) {
    return (
      <PaintedBuildingSprite href="/illustrations/building-scaffolding.png" />
    );
  }

  switch (buildingId) {
    case 'WOODCUTTER':
      return <ResourceBiomePatch href="/illustrations/biome-wood.png" />;
    case 'CLAY_PIT':
      return <ResourceBiomePatch href="/illustrations/biome-clay.png" />;
    case 'IRON_MINE':
      return <ResourceBiomePatch href="/illustrations/biome-iron.png" />;
    case 'WHEAT_FIELD':
      return <ResourceBiomePatch href="/illustrations/biome-wheat.png" />;
    case 'MAIN_BUILDING':
      return <PaintedBuildingSprite href="/illustrations/building-main.png" />;
    case 'WAREHOUSE':
    case 'GREAT_WAREHOUSE':
      return (
        <PaintedBuildingSprite href="/illustrations/building-warehouse.png" />
      );
    case 'GRANARY':
    case 'GREAT_GRANARY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-granary.png" />
      );
    case 'BARRACKS':
    case 'GREAT_BARRACKS':
      return (
        <PaintedBuildingSprite href="/illustrations/building-barracks.png" />
      );
    case 'STABLE':
    case 'GREAT_STABLE':
    case 'HORSE_DRINKING_TROUGH':
      return (
        <PaintedBuildingSprite href="/illustrations/building-stable.png" />
      );
    case 'MARKETPLACE':
    case 'TRADE_OFFICE':
      return (
        <PaintedBuildingSprite href="/illustrations/building-marketplace.png" />
      );
    case 'RALLY_POINT':
    case 'TOURNAMENT_SQUARE':
      return (
        <PaintedBuildingSprite href="/illustrations/building-rally-point.png" />
      );
    case 'WORKSHOP':
    case 'STONEMASON':
      return (
        <PaintedBuildingSprite href="/illustrations/building-workshop.png" />
      );
    case 'ACADEMY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-academy.png" />
      );
    case 'SMITHY':
    case 'IRON_FOUNDRY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-smithy.png" />
      );
    case 'BAKERY':
    case 'BRICKYARD':
      return (
        <PaintedBuildingSprite href="/illustrations/building-bakery.png" />
      );
    case 'RESIDENCE':
    case 'COMMAND_CENTER':
      return (
        <PaintedBuildingSprite href="/illustrations/building-residence.png" />
      );
    case 'HEROS_MANSION':
      return (
        <PaintedBuildingSprite href="/illustrations/building-heros-mansion.png" />
      );
    case 'GATHERERS_HUT':
      return (
        <PaintedBuildingSprite href="/illustrations/building-gatherers-hut.png" />
      );
    case 'SAWMILL':
      return (
        <PaintedBuildingSprite href="/illustrations/building-sawmill.png" />
      );
    case 'HUNTERS_LODGE':
    case 'TRAPPER':
      return (
        <PaintedBuildingSprite href="/illustrations/building-hunters-lodge.png" />
      );
    case 'GRAIN_MILL':
      return (
        <PaintedBuildingSprite href="/illustrations/building-grain-mill.png" />
      );
    case 'CRANNY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-cranny.png" />
      );
    case 'ROMAN_WALL':
    case 'GAUL_WALL':
    case 'TEUTONIC_WALL':
    case 'HUN_WALL':
    case 'EGYPTIAN_WALL':
    case 'SPARTAN_WALL':
    case 'NATURE_WALL':
    case 'NATAR_WALL':
      return <GatehouseWallMarker level={level} />;
    case 'HOSPITAL':
    case 'ASCLEPEION':
      return (
        <PaintedBuildingSprite href="/illustrations/building-hospital.png" />
      );
    case 'WATERWORKS':
      return (
        <PaintedBuildingSprite href="/illustrations/building-waterworks.png" />
      );
    case 'BREWERY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-brewery.png" />
      );
    case 'TREASURY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-treasury.png" />
      );
    case 'EMBASSY':
      return (
        <PaintedBuildingSprite href="/illustrations/building-embassy.png" />
      );
    case 'TOWN_HALL':
      return (
        <PaintedBuildingSprite href="/illustrations/building-town-hall.png" />
      );
  }
};

// Explicit horizontal mirroring for resource slots so lighting and hillsides match the valley
// (notably keeping eastern mines 7, 10, 11 facing the same ridge while varying adjacent woods/clay/wheat)
const MIRRORED_RESOURCE_FIELD_IDS = new Set([2, 3, 4, 6, 8, 12, 14]);

export const BuildingIllustration = memo(
  ({ buildingId, level, fieldId, className }: BuildingIllustrationProps) => {
    const shouldMirror =
      fieldId !== undefined && MIRRORED_RESOURCE_FIELD_IDS.has(fieldId);

    return (
      <svg
        viewBox="0 0 100 100"
        overflow="visible"
        aria-hidden="true"
        className={className}
      >
        <g
          transform={
            shouldMirror ? 'translate(100, 0) scale(-1, 1)' : undefined
          }
        >
          {renderBuildingArtwork(buildingId, level)}
        </g>
      </svg>
    );
  },
);
