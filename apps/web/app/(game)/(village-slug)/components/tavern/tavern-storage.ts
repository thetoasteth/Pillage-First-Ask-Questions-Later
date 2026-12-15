import { useSyncExternalStore } from 'react';
import { env } from '@pillage-first/utils/env';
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
        if (
          typeof value === 'number' &&
          Number.isInteger(value) &&
          value >= 2
        ) {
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

    const highestFromBoard = savedGame
      ? getHighestTileValue(savedGame.board)
      : 0;
    const rawHighestTile =
      typeof rawMerge.highestTile === 'number' &&
      Number.isFinite(rawMerge.highestTile)
        ? Math.max(0, Math.floor(rawMerge.highestTile))
        : 0;

    const rawBoardUpdatedAt =
      typeof rawMerge.boardUpdatedAt === 'number' &&
      Number.isFinite(rawMerge.boardUpdatedAt) &&
      rawMerge.boardUpdatedAt > 0
        ? Math.floor(rawMerge.boardUpdatedAt)
        : undefined;
    const rawUpdatedAt =
      typeof parsed.updatedAt === 'number' &&
      Number.isFinite(parsed.updatedAt) &&
      parsed.updatedAt > 0
        ? Math.floor(parsed.updatedAt)
        : undefined;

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
        ...(rawBoardUpdatedAt !== undefined
          ? { boardUpdatedAt: rawBoardUpdatedAt }
          : {}),
      },
      ...(rawUpdatedAt !== undefined ? { updatedAt: rawUpdatedAt } : {}),
    };
  } catch {
    return fallback;
  }
};

export const hasMeaningfulTavernProgress = (state: TavernState): boolean =>
  Object.keys(state.unlockedAchievements).length > 0 ||
  state.villageMerge.gamesPlayed > 0 ||
  state.villageMerge.bestScore > 0 ||
  state.villageMerge.discoveredTiles.length > 0 ||
  state.villageMerge.savedGame !== null;

const pickNewerSavedGame = (
  local: TavernState['villageMerge'],
  remote: TavernState['villageMerge'],
): { boardUpdatedAt?: number; savedGame: VillageMergeSavedGame | null } => {
  if (!local.savedGame && !remote.savedGame) {
    const timestamp = Math.max(
      local.boardUpdatedAt ?? 0,
      remote.boardUpdatedAt ?? 0,
    );
    return {
      savedGame: null,
      ...(timestamp ? { boardUpdatedAt: timestamp } : {}),
    };
  }
  if (local.savedGame && !remote.savedGame) {
    return {
      ...(local.boardUpdatedAt !== undefined
        ? { boardUpdatedAt: local.boardUpdatedAt }
        : {}),
      savedGame: local.savedGame,
    };
  }
  if (!local.savedGame && remote.savedGame) {
    return {
      ...(remote.boardUpdatedAt !== undefined
        ? { boardUpdatedAt: remote.boardUpdatedAt }
        : {}),
      savedGame: remote.savedGame,
    };
  }

  const localTs = local.boardUpdatedAt ?? 0;
  const remoteTs = remote.boardUpdatedAt ?? 0;
  if (remoteTs > localTs) {
    return {
      boardUpdatedAt: remote.boardUpdatedAt,
      savedGame: remote.savedGame,
    };
  }
  if (localTs > remoteTs) {
    return {
      boardUpdatedAt: local.boardUpdatedAt,
      savedGame: local.savedGame,
    };
  }

  // Same or missing board timestamps (e.g. legacy localStorage saves): prefer
  // whichever board has progressed further.
  const localGame = local.savedGame!;
  const remoteGame = remote.savedGame!;
  const chooseRemote =
    remoteGame.moveCount > localGame.moveCount ||
    (remoteGame.moveCount === localGame.moveCount &&
      remoteGame.score >= localGame.score);

  const chosenTs = localTs > 0 ? localTs : undefined;
  return {
    ...(chosenTs !== undefined ? { boardUpdatedAt: chosenTs } : {}),
    savedGame: chooseRemote ? remoteGame : localGame,
  };
};

export const mergeTavernStates = (
  local: TavernState,
  remote: TavernState,
): TavernState => {
  const unlockedAchievements: Partial<Record<TavernAchievementId, string>> = {};
  const seenSet = new Set<TavernAchievementId>([
    ...local.seenAchievements,
    ...remote.seenAchievements,
  ]);

  for (const achievement of TAVERN_ACHIEVEMENTS) {
    const a = local.unlockedAchievements[achievement.id];
    const b = remote.unlockedAchievements[achievement.id];
    if (a && b) {
      unlockedAchievements[achievement.id] = a.localeCompare(b) <= 0 ? a : b;
    } else if (a || b) {
      unlockedAchievements[achievement.id] = a ?? b;
    }
  }

  const seenAchievements = TAVERN_ACHIEVEMENTS.map((a) => a.id).filter((id) =>
    seenSet.has(id),
  );

  const { boardUpdatedAt, savedGame } = pickNewerSavedGame(
    local.villageMerge,
    remote.villageMerge,
  );

  const discoveredSet = new Set<number>([
    ...local.villageMerge.discoveredTiles,
    ...remote.villageMerge.discoveredTiles,
  ]);
  if (savedGame) {
    for (const value of getBoardTileValues(savedGame.board)) {
      discoveredSet.add(value);
    }
  }

  const highestFromBoard = savedGame ? getHighestTileValue(savedGame.board) : 0;
  const localUpdatedAt = local.updatedAt ?? 0;
  const remoteUpdatedAt = remote.updatedAt ?? 0;
  const mergedUpdatedAt = Math.max(localUpdatedAt, remoteUpdatedAt);

  return {
    version: 1,
    unlockedAchievements,
    seenAchievements,
    villageMerge: {
      bestScore: Math.max(
        local.villageMerge.bestScore,
        remote.villageMerge.bestScore,
        savedGame?.score ?? 0,
      ),
      highestTile: Math.max(
        local.villageMerge.highestTile,
        remote.villageMerge.highestTile,
        highestFromBoard,
      ),
      gamesPlayed: Math.max(
        local.villageMerge.gamesPlayed,
        remote.villageMerge.gamesPlayed,
      ),
      gamesWon: Math.max(
        local.villageMerge.gamesWon,
        remote.villageMerge.gamesWon,
      ),
      discoveredTiles: Array.from(discoveredSet).toSorted((a, b) => a - b),
      showNumbers:
        remoteUpdatedAt >= localUpdatedAt
          ? remote.villageMerge.showNumbers
          : local.villageMerge.showNumbers,
      savedGame,
      ...(boardUpdatedAt !== undefined ? { boardUpdatedAt } : {}),
    },
    ...(mergedUpdatedAt > 0 ? { updatedAt: mergedUpdatedAt } : {}),
  };
};

const TAVERN_SYNC_DEBOUNCE_MS = 1_500;

const listeners = new Set<() => void>();
let cachedState: TavernState | null = null;
let hasBoundStorageListener = false;
let pendingUploadTimer: ReturnType<typeof setTimeout> | null = null;
let hasPendingUpload = false;
let revision: string | null = null;
let inFlightSync: Promise<void> | null = null;

const writeStateLocally = (next: TavernState): void => {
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
};

const reconcileTavern = async (pull: boolean, keepalive?: boolean) => {
  try {
    let shouldPull = pull;
    // A stale PUT returns the current state and ETag. Merge with the latest
    // local moves (including any made while waiting), then retry conditionally.
    for (let attempt = 0; attempt < 4; attempt++) {
      const read = shouldPull || !revision;
      const response = await fetch('/api/tavern', {
        cache: 'no-store',
        keepalive,
        signal: AbortSignal.timeout(12_000),
        ...(read
          ? { method: 'GET' }
          : {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'If-Match': revision!,
              },
              body: JSON.stringify(getTavernState()),
            }),
      });
      if (!response.ok && response.status !== 409) {
        break;
      }
      revision = response.headers.get('ETag');
      const payload = (await response.json()) as { state?: unknown };
      const local = getTavernState();
      if (!payload.state) {
        hasPendingUpload = hasMeaningfulTavernProgress(local);
      } else {
        const remote = parseTavernState(JSON.stringify(payload.state));
        const merged = mergeTavernStates(local, remote);
        const serialized = JSON.stringify(merged);
        if (serialized !== JSON.stringify(local)) {
          writeStateLocally(merged);
        }
        hasPendingUpload = serialized !== JSON.stringify(remote);
      }
      if (!hasPendingUpload) {
        return;
      }
      if (!revision) {
        break;
      }
      shouldPull = false;
    }
  } catch {
    // The local copy is persisted. Re-read before sending after a disconnect.
  }
  revision = null;
  hasPendingUpload ||= hasMeaningfulTavernProgress(getTavernState());
};

const syncTavern = async (
  pull: boolean,
  keepalive?: boolean,
): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }
  while (inFlightSync) {
    await inFlightSync;
  }
  if (!pull && !hasPendingUpload) {
    return;
  }
  const task = reconcileTavern(pull, keepalive);
  inFlightSync = task;
  try {
    await task;
  } finally {
    if (inFlightSync === task) {
      inFlightSync = null;
    }
  }
};

const scheduleTavernUpload = (): void => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  hasPendingUpload = true;
  if (pendingUploadTimer !== null) {
    clearTimeout(pendingUploadTimer);
  }
  pendingUploadTimer = setTimeout(() => {
    pendingUploadTimer = null;
    void syncTavern(false);
  }, TAVERN_SYNC_DEBOUNCE_MS);
};

export const flushPendingTavernSync = async (options?: {
  keepalive?: boolean;
}): Promise<boolean> => {
  if (pendingUploadTimer !== null) {
    clearTimeout(pendingUploadTimer);
    pendingUploadTimer = null;
  }
  await syncTavern(false, options?.keepalive);
  return !hasPendingUpload;
};

export const syncTavernStateFromServer = () => syncTavern(true);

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

  const stamped: TavernState = {
    ...next,
    updatedAt: Date.now(),
  };

  writeStateLocally(stamped);
  scheduleTavernUpload();

  return stamped;
};

export const resetTavernStoreCacheForTests = () => {
  cachedState = null;
  if (pendingUploadTimer !== null) {
    clearTimeout(pendingUploadTimer);
    pendingUploadTimer = null;
  }
  hasPendingUpload = false;
  revision = null;
  inFlightSync = null;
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
        boardUpdatedAt: Date.now(),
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
        gamesWon: current.villageMerge.gamesWon + (options?.justWon ? 1 : 0),
        discoveredTiles: Array.from(discoveredSet).toSorted((a, b) => a - b),
        savedGame: game,
        boardUpdatedAt: Date.now(),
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
