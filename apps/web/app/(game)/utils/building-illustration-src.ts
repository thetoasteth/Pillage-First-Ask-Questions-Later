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
    return `${basePath}/building-scaffolding.png`;
  }

  switch (buildingId) {
    case 'WOODCUTTER':
      return `${basePath}/biome-wood.png`;
    case 'CLAY_PIT':
      return `${basePath}/biome-clay.png`;
    case 'IRON_MINE':
      return `${basePath}/biome-iron.png`;
    case 'WHEAT_FIELD':
      return `${basePath}/biome-wheat.png`;
    case 'MAIN_BUILDING':
      return `${basePath}/building-main.png`;
    case 'WAREHOUSE':
    case 'GREAT_WAREHOUSE':
      return `${basePath}/building-warehouse.png`;
    case 'GRANARY':
    case 'GREAT_GRANARY':
      return `${basePath}/building-granary.png`;
    case 'BARRACKS':
    case 'GREAT_BARRACKS':
      return `${basePath}/building-barracks.png`;
    case 'STABLE':
    case 'GREAT_STABLE':
    case 'HORSE_DRINKING_TROUGH':
      return `${basePath}/building-stable.png`;
    case 'MARKETPLACE':
    case 'TRADE_OFFICE':
      return `${basePath}/building-marketplace.png`;
    case 'RALLY_POINT':
    case 'TOURNAMENT_SQUARE':
      return `${basePath}/building-rally-point.png`;
    case 'WORKSHOP':
    case 'STONEMASON':
      return `${basePath}/building-workshop.png`;
    case 'ACADEMY':
      return `${basePath}/building-academy.png`;
    case 'SMITHY':
    case 'IRON_FOUNDRY':
      return `${basePath}/building-smithy.png`;
    case 'BAKERY':
    case 'BRICKYARD':
      return `${basePath}/building-bakery.png`;
    case 'RESIDENCE':
    case 'COMMAND_CENTER':
      return `${basePath}/building-residence.png`;
    case 'HEROS_MANSION':
      return `${basePath}/building-heros-mansion.png`;
    case 'GATHERERS_HUT':
      return `${basePath}/building-gatherers-hut.png`;
    case 'SAWMILL':
      return `${basePath}/building-sawmill.png`;
    case 'HUNTERS_LODGE':
    case 'TRAPPER':
      return `${basePath}/building-hunters-lodge.png`;
    case 'GRAIN_MILL':
      return `${basePath}/building-grain-mill.png`;
    case 'CRANNY':
      return `${basePath}/building-cranny.png`;
    case 'HOSPITAL':
    case 'ASCLEPEION':
      return `${basePath}/building-hospital.png`;
    case 'WATERWORKS':
      return `${basePath}/building-waterworks.png`;
    case 'BREWERY':
      return `${basePath}/building-brewery.png`;
    case 'TREASURY':
      return `${basePath}/building-treasury.png`;
    case 'EMBASSY':
      return `${basePath}/building-embassy.png`;
    case 'TOWN_HALL':
      return `${basePath}/building-town-hall.png`;
  }
};
