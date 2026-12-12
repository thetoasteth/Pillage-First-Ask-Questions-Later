import type { BuildingId } from '@pillage-first/types/models/building';
import { resolveCachedAssetUrl } from 'app/utils/pocket-asset-preloader';

type GetBuildingIllustrationSrcOptions = {
  level?: number;
  highRes?: boolean;
};

const isResourceFieldBuilding = (buildingId: BuildingId): boolean =>
  buildingId === 'WOODCUTTER' ||
  buildingId === 'CLAY_PIT' ||
  buildingId === 'IRON_MINE' ||
  buildingId === 'WHEAT_FIELD';

export const getBuildingIllustrationSrc = (
  buildingId: BuildingId,
  options: GetBuildingIllustrationSrcOptions = {},
): string | null => {
  const path = getRawBuildingIllustrationSrc(buildingId, options);
  return path ? resolveCachedAssetUrl(path) : null;
};

const getRawBuildingIllustrationSrc = (
  buildingId: BuildingId,
  { level, highRes = false }: GetBuildingIllustrationSrcOptions = {},
): string | null => {
  const basePath = highRes ? '/illustrations/full' : '/illustrations';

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
    return `${basePath}/building-scaffolding.webp`;
  }

  switch (buildingId) {
    case 'WOODCUTTER':
      return `${basePath}/biome-wood.webp`;
    case 'CLAY_PIT':
      return `${basePath}/biome-clay.webp`;
    case 'IRON_MINE':
      return `${basePath}/biome-iron.webp`;
    case 'WHEAT_FIELD':
      return `${basePath}/biome-wheat.webp`;
    case 'MAIN_BUILDING':
      return `${basePath}/building-main.webp`;
    case 'WAREHOUSE':
    case 'GREAT_WAREHOUSE':
      return `${basePath}/building-warehouse.webp`;
    case 'GRANARY':
    case 'GREAT_GRANARY':
      return `${basePath}/building-granary.webp`;
    case 'BARRACKS':
    case 'GREAT_BARRACKS':
      return `${basePath}/building-barracks.webp`;
    case 'STABLE':
    case 'GREAT_STABLE':
    case 'HORSE_DRINKING_TROUGH':
      return `${basePath}/building-stable.webp`;
    case 'MARKETPLACE':
    case 'TRADE_OFFICE':
      return `${basePath}/building-marketplace.webp`;
    case 'RALLY_POINT':
    case 'TOURNAMENT_SQUARE':
      return `${basePath}/building-rally-point.webp`;
    case 'WORKSHOP':
    case 'STONEMASON':
      return `${basePath}/building-workshop.webp`;
    case 'ACADEMY':
      return `${basePath}/building-academy.webp`;
    case 'SMITHY':
    case 'IRON_FOUNDRY':
      return `${basePath}/building-smithy.webp`;
    case 'BAKERY':
    case 'BRICKYARD':
      return `${basePath}/building-bakery.webp`;
    case 'RESIDENCE':
    case 'COMMAND_CENTER':
      return `${basePath}/building-residence.webp`;
    case 'HEROS_MANSION':
      return `${basePath}/building-heros-mansion.webp`;
    case 'GATHERERS_HUT':
      return `${basePath}/building-gatherers-hut.webp`;
    case 'SAWMILL':
      return `${basePath}/building-sawmill.webp`;
    case 'HUNTERS_LODGE':
    case 'TRAPPER':
      return `${basePath}/building-hunters-lodge.webp`;
    case 'GRAIN_MILL':
      return `${basePath}/building-grain-mill.webp`;
    case 'CRANNY':
      return `${basePath}/building-cranny.webp`;
    case 'HOSPITAL':
    case 'ASCLEPEION':
      return `${basePath}/building-hospital.webp`;
    case 'WATERWORKS':
      return `${basePath}/building-waterworks.webp`;
    case 'BREWERY':
      return `${basePath}/building-brewery.webp`;
    case 'TREASURY':
      return `${basePath}/building-treasury.webp`;
    case 'EMBASSY':
      return `${basePath}/building-embassy.webp`;
    case 'TOWN_HALL':
      return `${basePath}/building-town-hall.webp`;
  }
};
