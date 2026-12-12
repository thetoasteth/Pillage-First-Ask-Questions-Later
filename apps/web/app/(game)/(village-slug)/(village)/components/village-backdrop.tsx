import { memo } from 'react';
import type { Building } from '@pillage-first/types/models/building';
import { resolveCachedAssetUrl } from 'app/utils/pocket-asset-preloader';

const wallBuildingIds = new Set<Building['id']>([
  'ROMAN_WALL',
  'GAUL_WALL',
  'TEUTONIC_WALL',
  'HUN_WALL',
  'EGYPTIAN_WALL',
  'SPARTAN_WALL',
  'NATURE_WALL',
  'NATAR_WALL',
]);

export const isWallBuilding = (buildingId: Building['id']): boolean =>
  wallBuildingIds.has(buildingId);

const framedBackdropClassName =
  'pointer-events-none absolute inset-0 size-full rounded-2xl border border-border/80 object-cover shadow-lg select-none';
const fullBleedBackdropClassName =
  'pointer-events-none absolute inset-0 size-full object-cover select-none';

type BackdropWithWallProps = {
  fullBleed?: boolean;
  wallLevel: number;
};

export const ResourcesBackdrop = memo(
  ({ fullBleed = false, wallLevel }: BackdropWithWallProps) => {
    const src = resolveCachedAssetUrl(
      wallLevel > 0
        ? '/illustrations/valley-backdrop.jpg'
        : '/illustrations/valley-backdrop-unwalled.jpg',
    );

    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={
          fullBleed ? fullBleedBackdropClassName : framedBackdropClassName
        }
      />
    );
  },
);

export const VillageBackdrop = memo(
  ({ fullBleed = false, wallLevel }: BackdropWithWallProps) => {
    const src = resolveCachedAssetUrl(
      wallLevel > 0
        ? '/illustrations/village-backdrop.jpg'
        : '/illustrations/village-backdrop-unwalled.jpg',
    );

    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={
          fullBleed ? fullBleedBackdropClassName : framedBackdropClassName
        }
      />
    );
  },
);
