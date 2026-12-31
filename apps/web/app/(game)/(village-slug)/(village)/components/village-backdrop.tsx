import { memo } from 'react';
import type { Building } from '@pillage-first/types/models/building';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import {
  getBackdropIllustrationSrc,
  getVillageWallForegroundSrc,
} from 'app/(game)/utils/building-illustration-src';
import { useCachedAssetVersion } from 'app/utils/pocket-asset-preloader';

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

const framedWallFgClassName =
  'pointer-events-none absolute inset-0 z-70 size-full rounded-2xl object-cover select-none';
const fullBleedWallFgClassName =
  'pointer-events-none absolute inset-0 z-70 size-full object-cover select-none';

type BackdropWithWallProps = {
  fullBleed?: boolean;
  tribe?: Tribe;
  wallLevel: number;
};

export const ResourcesBackdrop = memo(
  ({
    fullBleed = false,
    tribe: tribeProp,
    wallLevel,
  }: BackdropWithWallProps) => {
    useCachedAssetVersion();
    const activeTribe = useTribe();
    const tribe = tribeProp ?? activeTribe;
    const src = getBackdropIllustrationSrc('valley', { tribe, wallLevel });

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
  ({
    fullBleed = false,
    tribe: tribeProp,
    wallLevel,
  }: BackdropWithWallProps) => {
    useCachedAssetVersion();
    const activeTribe = useTribe();
    const tribe = tribeProp ?? activeTribe;
    const src = getBackdropIllustrationSrc('village', { tribe, wallLevel });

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

export const VillageWallForeground = memo(
  ({
    fullBleed = false,
    tribe: tribeProp,
    wallLevel,
  }: BackdropWithWallProps) => {
    useCachedAssetVersion();
    const activeTribe = useTribe();
    const tribe = tribeProp ?? activeTribe;
    const src = getVillageWallForegroundSrc({ tribe, wallLevel });

    if (!src) {
      return null;
    }

    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={fullBleed ? fullBleedWallFgClassName : framedWallFgClassName}
      />
    );
  },
);
