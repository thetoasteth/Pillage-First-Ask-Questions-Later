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

/* ============================================================
 * ADDITIONAL VILLAGE BUILDINGS (SVG fallbacks)
 * ============================================================ */

const WorkshopIllustration = () => (
  <>
    <rect
      x="66"
      y="20"
      width="10"
      height="26"
      rx="1.5"
      fill="#8c867d"
    />
    <rect
      x="20"
      y="44"
      width="29"
      height="32"
      rx="2"
      fill="#cfc7b8"
    />
    <rect
      x="49"
      y="44"
      width="29"
      height="32"
      rx="2"
      fill="#b5ada0"
    />
    <polygon
      points="15,46 49,25 49,46"
      fill="#856e5a"
    />
    <polygon
      points="49,25 83,46 49,46"
      fill="#695544"
    />
    <circle
      cx="49"
      cy="60"
      r="10"
      fill="#b57d45"
    />
    <circle
      cx="49"
      cy="60"
      r="5.5"
      fill="#cfc7b8"
    />
    <circle
      cx="49"
      cy="60"
      r="3"
      fill="#694626"
    />
  </>
);

const AcademyIllustration = () => (
  <>
    <rect
      x="18"
      y="70"
      width="64"
      height="6"
      rx="1.5"
      fill="#d6cebe"
    />
    <rect
      x="23"
      y="43"
      width="27"
      height="27"
      fill="#f2ece0"
    />
    <rect
      x="50"
      y="43"
      width="27"
      height="27"
      fill="#ded7c8"
    />
    {[29, 43, 57, 71].map((x) => (
      <rect
        key={x}
        x={x - 2.2}
        y="44"
        width="4.4"
        height="26"
        rx="1"
        fill="#faf6ee"
      />
    ))}
    <path
      d="M 35 34 Q 50 15 65 34 Z"
      fill="#5e87a3"
    />
    <polygon
      points="17,44 50,28 50,44"
      fill="#ebe4d5"
    />
    <polygon
      points="50,28 83,44 50,44"
      fill="#d4ccbc"
    />
  </>
);

const SmithyIllustration = () => (
  <>
    <rect
      x="63"
      y="18"
      width="11"
      height="30"
      rx="1.5"
      fill="#6e6b68"
    />
    <circle
      cx="72"
      cy="12"
      r="5"
      fill="#d9d4ce"
      opacity="0.65"
    />
    <rect
      x="20"
      y="45"
      width="29"
      height="31"
      rx="2"
      fill="#948f8a"
    />
    <rect
      x="49"
      y="45"
      width="29"
      height="31"
      rx="2"
      fill="#7a7571"
    />
    <polygon
      points="15,47 49,28 49,47"
      fill="#635f5c"
    />
    <polygon
      points="49,28 83,47 49,47"
      fill="#4d4a47"
    />
    <path
      d="M 32 76 L 32 59 Q 42 52 52 59 L 52 76 Z"
      fill="#eb7626"
    />
    <path
      d="M 36 76 L 36 63 Q 42 58 48 63 L 48 76 Z"
      fill="#ffd966"
    />
    <path
      d="M 59 74 L 74 74 L 72 68 L 76 64 L 58 64 L 61 68 Z"
      fill="#3d4247"
    />
  </>
);

const ResidenceIllustration = () => (
  <>
    <rect
      x="20"
      y="46"
      width="56"
      height="30"
      rx="2"
      fill="#f0e7d5"
    />
    <rect
      x="62"
      y="28"
      width="18"
      height="48"
      rx="2"
      fill="#dfd4be"
    />
    <polygon
      points="59,30 71,12 71,30"
      fill="#5282a3"
    />
    <polygon
      points="71,12 83,30 71,30"
      fill="#3d6682"
    />
    <polygon
      points="15,48 41,28 41,48"
      fill="#c4513d"
    />
    <polygon
      points="41,28 65,48 41,48"
      fill="#9e3d2c"
    />
    <path
      d="M 35 76 L 35 61 Q 41 56 47 61 L 47 76 Z"
      fill="#6b4a2e"
    />
  </>
);

const HerosMansionIllustration = () => (
  <>
    <rect
      x="22"
      y="42"
      width="28"
      height="34"
      rx="2"
      fill="#f0e7d5"
    />
    <rect
      x="50"
      y="42"
      width="28"
      height="34"
      rx="2"
      fill="#d9ceba"
    />
    <polygon
      points="16,44 50,18 50,44"
      fill="#834c91"
    />
    <polygon
      points="50,18 84,44 50,44"
      fill="#633670"
    />
    <polygon
      points="50,36 53,43 60,43 54.5,47.5 56.5,54 50,50 43.5,54 45.5,47.5 40,43 47,43"
      fill="#f5c647"
    />
    <path
      d="M 44 76 L 44 63 Q 50 58 56 63 L 56 76 Z"
      fill="#6b4a2e"
    />
  </>
);

const GatherersHutIllustration = () => (
  <>
    <rect
      x="26"
      y="48"
      width="23"
      height="28"
      rx="2"
      fill="#e8d8b7"
    />
    <rect
      x="49"
      y="48"
      width="23"
      height="28"
      rx="2"
      fill="#d1c09d"
    />
    <path
      d="M 18 50 Q 49 18 80 50 Z"
      fill="#7ea143"
    />
    <path
      d="M 49 34 Q 66 36 80 50 L 49 50 Z"
      fill="#628031"
    />
    <rect
      x="43"
      y="58"
      width="12"
      height="18"
      rx="1.5"
      fill="#755032"
    />
    <ellipse
      cx="29"
      cy="74"
      rx="6.5"
      ry="4.5"
      fill="#d49c50"
    />
    <ellipse
      cx="71"
      cy="74"
      rx="6.5"
      ry="4.5"
      fill="#bd8740"
    />
  </>
);

const HuntersLodgeIllustration = () => (
  <>
    <rect
      x="22"
      y="46"
      width="28"
      height="30"
      rx="2"
      fill="#b5804d"
    />
    <rect
      x="50"
      y="46"
      width="28"
      height="30"
      rx="2"
      fill="#99683b"
    />
    <polygon
      points="16,48 50,22 50,48"
      fill="#5e873e"
    />
    <polygon
      points="50,22 84,48 50,48"
      fill="#45692b"
    />
    <path
      d="M 42 36 Q 46 43 50 43 Q 54 43 58 36 M 45 38 L 43 32 M 55 38 L 57 32"
      fill="none"
      stroke="#f7ebd2"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect
      x="44"
      y="58"
      width="12"
      height="18"
      rx="1.5"
      fill="#5c3b20"
    />
  </>
);

const GrainMillIllustration = () => (
  <>
    <polygon
      points="33,76 40,34 50,34 50,76"
      fill="#f0e7d5"
    />
    <polygon
      points="50,34 60,34 67,76 50,76"
      fill="#d9ceba"
    />
    <polygon
      points="37,35 50,20 50,35"
      fill="#b55d3c"
    />
    <polygon
      points="50,20 63,35 50,35"
      fill="#8f452a"
    />
    <g
      stroke="#855a34"
      strokeWidth="2.6"
      strokeLinecap="round"
    >
      <line
        x1="24"
        y1="20"
        x2="76"
        y2="60"
      />
      <line
        x1="76"
        y1="20"
        x2="24"
        y2="60"
      />
    </g>
    <circle
      cx="50"
      cy="40"
      r="4"
      fill="#6b4626"
    />
  </>
);

const CrannyIllustration = () => (
  <>
    <path
      d="M 16 74 Q 50 32 84 74 Z"
      fill="#6f9446"
    />
    <path
      d="M 50 53 Q 68 55 84 74 L 50 74 Z"
      fill="#567834"
    />
    <path
      d="M 38 74 L 38 58 Q 50 49 62 58 L 62 74 Z"
      fill="#8f6036"
    />
    <circle
      cx="56"
      cy="66"
      r="2.2"
      fill="#f0c456"
    />
  </>
);

const CivicHallIllustration = ({
  roofLit,
  roofShade,
  accentColor,
}: {
  roofLit: string;
  roofShade: string;
  accentColor: string;
}) => (
  <>
    <rect
      x="20"
      y="43"
      width="30"
      height="33"
      rx="2"
      fill="#f0e7d5"
    />
    <rect
      x="50"
      y="43"
      width="30"
      height="33"
      rx="2"
      fill="#d9ceba"
    />
    <polygon
      points="14,45 50,20 50,45"
      fill={roofLit}
    />
    <polygon
      points="50,20 86,45 50,45"
      fill={roofShade}
    />
    <circle
      cx="50"
      cy="36"
      r="5.5"
      fill={accentColor}
    />
    <path
      d="M 43 76 L 43 60 Q 50 55 57 60 L 57 76 Z"
      fill="#6b4a2e"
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
      return <WorkshopIllustration />;
    case 'ACADEMY':
      return <AcademyIllustration />;
    case 'SMITHY':
    case 'IRON_FOUNDRY':
    case 'BRICKYARD':
    case 'BAKERY':
      return <SmithyIllustration />;
    case 'RESIDENCE':
    case 'COMMAND_CENTER':
      return <ResidenceIllustration />;
    case 'HEROS_MANSION':
      return <HerosMansionIllustration />;
    case 'GATHERERS_HUT':
    case 'SAWMILL':
      return <GatherersHutIllustration />;
    case 'HUNTERS_LODGE':
    case 'TRAPPER':
      return <HuntersLodgeIllustration />;
    case 'GRAIN_MILL':
      return <GrainMillIllustration />;
    case 'CRANNY':
      return <CrannyIllustration />;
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
        <CivicHallIllustration
          roofLit="#4e9483"
          roofShade="#376e61"
          accentColor="#faf7f0"
        />
      );
    case 'WATERWORKS':
      return (
        <CivicHallIllustration
          roofLit="#488cb5"
          roofShade="#32698c"
          accentColor="#b8e4f5"
        />
      );
    case 'BREWERY':
      return (
        <CivicHallIllustration
          roofLit="#bd7935"
          roofShade="#945b23"
          accentColor="#f7ce5c"
        />
      );
    case 'TREASURY':
      return (
        <CivicHallIllustration
          roofLit="#b89230"
          roofShade="#8f6f1f"
          accentColor="#ffe585"
        />
      );
    case 'EMBASSY':
      return (
        <CivicHallIllustration
          roofLit="#5076a6"
          roofShade="#3a5982"
          accentColor="#edd06b"
        />
      );
    case 'TOWN_HALL':
      return (
        <CivicHallIllustration
          roofLit="#a84949"
          roofShade="#823434"
          accentColor="#fae8ad"
        />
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
