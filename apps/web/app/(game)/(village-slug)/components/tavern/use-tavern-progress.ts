import { use, useMemo } from 'react';
import { calculateHeroLevel } from '@pillage-first/game-assets/utils/hero';
import type { BuildingId } from '@pillage-first/types/models/building';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { useTavernState } from './tavern-storage';
import type { TavernProgressSnapshot } from './tavern-types';

export const useTavernProgressSnapshot = (): TavernProgressSnapshot => {
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const { hero } = useHero();
  const computedEffects = use(CurrentVillageComputedEffectsContext);
  const tavernState = useTavernState();

  return useMemo(() => {
    let maxMainBuildingLevel = 0;
    const builtBuildingIds = new Set<BuildingId>();

    for (const field of currentVillage.buildingFields) {
      if (field.level > 0) {
        builtBuildingIds.add(field.buildingId);
      }
      if (
        field.buildingId === 'MAIN_BUILDING' &&
        field.level > maxMainBuildingLevel
      ) {
        maxMainBuildingLevel = field.level;
      }
    }

    const currentVillagePopulation =
      computedEffects?.computedWheatProductionEffect?.population ?? 0;

    let highestVillagePopulation = currentVillagePopulation;
    let totalPopulation = 0;

    for (const village of playerVillages) {
      totalPopulation += village.population;
      if (village.population > highestVillagePopulation) {
        highestVillagePopulation = village.population;
      }
    }

    totalPopulation = Math.max(totalPopulation, currentVillagePopulation);

    const heroLevel = calculateHeroLevel(hero.stats.experience).level;

    return {
      maxMainBuildingLevel,
      highestVillagePopulation,
      totalPopulation,
      villageCount: Math.max(1, playerVillages.length),
      heroLevel,
      builtBuildingIds,
      villageMergeHighestTile: tavernState.villageMerge.highestTile,
      tavernDiceBestTurn: tavernState.tavernDice.bestTurn,
      tavernDiceGamesWon: tavernState.tavernDice.gamesWon,
      tavernDiceHotDice: tavernState.tavernDice.hotDiceTriggered,
      crackVaultGamesWon: tavernState.crackVault.gamesWon,
      crackVaultBestStreak: tavernState.crackVault.bestStreak,
      crackVaultFewestGuesses: tavernState.crackVault.fewestGuessesWin,
    };
  }, [
    computedEffects?.computedWheatProductionEffect?.population,
    currentVillage.buildingFields,
    hero.stats.experience,
    playerVillages,
    tavernState.crackVault.bestStreak,
    tavernState.crackVault.fewestGuessesWin,
    tavernState.crackVault.gamesWon,
    tavernState.tavernDice.bestTurn,
    tavernState.tavernDice.gamesWon,
    tavernState.tavernDice.hotDiceTriggered,
    tavernState.villageMerge.highestTile,
  ]);
};
