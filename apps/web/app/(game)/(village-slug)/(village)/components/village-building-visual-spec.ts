import type { BuildingId } from '@pillage-first/types/models/building';

export type VillageBuildingVisualSpec = {
  /** Container width/height in `cqw` (relative to the 16:10 village scene). */
  sizeCqw: number;
  /**
   * Vertical offset in `cqw` so taller buildings grow upward from the plot's
   * ground footprint instead of pushing their base downward onto roads or walls.
   */
  offsetYCqw: number;
  /** Vertical position (%) for the compact level badge inside the building box. */
  badgeTopPct: number;
  /**
   * Whether the sprite has tall thin rooftop features (flagpoles, statues,
   * spheres) whose upper sky should be excluded from the clickable hitbox.
   */
  hasTallSpire: boolean;
};

const STANDARD_VILLAGE_SPEC: VillageBuildingVisualSpec = {
  sizeCqw: 9.6,
  offsetYCqw: -0.6,
  badgeTopPct: 54,
  hasTallSpire: false,
};

/**
 * Per-building visual sizing and anchoring for the illustrated Village view
 * (fields 19–40). Compensates for:
 * - Uniform 320×320 sprite canvas fitting, where tall rooftop features (e.g.
 *   Embassy flagpoles, Hero's Mansion statue, Academy armillary sphere) shrink
 *   the building body if rendered in a one-size-fits-all box.
 * - Architectural scale differences between monumental multi-story halls,
 *   standard utility buildings, compact 1-story huts, and low ground mounds
 *   like the Cranny.
 * - Asymmetric top/bottom sprite padding (notably level-0 scaffolding) so
 *   bases rest cleanly on plots and level badges sit on the structure body.
 */
export const getVillageBuildingVisualSpec = (
  buildingFieldId: number,
  buildingId: BuildingId,
  level: number,
): VillageBuildingVisualSpec => {
  if (buildingFieldId === 40) {
    return {
      sizeCqw: 7.2,
      offsetYCqw: 0,
      badgeTopPct: 50,
      hasTallSpire: false,
    };
  }

  if (buildingId === 'MAIN_BUILDING') {
    return {
      sizeCqw: 14.8,
      offsetYCqw: -0.3,
      badgeTopPct: 52,
      hasTallSpire: true,
    };
  }

  if (level === 0) {
    // Level-0 scaffolding has generous top padding in the default sprite; anchor
    // its base onto the plot and center the badge on the timber structure.
    return {
      sizeCqw: 9.0,
      offsetYCqw: -0.7,
      badgeTopPct: 62,
      hasTallSpire: false,
    };
  }

  switch (buildingId) {
    // Grand multi-story civic halls & tall-spire monuments
    case 'EMBASSY':
      return {
        sizeCqw: 11.4,
        offsetYCqw: -1.3,
        badgeTopPct: 58,
        hasTallSpire: true,
      };
    case 'HEROS_MANSION':
      return {
        sizeCqw: 11.4,
        offsetYCqw: -1.2,
        badgeTopPct: 58,
        hasTallSpire: true,
      };
    case 'ACADEMY':
      return {
        sizeCqw: 11.0,
        offsetYCqw: -1.1,
        badgeTopPct: 58,
        hasTallSpire: true,
      };

    // Great buildings & sprawling arenas
    case 'GREAT_BARRACKS':
    case 'GREAT_STABLE':
    case 'GREAT_WAREHOUSE':
    case 'GREAT_GRANARY':
    case 'TOURNAMENT_SQUARE':
      return {
        sizeCqw: 11.0,
        offsetYCqw: -1.0,
        badgeTopPct: 54,
        hasTallSpire: false,
      };
    case 'COMMAND_CENTER':
      return {
        sizeCqw: 10.8,
        offsetYCqw: -0.9,
        badgeTopPct: 54,
        hasTallSpire: false,
      };

    // Substantial civic villas, plazas & medical complexes
    case 'RESIDENCE':
    case 'MARKETPLACE':
    case 'ASCLEPEION':
      return {
        sizeCqw: 10.6,
        offsetYCqw: -0.7,
        badgeTopPct: 52,
        hasTallSpire: false,
      };
    case 'TOWN_HALL':
    case 'HOSPITAL':
      return {
        sizeCqw: 10.4,
        offsetYCqw: -0.8,
        badgeTopPct: 53,
        hasTallSpire: false,
      };
    case 'RALLY_POINT':
      return {
        sizeCqw: 10.2,
        offsetYCqw: -0.6,
        badgeTopPct: 52,
        hasTallSpire: false,
      };
    case 'TREASURY':
    case 'TRADE_OFFICE':
    case 'WATERWORKS':
      return {
        sizeCqw: 10.0,
        offsetYCqw: -0.7,
        badgeTopPct: 54,
        hasTallSpire: false,
      };

    // Standard military, storage & production buildings
    case 'BARRACKS':
    case 'GRANARY':
    case 'STABLE':
    case 'WORKSHOP':
    case 'WAREHOUSE':
    case 'STONEMASON':
    case 'IRON_FOUNDRY':
    case 'BREWERY':
    case 'GRAIN_MILL':
      return STANDARD_VILLAGE_SPEC;

    // Mid-sized industrial yards
    case 'BRICKYARD':
    case 'SAWMILL':
      return {
        sizeCqw: 9.4,
        offsetYCqw: -0.5,
        badgeTopPct: 55,
        hasTallSpire: false,
      };

    // Compact 1-story workshops & cottages
    case 'SMITHY':
    case 'BAKERY':
    case 'HORSE_DRINKING_TROUGH':
    case 'HUNTERS_LODGE':
      return {
        sizeCqw: 9.0,
        offsetYCqw: -0.4,
        badgeTopPct: 54,
        hasTallSpire: false,
      };
    case 'GATHERERS_HUT':
    case 'TRAPPER':
      return {
        sizeCqw: 8.6,
        offsetYCqw: -0.2,
        badgeTopPct: 53,
        hasTallSpire: false,
      };

    // Low underground cellar mound
    case 'CRANNY':
      return {
        sizeCqw: 7.8,
        offsetYCqw: 0.2,
        badgeTopPct: 52,
        hasTallSpire: false,
      };

    default:
      return STANDARD_VILLAGE_SPEC;
  }
};
