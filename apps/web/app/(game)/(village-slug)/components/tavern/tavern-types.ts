import type { BuildingId } from '@pillage-first/types/models/building';

export type TavernGameId = 'village-merge' | 'tavern-dice';

export type TavernAchievementId =
  | 'first-foundations'
  | 'bustling-hamlet'
  | 'merchant-guild'
  | 'call-to-arms'
  | 'seasoned-hero'
  | 'empire-builder'
  | 'merge-warehouse'
  | 'merge-barracks'
  | 'merge-castle'
  | 'merge-endless'
  | 'dice-high-roller'
  | 'dice-tavern-victor'
  | 'dice-clean-sweep';

export type TavernAchievementCategory = 'village' | 'tavern';

export type VillageMergeDirection = 'up' | 'down' | 'left' | 'right';

export type VillageMergeTile = {
  id: number;
  value: number;
  isNew?: boolean;
  isMerged?: boolean;
};

export type VillageMergeBoard = (VillageMergeTile | null)[][];

export type VillageMergeSavedGame = {
  board: VillageMergeBoard;
  score: number;
  moveCount: number;
  hasWon: boolean;
  keepPlaying: boolean;
  isGameOver: boolean;
  nextTileId: number;
};

export type VillageMergeStats = {
  bestScore: number;
  highestTile: number;
  gamesPlayed: number;
  gamesWon: number;
  discoveredTiles: number[];
  showNumbers: boolean;
  savedGame: VillageMergeSavedGame | null;
  boardUpdatedAt?: number;
};

export type TavernDiceValue = 1 | 2 | 3 | 4 | 5 | 6;

export type TavernDiceDieStatus = 'rolled' | 'selected' | 'locked';

export type TavernDiceDie = {
  id: number;
  value: TavernDiceValue;
  status: TavernDiceDieStatus;
};

export type TavernDicePhase = 'ready' | 'rolling' | 'busted' | 'finished';

export type TavernDiceWinner = 'player' | 'innkeeper' | null;

export type TavernDiceSavedGame = {
  dice: TavernDiceDie[];
  phase: TavernDicePhase;
  playerScore: number;
  innkeeperScore: number;
  turnScore: number;
  turnCount: number;
  rollNumber: number;
  hotDiceCount: number;
  lastInnkeeperNote: string | null;
  winner: TavernDiceWinner;
};

export type TavernDiceStats = {
  bestTurn: number;
  gamesPlayed: number;
  gamesWon: number;
  hotDiceTriggered: number;
  fewestTurnsWin: number | null;
  savedGame: TavernDiceSavedGame | null;
  gameUpdatedAt?: number;
};

export type TavernState = {
  version: 1;
  unlockedAchievements: Partial<Record<TavernAchievementId, string>>;
  seenAchievements: TavernAchievementId[];
  villageMerge: VillageMergeStats;
  tavernDice: TavernDiceStats;
  updatedAt?: number;
};

export type TavernProgressSnapshot = {
  maxMainBuildingLevel: number;
  highestVillagePopulation: number;
  totalPopulation: number;
  villageCount: number;
  heroLevel: number;
  builtBuildingIds: ReadonlySet<BuildingId>;
  villageMergeHighestTile: number;
  tavernDiceBestTurn: number;
  tavernDiceGamesWon: number;
  tavernDiceHotDice: number;
};

export type TavernAchievementEvaluation = {
  met: boolean;
  progressLabel: string;
  progressPercent: number;
};

export type TavernAchievementDefinition = {
  id: TavernAchievementId;
  category: TavernAchievementCategory;
  title: string;
  description: string;
  illustrationBuildingId: BuildingId;
  unlocksGameId?: TavernGameId;
  evaluate: (snapshot: TavernProgressSnapshot) => TavernAchievementEvaluation;
};

export type TavernGameDefinition = {
  id: TavernGameId;
  name: string;
  subtitle: string;
  description: string;
  unlockAchievementId: TavernAchievementId;
  illustrationBuildingId: BuildingId;
};
