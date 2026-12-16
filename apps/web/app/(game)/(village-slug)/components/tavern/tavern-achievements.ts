import type {
  TavernAchievementDefinition,
  TavernAchievementId,
  TavernGameDefinition,
  TavernGameId,
  TavernProgressSnapshot,
  TavernState,
} from './tavern-types';

const clampPercent = (value: number): number =>
  Math.max(0, Math.min(100, Math.round(value)));

export const TAVERN_GAMES: readonly TavernGameDefinition[] = [
  {
    id: 'village-merge',
    name: 'Pillage 2048',
    subtitle: 'Classic 2–2048 tile merger',
    description:
      'Slide and combine matching fields and buildings from Wheat Field (2) all the way up to Main Building (2048) while your upgrades finish.',
    unlockAchievementId: 'first-foundations',
    illustrationBuildingId: 'MAIN_BUILDING',
  },
  {
    id: 'tavern-dice',
    name: 'Tavern Dice',
    subtitle: 'Push-your-luck Farkle vs. Innkeeper',
    description:
      'Roll six carved tavern dice, lock scoring combinations, and race the Innkeeper to 4,000 points—bank safely or push your luck and risk busting.',
    unlockAchievementId: 'merchant-guild',
    illustrationBuildingId: 'BREWERY',
  },
  {
    id: 'crack-vault',
    name: 'Crack the Vault',
    subtitle: 'Medieval Mastermind code breaker',
    description:
      'Deduce the hidden 4-emblem vault sequence in 8 tries using exact-match and misplaced-symbol clues.',
    unlockAchievementId: 'bustling-hamlet',
    illustrationBuildingId: 'TREASURY',
  },
] as const;

export const TAVERN_GAME_BY_ID = new Map<TavernGameId, TavernGameDefinition>(
  TAVERN_GAMES.map((game) => [game.id, game]),
);

export const TAVERN_ACHIEVEMENTS: readonly TavernAchievementDefinition[] = [
  {
    id: 'first-foundations',
    category: 'village',
    title: 'First Foundations',
    description:
      'Upgrade your Main Building to Level 3 or reach 25 village population.',
    illustrationBuildingId: 'MAIN_BUILDING',
    unlocksGameId: 'village-merge',
    evaluate: (snapshot) => {
      const mainProgress = Math.min(snapshot.maxMainBuildingLevel, 3);
      const popProgress = Math.min(snapshot.highestVillagePopulation, 25);
      const met = mainProgress >= 3 || popProgress >= 25;
      const progressPercent = met
        ? 100
        : clampPercent(
            Math.max((mainProgress / 3) * 100, (popProgress / 25) * 100),
          );

      return {
        met,
        progressLabel: `Main Building Lv. ${mainProgress}/3 · Pop ${popProgress}/25`,
        progressPercent,
      };
    },
  },
  {
    id: 'merchant-guild',
    category: 'village',
    title: 'Open for Business',
    description: 'Construct a Marketplace in your village.',
    illustrationBuildingId: 'MARKETPLACE',
    unlocksGameId: 'tavern-dice',
    evaluate: (snapshot) => {
      const met = snapshot.builtBuildingIds.has('MARKETPLACE');
      return {
        met,
        progressLabel: met ? 'Marketplace built' : 'Marketplace Lv. 0/1',
        progressPercent: met ? 100 : 0,
      };
    },
  },
  {
    id: 'call-to-arms',
    category: 'village',
    title: 'Call to Arms',
    description: 'Construct a Barracks in your village.',
    illustrationBuildingId: 'BARRACKS',
    evaluate: (snapshot) => {
      const met = snapshot.builtBuildingIds.has('BARRACKS');
      return {
        met,
        progressLabel: met ? 'Barracks built' : 'Barracks Lv. 0/1',
        progressPercent: met ? 100 : 0,
      };
    },
  },
  {
    id: 'bustling-hamlet',
    category: 'village',
    title: 'Bustling Hamlet',
    description: 'Reach 100 total population across your villages.',
    illustrationBuildingId: 'TOWN_HALL',
    unlocksGameId: 'crack-vault',
    evaluate: (snapshot) => {
      const current = Math.min(snapshot.totalPopulation, 100);
      const met = snapshot.totalPopulation >= 100;
      return {
        met,
        progressLabel: `${current}/100 population`,
        progressPercent: clampPercent((current / 100) * 100),
      };
    },
  },
  {
    id: 'seasoned-hero',
    category: 'village',
    title: 'Seasoned Hero',
    description: 'Reach Hero level 5.',
    illustrationBuildingId: 'HEROS_MANSION',
    evaluate: (snapshot) => {
      const current = Math.min(snapshot.heroLevel, 5);
      const met = snapshot.heroLevel >= 5;
      return {
        met,
        progressLabel: `Hero Lv. ${current}/5`,
        progressPercent: clampPercent((current / 5) * 100),
      };
    },
  },
  {
    id: 'empire-builder',
    category: 'village',
    title: 'Second Settlement',
    description: 'Own at least 2 villages in a world.',
    illustrationBuildingId: 'RESIDENCE',
    evaluate: (snapshot) => {
      const current = Math.min(snapshot.villageCount, 2);
      const met = snapshot.villageCount >= 2;
      return {
        met,
        progressLabel: `${current}/2 villages`,
        progressPercent: clampPercent((current / 2) * 100),
      };
    },
  },
  {
    id: 'merge-warehouse',
    category: 'tavern',
    title: 'Stocking the Stores',
    description: 'Forge a 64 (Warehouse) tile in Pillage 2048.',
    illustrationBuildingId: 'WAREHOUSE',
    evaluate: (snapshot) => {
      const highest = snapshot.villageMergeHighestTile;
      const met = highest >= 64;
      const progressPercent = met
        ? 100
        : highest <= 0
          ? 0
          : clampPercent((Math.log2(highest) / Math.log2(64)) * 100);
      return {
        met,
        progressLabel: met ? '64 reached' : `Best tile: ${highest || 0} / 64`,
        progressPercent,
      };
    },
  },
  {
    id: 'merge-barracks',
    category: 'tavern',
    title: 'Raising the Garrison',
    description: 'Forge a 256 (Barracks) tile in Pillage 2048.',
    illustrationBuildingId: 'BARRACKS',
    evaluate: (snapshot) => {
      const highest = snapshot.villageMergeHighestTile;
      const met = highest >= 256;
      const progressPercent = met
        ? 100
        : highest <= 0
          ? 0
          : clampPercent((Math.log2(highest) / Math.log2(256)) * 100);
      return {
        met,
        progressLabel: met ? '256 reached' : `Best tile: ${highest || 0} / 256`,
        progressPercent,
      };
    },
  },
  {
    id: 'merge-castle',
    category: 'tavern',
    title: 'Master Architect',
    description: 'Forge the 2048 (Main Building) tile in Pillage 2048.',
    illustrationBuildingId: 'MAIN_BUILDING',
    evaluate: (snapshot) => {
      const highest = snapshot.villageMergeHighestTile;
      const met = highest >= 2048;
      const progressPercent = met
        ? 100
        : highest <= 0
          ? 0
          : clampPercent((Math.log2(highest) / Math.log2(2048)) * 100);
      return {
        met,
        progressLabel: met
          ? '2048 reached'
          : `Best tile: ${highest || 0} / 2048`,
        progressPercent,
      };
    },
  },
  {
    id: 'merge-endless',
    category: 'tavern',
    title: 'Legend of the Tavern',
    description:
      "Continue past 2048 and forge a 4096 (Hero's Mansion) tile in Pillage 2048.",
    illustrationBuildingId: 'HEROS_MANSION',
    evaluate: (snapshot) => {
      const highest = snapshot.villageMergeHighestTile;
      const met = highest >= 4096;
      const progressPercent = met
        ? 100
        : highest <= 0
          ? 0
          : clampPercent((Math.log2(highest) / Math.log2(4096)) * 100);
      return {
        met,
        progressLabel: met
          ? '4096 reached'
          : `Best tile: ${highest || 0} / 4096`,
        progressPercent,
      };
    },
  },
  {
    id: 'dice-high-roller',
    category: 'tavern',
    title: 'Hot Hand',
    description: 'Bank 1,000 or more points in a single turn of Tavern Dice.',
    illustrationBuildingId: 'BREWERY',
    evaluate: (snapshot) => {
      const bestTurn = snapshot.tavernDiceBestTurn;
      const met = bestTurn >= 1000;
      return {
        met,
        progressLabel: met
          ? `${bestTurn.toLocaleString()} pts in one turn`
          : `Best turn: ${bestTurn.toLocaleString()} / 1,000`,
        progressPercent: clampPercent((bestTurn / 1000) * 100),
      };
    },
  },
  {
    id: 'dice-clean-sweep',
    category: 'tavern',
    title: 'Hot Dice!',
    description:
      'Score all 6 dice in one turn of Tavern Dice to trigger a Hot Dice re-roll.',
    illustrationBuildingId: 'MARKETPLACE',
    evaluate: (snapshot) => {
      const met = snapshot.tavernDiceHotDice >= 1;
      return {
        met,
        progressLabel: met ? 'Hot Dice triggered' : '0 / 1 Hot Dice',
        progressPercent: met ? 100 : 0,
      };
    },
  },
  {
    id: 'dice-tavern-victor',
    category: 'tavern',
    title: 'Tavern Shark',
    description: 'Defeat the Innkeeper in a match of Tavern Dice (4,000 pts).',
    illustrationBuildingId: 'TREASURY',
    evaluate: (snapshot) => {
      const wins = snapshot.tavernDiceGamesWon;
      const met = wins >= 1;
      return {
        met,
        progressLabel: met
          ? `${wins} ${wins === 1 ? 'win' : 'wins'}`
          : '0 / 1 match won',
        progressPercent: met ? 100 : 0,
      };
    },
  },
  {
    id: 'vault-cracked',
    category: 'tavern',
    title: 'Vault Breaker',
    description: 'Crack a secret vault code in Crack the Vault.',
    illustrationBuildingId: 'TREASURY',
    evaluate: (snapshot) => {
      const wins = snapshot.crackVaultGamesWon;
      const met = wins >= 1;
      return {
        met,
        progressLabel: met
          ? `${wins} ${wins === 1 ? 'vault' : 'vaults'} cracked`
          : '0 / 1 vault cracked',
        progressPercent: met ? 100 : 0,
      };
    },
  },
  {
    id: 'vault-mastermind',
    category: 'tavern',
    title: 'Master Cryptographer',
    description: 'Crack the vault in 4 guesses or fewer.',
    illustrationBuildingId: 'ACADEMY',
    evaluate: (snapshot) => {
      const fewest = snapshot.crackVaultFewestGuesses;
      const met = fewest !== null && fewest <= 4;
      return {
        met,
        progressLabel: met
          ? `Best: ${fewest} ${fewest === 1 ? 'guess' : 'guesses'}`
          : fewest !== null
            ? `Best: ${fewest} guesses (need ≤ 4)`
            : 'No wins yet (need ≤ 4)',
        progressPercent: met ? 100 : fewest !== null ? 50 : 0,
      };
    },
  },
  {
    id: 'vault-streak',
    category: 'tavern',
    title: 'Safe-Cracker Streak',
    description: 'Crack 3 vaults in a row without failing.',
    illustrationBuildingId: 'CRANNY',
    evaluate: (snapshot) => {
      const best = Math.min(snapshot.crackVaultBestStreak, 3);
      const met = snapshot.crackVaultBestStreak >= 3;
      return {
        met,
        progressLabel: met
          ? `Best streak: ${snapshot.crackVaultBestStreak}`
          : `Best streak: ${best} / 3`,
        progressPercent: clampPercent((best / 3) * 100),
      };
    },
  },
] as const;

export const TAVERN_ACHIEVEMENT_BY_ID = new Map<
  TavernAchievementId,
  TavernAchievementDefinition
>(TAVERN_ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]));

export const isAchievementUnlocked = (
  state: TavernState,
  achievementId: TavernAchievementId,
): boolean => Boolean(state.unlockedAchievements[achievementId]);

export const isTavernGameUnlocked = (
  state: TavernState,
  gameId: TavernGameId,
): boolean => {
  const game = TAVERN_GAME_BY_ID.get(gameId);
  if (!game) {
    return false;
  }
  return isAchievementUnlocked(state, game.unlockAchievementId);
};

export const getUnseenUnlockedAchievements = (
  state: TavernState,
): TavernAchievementId[] => {
  const seen = new Set(state.seenAchievements);
  return TAVERN_ACHIEVEMENTS.filter(
    (achievement) =>
      isAchievementUnlocked(state, achievement.id) && !seen.has(achievement.id),
  ).map((achievement) => achievement.id);
};

export const getNewlyMetAchievementIds = (
  state: TavernState,
  snapshot: TavernProgressSnapshot,
): TavernAchievementId[] => {
  const newlyMet: TavernAchievementId[] = [];
  for (const achievement of TAVERN_ACHIEVEMENTS) {
    if (isAchievementUnlocked(state, achievement.id)) {
      continue;
    }
    if (achievement.evaluate(snapshot).met) {
      newlyMet.push(achievement.id);
    }
  }
  return newlyMet;
};
