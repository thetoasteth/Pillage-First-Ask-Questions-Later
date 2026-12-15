import { memo, type ReactNode } from 'react';
import type { BuildingId } from '@pillage-first/types/models/building';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import { useCachedAssetVersion } from 'app/utils/pocket-asset-preloader';

type BuildingIllustrationProps = {
  buildingId: BuildingId;
  level: number;
  fieldId?: number;
  flipped?: boolean;
  highRes?: boolean;
  tribe?: Tribe;
  className?: string;
};

/* ============================================================
 * ILLUSTRATED SPRITES — Transparent PNGs for biomes & buildings
 * ============================================================ */

const IllustratedSprite = ({ href }: { href: string }) => (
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
  highRes = false,
  tribe?: Tribe,
): ReactNode => {
  const src = getBuildingIllustrationSrc(buildingId, { level, highRes, tribe });

  if (!src) {
    return <GatehouseWallMarker level={level} />;
  }

  return <IllustratedSprite href={src} />;
};

// Explicit horizontal mirroring for resource slots so lighting and hillsides match the valley
// (notably keeping eastern mines 7, 10, 11 facing the same ridge while varying adjacent woods/clay/wheat)
const MIRRORED_RESOURCE_FIELD_IDS = new Set([2, 3, 4, 6, 8, 12, 14, 18]);

export const BuildingIllustration = memo(
  ({
    buildingId,
    level,
    fieldId,
    flipped = false,
    highRes = false,
    tribe: tribeProp,
    className,
  }: BuildingIllustrationProps) => {
    useCachedAssetVersion();
    const activeTribe = useTribe();
    const tribe = tribeProp ?? activeTribe;
    const shouldMirror =
      flipped ||
      (fieldId !== undefined && MIRRORED_RESOURCE_FIELD_IDS.has(fieldId));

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
          {renderBuildingArtwork(buildingId, level, highRes, tribe)}
        </g>
      </svg>
    );
  },
);
