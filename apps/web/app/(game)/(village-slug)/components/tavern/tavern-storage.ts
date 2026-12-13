import { useSyncExternalStore } from 'react';
import { TAVERN_ACHIEVEMENTS } from './tavern-achievements';
import type {
  TavernAchievementId,
  TavernGameId,
  TavernState,
  VillageMergeBoard,
  VillageMergeSavedGame,
  VillageMergeTile,
} from './tavern-types';
import {
  createInitialVillageMergeGame,
  getBoardTileValues,
  getHighestTileValue,
  VILLAGE_MERGE_GRID_SIZE,
} from './village-merge-engine';

export const TAVERN_STORAGE_KEY = 'pillage-first:tavern:v1';

export const createDefaultTavernState = (): TavernState => ({
  version: 1,
  unlockedAchievements: {},
  seenAchievements: [],
  villageMerge: {
    bestScore: 0,
    highestTile: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    discoveredTiles: [],
    showNumbers: true,
    savedGame: null,
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isValidTile = (value: unknown): value is VillageMergeTile => {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'number' &&
    Number.isFinite(value.id) &&
    typeof value.value === 'number' &&
    Number.isInteger(value.value) &&
    value.value >= 2
  );
};

const sanitizeSavedGame = (value: unknown): VillageMergeSavedGame | null => {
  if (!isRecord(value) || !Array.isArray(value.board)) {
    return null;
  }
  if (value.board.length !== VILLAGE_MERGE_GRID_SIZE) {
    return null;
  }

  const board: VillageMergeBoard = [];
  for (const row of value.board) {
    if (!Array.isArray(row) || row.length !== VILLAGE_MERGE_GRID_SIZE) {
      return null;
    }
    const sanitizedRow: (VillageMergeTile | null)[] = [];
    for (const cell of row) {
      if (cell === null) {
        sanitizedRow.push(null);
      } else if (isValidTile(cell)) {
        sanitizedRow.push({
          id: cell.id,
          value: cell.value,
        });
      } else {
        return null;
      }
    }
    board.push(sanitizedRow);
  }

  if (
    typeof value.score !== 'number' ||
    !Number.isFinite(value.score) ||
    typeof value.moveCount !== 'number' ||
    !Number.isFinite(value.moveCount) ||
    typeof value.nextTileId !== 'number' ||
    !Number.isFinite(value.nextTileId)
  ) {
    return null;
  }

  return {
    board,
    score: Math.max(0, Math.floor(value.score)),
    moveCount: Math.max(0, Math.floor(value.moveCount)),
    hasWon: Boolean(value.hasWon),
    keepPlaying: Boolean(value.keepPlaying),
    isGameOver: Boolean(value.isGameOver),
    nextTileId: Math.max(1, Math.floor(value.nextTileId)),
  };
};

export const parseTavernState = (raw: string | null): TavernState => {
  const fallback = createDefaultTavernState();
  if (!raw) {
    return fallback;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return fallback;
    }

    const unlockedAchievements: Partial<Record<TavernAchievementId, string>> =
      {};
    if (isRecord(parsed.unlockedAchievements)) {
      for (const achievement of TAVERN_ACHIEVEMENTS) {
        const timestamp = parsed.unlockedAchievements[achievement.id];
        if (typeof timestamp === 'string') {
          unlockedAchievements[achievement.id] = timestamp;
        }
      }
    }

    const seenAchievements: TavernAchievementId[] = [];
    if (Array.isArray(parsed.seenAchievements)) {
      const rawSeen = new Set(parsed.seenAchievements);
      for (const achievement of TAVERN_ACHIEVEMENTS) {
        if (rawSeen.has(achievement.id)) {
          seenAchievements.push(achievement.id);
        }
      }
    }

    const rawMerge = isRecord(parsed.villageMerge) ? parsed.villageMerge : {};
    const discoveredSet = new Set<number>();
    if (Array.isArray(rawMerge.discoveredTiles)) {
      for (const value of rawMerge.discoveredTiles) {
        if (typeof value === 'number' && Number.isInteger(value) && value >= 2) {
          discoveredSet.add(value);
        }
      }
    }

    const savedGame = sanitizeSavedGame(rawMerge.savedGame);
    if (savedGame) {
      for (const value of getBoardTileValues(savedGame.board)) {
        discoveredSet.add(value);
      }
    }

    const highestFromBoard = savedGame ? getHighestTileValue(savedGame.board) : 0;
    const rawHighestTile =
      typeof rawMerge.highestTile === 'number' &&
      Number.isFinite(rawMerge.highestTile)
        ? Math.max(0, Math.floor(rawMerge.highestTile))
        : 0;

    return {
      version: 1,
      unlockedAchievements,
      seenAchievements,
      villageMerge: {
        bestScore:
          typeof rawMerge.bestScore === 'number' &&
          Number.isFinite(rawMerge.bestScore)
            ? Math.max(0, Math.floor(rawMerge.bestScore), savedGame?.score ?? 0)
            : (savedGame?.score ?? 0),
        highestTile: Math.max(rawHighestTile, highestFromBoard),
        gamesPlayed:
          typeof rawMerge.gamesPlayed === 'number' &&
          Number.isFinite(rawMerge.gamesPlayed)
            ? Math.max(0, Math.floor(rawMerge.gamesPlayed))
            : 0,
        gamesWon:
          typeof rawMerge.gamesWon === 'number' &&
          Number.isFinite(rawMerge.gamesWon)
            ? Math.max(0, Math.floor(rawMerge.gamesWon))
            : 0,
        discoveredTiles: Array.from(discoveredSet).toSorted((a, b) => a - b),
        showNumbers:
          typeof rawMerge.showNumbers === 'boolean'
            ? rawMerge.showNumbers
            : true,
        savedGame,
      },
    };
  } catch {
    return fallback;
  }
};

const listeners = new Set<() => void>();
let cachedState: TavernState | null = null;
let hasBoundStorageListener = false;

const readStateFromStorage = (): TavernState => {
  if (typeof window === 'undefined') {
    return createDefaultTavernState();
  }
  try {
    return parseTavernState(window.localStorage.getItem(TAVERN_STORAGE_KEY));
  } catch {
    return createDefaultTavernState();
  }
};

const ensureStorageListener = () => {
  if (typeof window === 'undefined' || hasBoundStorageListener) {
    return;
  }
  hasBoundStorageListener = true;
  window.addEventListener('storage', (event) => {
    if (event.key === TAVERN_STORAGE_KEY) {
      cachedState = parseTavernState(event.newValue);
      for (const listener of listeners) {
        listener();
      }
    }
  });
};

export const getTavernState = (): TavernState => {
  if (!cachedState) {
    cachedState = readStateFromStorage();
  }
  return cachedState;
};

const SERVER_SNAPSHOT = createDefaultTavernState();

export const subscribeToTavernState = (listener: () => void): (() => void) => {
  ensureStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const updateTavernState = (
  updater: (current: TavernState) => TavernState,
): TavernState => {
  const current = getTavernState();
  const next = updater(current);
  if (next === current) {
    return current;
  }

  cachedState = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TAVERN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / private browsing errors while keeping in-memory state.
    }
  }

  for (const listener of listeners) {
    listener();
  }

  return next;
};

export const resetTavernStoreCacheForTests = () => {
  cachedState = null;
};

export const unlockTavernAchievements = (
  achievementIds: readonly TavernAchievementId[],
  unlockedAt = new Date().toISOString(),
): TavernAchievementId[] => {
  if (achievementIds.length === 0) {
    return [];
  }

  const newlyUnlocked: TavernAchievementId[] = [];
  updateTavernState((current) => {
    let changed = false;
    const nextUnlocked = { ...current.unlockedAchievements };

    for (const id of achievementIds) {
      if (!nextUnlocked[id]) {
        nextUnlocked[id] = unlockedAt;
        newlyUnlocked.push(id);
        changed = true;
      }
    }

    if (!changed) {
      return current;
    }

    return {
      ...current,
      unlockedAchievements: nextUnlocked,
    };
  });

  return newlyUnlocked;
};

export const markAllTavernAchievementsSeen = () => {
  updateTavernState((current) => {
    const unlockedIds = TAVERN_ACHIEVEMENTS.filter((achievement) =>
      Boolean(current.unlockedAchievements[achievement.id]),
    ).map((achievement) => achievement.id);
    if (unlockedIds.length === 0) {
      return current;
    }

    const seenSet = new Set(current.seenAchievements);
    let hasUnseen = false;
    for (const id of unlockedIds) {
      if (!seenSet.has(id)) {
        seenSet.add(id);
        hasUnseen = true;
      }
    }

    if (!hasUnseen) {
      return current;
    }

    return {
      ...current,
      seenAchievements: Array.from(seenSet),
    };
  });
};

export const ensureInitialVillageMergeGame = () => {
  updateTavernState((current) => {
    if (current.villageMerge.savedGame) {
      return current;
    }
    const fresh = createInitialVillageMergeGame();
    const discoveredSet = new Set(current.villageMerge.discoveredTiles);
    for (const value of getBoardTileValues(fresh.board)) {
      discoveredSet.add(value);
    }

    return {
      ...current,
      villageMerge: {
        ...current.villageMerge,
        highestTile: Math.max(
          current.villageMerge.highestTile,
          getHighestTileValue(fresh.board),
        ),
        gamesPlayed: current.villageMerge.gamesPlayed + 1,
        discoveredTiles: Array.from(discoveredSet).toSorted((a, b) => a - b),
        savedGame: fresh,
      },
    };
  });
};

export const saveVillageMergeProgress = (
  game: VillageMergeSavedGame,
  options?: { incrementGamesPlayed?: boolean; justWon?: boolean },
) => {
  updateTavernState((current) => {
    const discoveredSet = new Set(current.villageMerge.discoveredTiles);
    for (const value of getBoardTileValues(game.board)) {
      discoveredSet.add(value);
    }

    const highestTile = Math.max(
      current.villageMerge.highestTile,
      getHighestTileValue(game.board),
    );

    return {
      ...current,
      villageMerge: {
        ...current.villageMerge,
        bestScore: Math.max(current.villageMerge.bestScore, game.score),
        highestTile,
        gamesPlayed:
          current.villageMerge.gamesPlayed +
          (options?.incrementGamesPlayed ? 1 : 0),
        gamesWon:
          current.villageMerge.gamesWon + (options?.justWon ? 1 : 0),
        discoveredTiles: Array.from(discoveredSet).toSorted((a, b) => a - b),
        savedGame: game,
      },
    };
  });
};

export const setVillageMergeShowNumbers = (showNumbers: boolean) => {
  updateTavernState((current) => {
    if (current.villageMerge.showNumbers === showNumbers) {
      return current;
    }
    return {
      ...current,
      villageMerge: {
        ...current.villageMerge,
        showNumbers,
      },
    };
  });
};

export const useTavernState = (): TavernState =>
  useSyncExternalStore(
    subscribeToTavernState,
    getTavernState,
    () => SERVER_SNAPSHOT,
  );

export type OpenTavernRequest = {
  tab?: 'games' | 'achievements';
  gameId?: TavernGameId;
};

type OpenTavernListener = (request: OpenTavernRequest) => void;

const openTavernListeners = new Set<OpenTavernListener>();

export const openVillageTavern = (request: OpenTavernRequest = {}) => {
  for (const listener of openTavernListeners) {
    listener(request);
  }
};

export const subscribeToTavernOpenRequests = (
  listener: OpenTavernListener,
): (() => void) => {
  openTavernListeners.add(listener);
  return () => {
    openTavernListeners.delete(listener);
  };
};
