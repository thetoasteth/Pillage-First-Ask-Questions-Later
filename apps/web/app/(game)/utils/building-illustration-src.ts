import type { BuildingId } from '@pillage-first/types/models/building';
import type { Tribe } from '@pillage-first/types/models/tribe';
import {
  getTribeIllustrationPackChain,
  resolveCachedAssetUrl,
} from 'app/utils/pocket-asset-preloader';

type GetBuildingIllustrationSrcOptions = {
  level?: number;
  highRes?: boolean;
  tribe?: Tribe;
};

type GetBackdropIllustrationSrcOptions = {
  wallLevel: number;
  tribe?: Tribe;
};

/**
 * Filenames that have dedicated tribe-themed overrides under
 * `/illustrations/tribes/<tribe>/` (plus `full/` for WebP illustrations).
 * Resolution walks `getTribeIllustrationPackChain(tribe)` (allowing cross-tribe
 * sharing such as Spartans reusing Roman Mediterranean assets) and falls back
 * seamlessly to the default European set under `/illustrations/` with zero 404s.
 */
export const TRIBE_ILLUSTRATION_OVERRIDES: Partial<
  Record<Tribe, ReadonlySet<string>>
> = {
  egyptians: new Set([
    'valley-backdrop.jpg',
    'valley-backdrop-fg.webp',
    'valley-backdrop-unwalled.jpg',
    'valley-backdrop-unwalled-fg.webp',
    'village-backdrop.jpg',
    'village-backdrop-unwalled.jpg',
    'village-backdrop-wall-fg.webp',
    'building-scaffolding.webp',
    'building-main.webp',
    'building-warehouse.webp',
    'building-great-warehouse.webp',
    'building-granary.webp',
    'building-great-granary.webp',
    'building-barracks.webp',
    'building-great-barracks.webp',
    'building-stable.webp',
    'building-great-stable.webp',
    'building-marketplace.webp',
    'building-trade-office.webp',
    'building-rally-point.webp',
    'building-tournament-square.webp',
    'building-workshop.webp',
    'building-stonemason.webp',
    'building-academy.webp',
    'building-smithy.webp',
    'building-iron-foundry.webp',
    'building-bakery.webp',
    'building-brickyard.webp',
    'building-residence.webp',
    'building-heros-mansion.webp',
    'building-gatherers-hut.webp',
    'building-sawmill.webp',
    'building-hunters-lodge.webp',
    'building-grain-mill.webp',
    'building-cranny.webp',
    'building-hospital.webp',
    'building-waterworks.webp',
    'building-treasury.webp',
    'building-embassy.webp',
    'building-town-hall.webp',
  ]),
  teutons: new Set([
    'valley-backdrop.jpg',
    'valley-backdrop-fg.webp',
    'village-backdrop.jpg',
    'village-backdrop-wall-fg.webp',
  ]),
  romans: new Set([
    'valley-backdrop.jpg',
    'valley-backdrop-fg.webp',
    'valley-backdrop-unwalled.jpg',
    'valley-backdrop-unwalled-fg.webp',
    'village-backdrop.jpg',
    'village-backdrop-unwalled.jpg',
    'village-backdrop-wall-fg.webp',
    'building-scaffolding.webp',
    'building-main.webp',
    'building-warehouse.webp',
    'building-great-warehouse.webp',
    'building-granary.webp',
    'building-great-granary.webp',
    'building-barracks.webp',
    'building-great-barracks.webp',
    'building-stable.webp',
    'building-great-stable.webp',
    'building-horse-drinking-trough.webp',
    'building-marketplace.webp',
    'building-trade-office.webp',
    'building-rally-point.webp',
    'building-tournament-square.webp',
    'building-workshop.webp',
    'building-stonemason.webp',
    'building-academy.webp',
    'building-smithy.webp',
    'building-iron-foundry.webp',
    'building-bakery.webp',
    'building-brickyard.webp',
    'building-residence.webp',
    'building-heros-mansion.webp',
    'building-gatherers-hut.webp',
    'building-sawmill.webp',
    'building-hunters-lodge.webp',
    'building-grain-mill.webp',
    'building-cranny.webp',
    'building-hospital.webp',
    'building-treasury.webp',
    'building-embassy.webp',
    'building-town-hall.webp',
  ]),
  gauls: new Set([
    'valley-backdrop.jpg',
    'valley-backdrop-fg.webp',
    'valley-backdrop-unwalled.jpg',
    'valley-backdrop-unwalled-fg.webp',
    'village-backdrop.jpg',
    'village-backdrop-unwalled.jpg',
    'village-backdrop-wall-fg.webp',
    'building-main.webp',
    'building-warehouse.webp',
    'building-great-warehouse.webp',
    'building-granary.webp',
    'building-great-granary.webp',
    'building-barracks.webp',
    'building-great-barracks.webp',
    'building-stable.webp',
    'building-great-stable.webp',
    'building-marketplace.webp',
    'building-rally-point.webp',
    'building-workshop.webp',
    'building-academy.webp',
    'building-residence.webp',
    'building-heros-mansion.webp',
    'building-hospital.webp',
    'building-treasury.webp',
    'building-embassy.webp',
    'building-town-hall.webp',
  ]),
  huns: new Set([
    'valley-backdrop.jpg',
    'valley-backdrop-fg.webp',
    'valley-backdrop-unwalled.jpg',
    'valley-backdrop-unwalled-fg.webp',
    'village-backdrop.jpg',
    'village-backdrop-unwalled.jpg',
    'village-backdrop-wall-fg.webp',
    'building-main.webp',
    'building-warehouse.webp',
    'building-great-warehouse.webp',
    'building-granary.webp',
    'building-great-granary.webp',
    'building-barracks.webp',
    'building-great-barracks.webp',
    'building-stable.webp',
    'building-great-stable.webp',
    'building-marketplace.webp',
    'building-rally-point.webp',
    'building-workshop.webp',
    'building-academy.webp',
    'building-residence.webp',
    'building-heros-mansion.webp',
    'building-hospital.webp',
    'building-treasury.webp',
    'building-embassy.webp',
    'building-town-hall.webp',
  ]),
  spartans: new Set([
    'valley-backdrop.jpg',
    'valley-backdrop-fg.webp',
    'valley-backdrop-unwalled.jpg',
    'valley-backdrop-unwalled-fg.webp',
    'village-backdrop.jpg',
    'village-backdrop-unwalled.jpg',
    'village-backdrop-wall-fg.webp',
    'building-main.webp',
    'building-barracks.webp',
    'building-great-barracks.webp',
    'building-rally-point.webp',
    'building-academy.webp',
    'building-heros-mansion.webp',
    'building-treasury.webp',
    'building-town-hall.webp',
  ]),
};

const resolveIllustrationPath = (
  filename: string,
  { highRes = false, tribe }: { highRes?: boolean; tribe?: Tribe } = {},
): string => {
  const matchedTribe =
    tribe !== undefined
      ? getTribeIllustrationPackChain(tribe).find((packTribe) =>
          TRIBE_ILLUSTRATION_OVERRIDES[packTribe]?.has(filename),
        )
      : undefined;
  const root = matchedTribe
    ? `/illustrations/tribes/${matchedTribe}`
    : '/illustrations';
  return highRes ? `${root}/full/${filename}` : `${root}/${filename}`;
};

const isResourceFieldBuilding = (buildingId: BuildingId): boolean =>
  buildingId === 'WOODCUTTER' ||
  buildingId === 'CLAY_PIT' ||
  buildingId === 'IRON_MINE' ||
  buildingId === 'WHEAT_FIELD';

export const getBackdropIllustrationSrc = (
  kind: 'valley' | 'village',
  { wallLevel, tribe }: GetBackdropIllustrationSrcOptions,
): string => {
  const filename =
    wallLevel > 0 ? `${kind}-backdrop.jpg` : `${kind}-backdrop-unwalled.jpg`;
  return resolveCachedAssetUrl(resolveIllustrationPath(filename, { tribe }));
};

/**
 * Resolves the transparent foreground tree cutout overlay rendered above
 * resource-field terrain layers (still beneath clickable level badges) so
 * foreground palms, pines, cypresses, and shrubs naturally overlap lower-edge
 * wheat fields without shrinking them.
 */
export const getValleyForegroundSrc = ({
  wallLevel,
  tribe,
}: GetBackdropIllustrationSrcOptions): string => {
  const filename =
    wallLevel > 0
      ? 'valley-backdrop-fg.webp'
      : 'valley-backdrop-unwalled-fg.webp';
  return resolveCachedAssetUrl(resolveIllustrationPath(filename, { tribe }));
};

/**
 * Resolves the transparent southern foreground wall & gatehouse cutout overlay
 * rendered above village buildings (`z-70`) so southern outer-circle structures
 * tuck naturally behind the wall, towers, and gatehouses when a wall is built.
 */
export const getVillageWallForegroundSrc = ({
  wallLevel,
  tribe,
}: GetBackdropIllustrationSrcOptions): string | null => {
  if (wallLevel <= 0) {
    return null;
  }
  return resolveCachedAssetUrl(
    resolveIllustrationPath('village-backdrop-wall-fg.webp', { tribe }),
  );
};

export const getBuildingIllustrationSrc = (
  buildingId: BuildingId,
  options: GetBuildingIllustrationSrcOptions = {},
): string | null => {
  const path = getRawBuildingIllustrationSrc(buildingId, options);
  return path ? resolveCachedAssetUrl(path) : null;
};

const getBuildingIllustrationFilename = (
  buildingId: BuildingId,
  level?: number,
): string | null => {
  if (
    buildingId === 'ROMAN_WALL' ||
    buildingId === 'GAUL_WALL' ||
    buildingId === 'TEUTONIC_WALL' ||
    buildingId === 'HUN_WALL' ||
    buildingId === 'EGYPTIAN_WALL' ||
    buildingId === 'SPARTAN_WALL' ||
    buildingId === 'NATURE_WALL' ||
    buildingId === 'NATAR_WALL'
  ) {
    return null;
  }

  if (level === 0 && !isResourceFieldBuilding(buildingId)) {
    return 'building-scaffolding.webp';
  }

  switch (buildingId) {
    case 'WOODCUTTER':
      return 'biome-wood.webp';
    case 'CLAY_PIT':
      return 'biome-clay.webp';
    case 'IRON_MINE':
      return 'biome-iron.webp';
    case 'WHEAT_FIELD':
      return 'biome-wheat.webp';
    case 'MAIN_BUILDING':
      return 'building-main.webp';
    case 'WAREHOUSE':
      return 'building-warehouse.webp';
    case 'GREAT_WAREHOUSE':
      return 'building-great-warehouse.webp';
    case 'GRANARY':
      return 'building-granary.webp';
    case 'GREAT_GRANARY':
      return 'building-great-granary.webp';
    case 'BARRACKS':
      return 'building-barracks.webp';
    case 'GREAT_BARRACKS':
      return 'building-great-barracks.webp';
    case 'STABLE':
      return 'building-stable.webp';
    case 'GREAT_STABLE':
      return 'building-great-stable.webp';
    case 'HORSE_DRINKING_TROUGH':
      return 'building-horse-drinking-trough.webp';
    case 'MARKETPLACE':
      return 'building-marketplace.webp';
    case 'TRADE_OFFICE':
      return 'building-trade-office.webp';
    case 'RALLY_POINT':
      return 'building-rally-point.webp';
    case 'TOURNAMENT_SQUARE':
      return 'building-tournament-square.webp';
    case 'WORKSHOP':
      return 'building-workshop.webp';
    case 'STONEMASON':
      return 'building-stonemason.webp';
    case 'ACADEMY':
      return 'building-academy.webp';
    case 'SMITHY':
      return 'building-smithy.webp';
    case 'IRON_FOUNDRY':
      return 'building-iron-foundry.webp';
    case 'BAKERY':
      return 'building-bakery.webp';
    case 'BRICKYARD':
      return 'building-brickyard.webp';
    case 'RESIDENCE':
      return 'building-residence.webp';
    case 'COMMAND_CENTER':
      return 'building-command-center.webp';
    case 'HEROS_MANSION':
      return 'building-heros-mansion.webp';
    case 'GATHERERS_HUT':
      return 'building-gatherers-hut.webp';
    case 'SAWMILL':
      return 'building-sawmill.webp';
    case 'HUNTERS_LODGE':
      return 'building-hunters-lodge.webp';
    case 'TRAPPER':
      return 'building-trapper.webp';
    case 'GRAIN_MILL':
      return 'building-grain-mill.webp';
    case 'CRANNY':
      return 'building-cranny.webp';
    case 'HOSPITAL':
      return 'building-hospital.webp';
    case 'ASCLEPEION':
      return 'building-asclepeion.webp';
    case 'WATERWORKS':
      return 'building-waterworks.webp';
    case 'BREWERY':
      return 'building-brewery.webp';
    case 'TREASURY':
      return 'building-treasury.webp';
    case 'EMBASSY':
      return 'building-embassy.webp';
    case 'TOWN_HALL':
      return 'building-town-hall.webp';
  }
};

const getRawBuildingIllustrationSrc = (
  buildingId: BuildingId,
  { level, highRes = false, tribe }: GetBuildingIllustrationSrcOptions = {},
): string | null => {
  const filename = getBuildingIllustrationFilename(buildingId, level);
  if (!filename) {
    return null;
  }
  return resolveIllustrationPath(filename, { highRes, tribe });
};
