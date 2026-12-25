import { useSyncExternalStore } from 'react';
import { env } from '@pillage-first/utils/env';
import {
  CRACK_VAULT_CODE_LENGTH,
  CRACK_VAULT_MAX_GUESSES,
  createInitialCrackVaultGame,
} from './crack-vault-engine';
import { TAVERN_ACHIEVEMENTS } from './tavern-achievements';
import {
  createInitialTavernDiceGame,
  TAVERN_DICE_COUNT,
} from './tavern-dice-engine';
import type {
  CrackVaultGuess,
  CrackVaultSavedGame,
  CrackVaultStats,
  CrackVaultStatus,
  CrackVaultSymbol,
  TavernAchievementId,
  TavernDiceDie,
  TavernDiceDieStatus,
  TavernDicePhase,
  TavernDiceSavedGame,
  TavernDiceStats,
  TavernDiceValue,
  TavernDiceWinner,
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

export const createDefaultTavernDiceStats = (): TavernDiceStats => ({
  bestTurn: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  hotDiceTriggered: 0,
  fewestTurnsWin: null,
  savedGame: null,
});

export const createDefaultCrackVaultStats = (): CrackVaultStats => ({
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  bestStreak: 0,
  fewestGuessesWin: null,
  savedGame: null,
});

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
  tavernDice: createDefaultTavernDiceStats(),
  crackVault: createDefaultCrackVaultStats(),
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

const isValidDieValue = (value: unknown): value is TavernDiceValue =>
  value === 1 ||
  value === 2 ||
  value === 3 ||
  value === 4 ||
  value === 5 ||
  value === 6;

const isValidDieStatus = (value: unknown): value is TavernDiceDieStatus =>
  value === 'rolled' || value === 'selected' || value === 'locked';

const isValidDicePhase = (value: unknown): value is TavernDicePhase =>
  value === 'ready' ||
  value === 'rolling' ||
  value === 'busted' ||
  value === 'finished';

const isValidDiceWinner = (value: unknown): value is TavernDiceWinner =>
  value === null || value === 'player' || value === 'innkeeper';

const sanitizeDiceSavedGame = (value: unknown): TavernDiceSavedGame | null => {
  if (!isRecord(value) || !Array.isArray(value.dice)) {
    return null;
  }
  if (value.dice.length !== TAVERN_DICE_COUNT) {
    return null;
  }

  const dice: TavernDiceDie[] = [];
  for (const [index, entry] of value.dice.entries()) {
    if (
      !isRecord(entry) ||
      !isValidDieValue(entry.value) ||
      !isValidDieStatus(entry.status)
    ) {
      return null;
    }
    dice.push({
      id:
        typeof entry.id === 'number' && Number.isInteger(entry.id)
          ? entry.id
          : index,
      value: entry.value,
      status: entry.status,
    });
  }

  if (
    !isValidDicePhase(value.phase) ||
    !isValidDiceWinner(value.winner ?? null) ||
    typeof value.playerScore !== 'number' ||
    !Number.isFinite(value.playerScore) ||
    typeof value.innkeeperScore !== 'number' ||
    !Number.isFinite(value.innkeeperScore) ||
    typeof value.turnScore !== 'number' ||
    !Number.isFinite(value.turnScore) ||
    typeof value.turnCount !== 'number' ||
    !Number.isFinite(value.turnCount) ||
    typeof value.rollNumber !== 'number' ||
    !Number.isFinite(value.rollNumber)
  ) {
    return null;
  }

  return {
    dice,
    phase: value.phase,
    playerScore: Math.max(0, Math.floor(value.playerScore)),
    innkeeperScore: Math.max(0, Math.floor(value.innkeeperScore)),
    turnScore: Math.max(0, Math.floor(value.turnScore)),
    turnCount: Math.max(1, Math.floor(value.turnCount)),
    rollNumber: Math.max(0, Math.floor(value.rollNumber)),
    hotDiceCount:
      typeof value.hotDiceCount === 'number' &&
      Number.isFinite(value.hotDiceCount)
        ? Math.max(0, Math.floor(value.hotDiceCount))
        : 0,
    lastInnkeeperNote:
      typeof value.lastInnkeeperNote === 'string'
        ? value.lastInnkeeperNote
        : null,
    winner: isValidDiceWinner(value.winner) ? value.winner : null,
  };
};

const parseTavernDiceStats = (raw: unknown): TavernDiceStats => {
  if (!isRecord(raw)) {
    return createDefaultTavernDiceStats();
  }
  const savedGame = sanitizeDiceSavedGame(raw.savedGame);
  const rawGameUpdatedAt =
    typeof raw.gameUpdatedAt === 'number' &&
    Number.isFinite(raw.gameUpdatedAt) &&
    raw.gameUpdatedAt > 0
      ? Math.floor(raw.gameUpdatedAt)
      : undefined;
  const rawFewestTurns =
    typeof raw.fewestTurnsWin === 'number' &&
    Number.isFinite(raw.fewestTurnsWin) &&
    raw.fewestTurnsWin >= 1
      ? Math.floor(raw.fewestTurnsWin)
      : null;

  return {
    bestTurn:
      typeof raw.bestTurn === 'number' && Number.isFinite(raw.bestTurn)
        ? Math.max(0, Math.floor(raw.bestTurn))
        : 0,
    gamesPlayed:
      typeof raw.gamesPlayed === 'number' && Number.isFinite(raw.gamesPlayed)
        ? Math.max(0, Math.floor(raw.gamesPlayed))
        : 0,
    gamesWon:
      typeof raw.gamesWon === 'number' && Number.isFinite(raw.gamesWon)
        ? Math.max(0, Math.floor(raw.gamesWon))
        : 0,
    hotDiceTriggered:
      typeof raw.hotDiceTriggered === 'number' &&
      Number.isFinite(raw.hotDiceTriggered)
        ? Math.max(0, Math.floor(raw.hotDiceTriggered))
        : 0,
    fewestTurnsWin: rawFewestTurns,
    savedGame,
    ...(rawGameUpdatedAt !== undefined
      ? { gameUpdatedAt: rawGameUpdatedAt }
      : {}),
  };
};

const isValidVaultSymbol = (value: unknown): value is CrackVaultSymbol =>
  value === 0 ||
  value === 1 ||
  value === 2 ||
  value === 3 ||
  value === 4 ||
  value === 5;

const isValidVaultStatus = (value: unknown): value is CrackVaultStatus =>
  value === 'playing' || value === 'won' || value === 'lost';

const sanitizeCrackVaultSavedGame = (
  value: unknown,
): CrackVaultSavedGame | null => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.secret) ||
    value.secret.length !== CRACK_VAULT_CODE_LENGTH ||
    !value.secret.every(isValidVaultSymbol) ||
    !Array.isArray(value.guesses) ||
    value.guesses.length > CRACK_VAULT_MAX_GUESSES ||
    !Array.isArray(value.draft) ||
    value.draft.length > CRACK_VAULT_CODE_LENGTH ||
    !value.draft.every(isValidVaultSymbol) ||
    !isValidVaultStatus(value.status)
  ) {
    return null;
  }

  const guesses: CrackVaultGuess[] = [];
  for (const entry of value.guesses) {
    if (
      !isRecord(entry) ||
      !Array.isArray(entry.code) ||
      entry.code.length !== CRACK_VAULT_CODE_LENGTH ||
      !entry.code.every(isValidVaultSymbol) ||
      typeof entry.exact !== 'number' ||
      !Number.isInteger(entry.exact) ||
      entry.exact < 0 ||
      entry.exact > CRACK_VAULT_CODE_LENGTH ||
      typeof entry.misplaced !== 'number' ||
      !Number.isInteger(entry.misplaced) ||
      entry.misplaced < 0 ||
      entry.misplaced > CRACK_VAULT_CODE_LENGTH
    ) {
      return null;
    }
    guesses.push({
      code: [...entry.code],
      exact: entry.exact,
      misplaced: entry.misplaced,
    });
  }

  return {
    secret: [...value.secret],
    guesses,
    draft: [...value.draft],
    status: value.status,
  };
};

const parseCrackVaultStats = (raw: unknown): CrackVaultStats => {
  if (!isRecord(raw)) {
    return createDefaultCrackVaultStats();
  }
  const savedGame = sanitizeCrackVaultSavedGame(raw.savedGame);
  const rawGameUpdatedAt =
    typeof raw.gameUpdatedAt === 'number' &&
    Number.isFinite(raw.gameUpdatedAt) &&
    raw.gameUpdatedAt > 0
      ? Math.floor(raw.gameUpdatedAt)
      : undefined;
  const rawFewest =
    typeof raw.fewestGuessesWin === 'number' &&
    Number.isFinite(raw.fewestGuessesWin) &&
    raw.fewestGuessesWin >= 1
      ? Math.floor(raw.fewestGuessesWin)
      : null;

  return {
    gamesPlayed:
      typeof raw.gamesPlayed === 'number' && Number.isFinite(raw.gamesPlayed)
        ? Math.max(0, Math.floor(raw.gamesPlayed))
        : 0,
    gamesWon:
      typeof raw.gamesWon === 'number' && Number.isFinite(raw.gamesWon)
        ? Math.max(0, Math.floor(raw.gamesWon))
        : 0,
    currentStreak:
      typeof raw.currentStreak === 'number' &&
      Number.isFinite(raw.currentStreak)
        ? Math.max(0, Math.floor(raw.currentStreak))
        : 0,
    bestStreak:
      typeof raw.bestStreak === 'number' && Number.isFinite(raw.bestStreak)
        ? Math.max(0, Math.floor(raw.bestStreak))
        : 0,
    fewestGuessesWin: rawFewest,
    savedGame,
    ...(rawGameUpdatedAt !== undefined
      ? { gameUpdatedAt: rawGameUpdatedAt }
      : {}),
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
      tavernDice: parseTavernDiceStats(parsed.tavernDice),
      crackVault: parseCrackVaultStats(parsed.crackVault),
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
  state.villageMerge.savedGame !== null ||
  state.tavernDice.gamesPlayed > 0 ||
  state.tavernDice.bestTurn > 0 ||
  state.tavernDice.savedGame !== null ||
  state.crackVault.gamesPlayed > 0 ||
  state.crackVault.gamesWon > 0 ||
  state.crackVault.savedGame !== null;

const pickNewerCrackVaultSavedGame = (
  local: CrackVaultStats,
  remote: CrackVaultStats,
): {
  gameUpdatedAt?: number;
  savedGame: CrackVaultSavedGame | null;
  preferRemote: boolean;
} => {
  if (!local.savedGame && !remote.savedGame) {
    const timestamp = Math.max(
      local.gameUpdatedAt ?? 0,
      remote.gameUpdatedAt ?? 0,
    );
    return {
      savedGame: null,
      preferRemote: (remote.gameUpdatedAt ?? 0) > (local.gameUpdatedAt ?? 0),
      ...(timestamp ? { gameUpdatedAt: timestamp } : {}),
    };
  }
  if (local.savedGame && !remote.savedGame) {
    return {
      ...(local.gameUpdatedAt !== undefined
        ? { gameUpdatedAt: local.gameUpdatedAt }
        : {}),
      savedGame: local.savedGame,
      preferRemote: false,
    };
  }
  if (!local.savedGame && remote.savedGame) {
    return {
      ...(remote.gameUpdatedAt !== undefined
        ? { gameUpdatedAt: remote.gameUpdatedAt }
        : {}),
      savedGame: remote.savedGame,
      preferRemote: true,
    };
  }

  const localTs = local.gameUpdatedAt ?? 0;
  const remoteTs = remote.gameUpdatedAt ?? 0;
  if (remoteTs > localTs) {
    return {
      gameUpdatedAt: remote.gameUpdatedAt,
      savedGame: remote.savedGame,
      preferRemote: true,
    };
  }
  if (localTs > remoteTs) {
    return {
      gameUpdatedAt: local.gameUpdatedAt,
      savedGame: local.savedGame,
      preferRemote: false,
    };
  }

  const localGame = local.savedGame!;
  const remoteGame = remote.savedGame!;
  const chooseRemote =
    remoteGame.guesses.length > localGame.guesses.length ||
    (remoteGame.guesses.length === localGame.guesses.length &&
      remoteGame.draft.length >= localGame.draft.length);

  const chosenTs = localTs > 0 ? localTs : undefined;
  return {
    ...(chosenTs !== undefined ? { gameUpdatedAt: chosenTs } : {}),
    savedGame: chooseRemote ? remoteGame : localGame,
    preferRemote: chooseRemote,
  };
};

const pickNewerDiceSavedGame = (
  local: TavernDiceStats,
  remote: TavernDiceStats,
): { gameUpdatedAt?: number; savedGame: TavernDiceSavedGame | null } => {
  if (!local.savedGame && !remote.savedGame) {
    const timestamp = Math.max(
      local.gameUpdatedAt ?? 0,
      remote.gameUpdatedAt ?? 0,
    );
    return {
      savedGame: null,
      ...(timestamp ? { gameUpdatedAt: timestamp } : {}),
    };
  }
  if (local.savedGame && !remote.savedGame) {
    return {
      ...(local.gameUpdatedAt !== undefined
        ? { gameUpdatedAt: local.gameUpdatedAt }
        : {}),
      savedGame: local.savedGame,
    };
  }
  if (!local.savedGame && remote.savedGame) {
    return {
      ...(remote.gameUpdatedAt !== undefined
        ? { gameUpdatedAt: remote.gameUpdatedAt }
        : {}),
      savedGame: remote.savedGame,
    };
  }

  const localTs = local.gameUpdatedAt ?? 0;
  const remoteTs = remote.gameUpdatedAt ?? 0;
  if (remoteTs > localTs) {
    return {
      gameUpdatedAt: remote.gameUpdatedAt,
      savedGame: remote.savedGame,
    };
  }
  if (localTs > remoteTs) {
    return {
      gameUpdatedAt: local.gameUpdatedAt,
      savedGame: local.savedGame,
    };
  }

  const localGame = local.savedGame!;
  const remoteGame = remote.savedGame!;
  const chooseRemote =
    remoteGame.rollNumber > localGame.rollNumber ||
    (remoteGame.rollNumber === localGame.rollNumber &&
      remoteGame.playerScore >= localGame.playerScore);

  const chosenTs = localTs > 0 ? localTs : undefined;
  return {
    ...(chosenTs !== undefined ? { gameUpdatedAt: chosenTs } : {}),
    savedGame: chooseRemote ? remoteGame : localGame,
  };
};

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
  const { gameUpdatedAt: diceUpdatedAt, savedGame: diceSavedGame } =
    pickNewerDiceSavedGame(local.tavernDice, remote.tavernDice);
  const {
    gameUpdatedAt: vaultUpdatedAt,
    savedGame: vaultSavedGame,
    preferRemote: preferRemoteVault,
  } = pickNewerCrackVaultSavedGame(local.crackVault, remote.crackVault);

  const fewestTurnsCandidates = [
    local.tavernDice.fewestTurnsWin,
    remote.tavernDice.fewestTurnsWin,
  ].filter((value): value is number => value !== null && value >= 1);
  const fewestTurnsWin =
    fewestTurnsCandidates.length > 0
      ? Math.min(...fewestTurnsCandidates)
      : null;

  const fewestGuessesCandidates = [
    local.crackVault.fewestGuessesWin,
    remote.crackVault.fewestGuessesWin,
  ].filter((value): value is number => value !== null && value >= 1);
  const fewestGuessesWin =
    fewestGuessesCandidates.length > 0
      ? Math.min(...fewestGuessesCandidates)
      : null;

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
    tavernDice: {
      bestTurn: Math.max(local.tavernDice.bestTurn, remote.tavernDice.bestTurn),
      gamesPlayed: Math.max(
        local.tavernDice.gamesPlayed,
        remote.tavernDice.gamesPlayed,
      ),
      gamesWon: Math.max(local.tavernDice.gamesWon, remote.tavernDice.gamesWon),
      hotDiceTriggered: Math.max(
        local.tavernDice.hotDiceTriggered,
        remote.tavernDice.hotDiceTriggered,
      ),
      fewestTurnsWin,
      savedGame: diceSavedGame,
      ...(diceUpdatedAt !== undefined ? { gameUpdatedAt: diceUpdatedAt } : {}),
    },
    crackVault: {
      gamesPlayed: Math.max(
        local.crackVault.gamesPlayed,
        remote.crackVault.gamesPlayed,
      ),
      gamesWon: Math.max(local.crackVault.gamesWon, remote.crackVault.gamesWon),
      currentStreak: preferRemoteVault
        ? remote.crackVault.currentStreak
        : local.crackVault.currentStreak,
      bestStreak: Math.max(
        local.crackVault.bestStreak,
        remote.crackVault.bestStreak,
      ),
      fewestGuessesWin,
      savedGame: vaultSavedGame,
      ...(vaultUpdatedAt !== undefined
        ? { gameUpdatedAt: vaultUpdatedAt }
        : {}),
    },
    ...(mergedUpdatedAt > 0 ? { updatedAt: mergedUpdatedAt } : {}),
  };
};

const TAVERN_SYNC_DEBOUNCE_MS = 1_500;

const listeners = new Set<() => void>();
const syncStatusListeners = new Set<() => void>();
let cachedState: TavernState | null = null;
let hasBoundStorageListener = false;
let pendingUploadTimer: ReturnType<typeof setTimeout> | null = null;
let hasPendingUpload = false;
let revision: string | null = null;
let inFlightSync: Promise<void> | null = null;
let hasSyncedFromServer = false;
let activeServerPulls = 0;
let serverSyncVersion = 0;

const notifySyncStatusListeners = (): void => {
  for (const listener of syncStatusListeners) {
    listener();
  }
};

const normalizeRevision = (etag: string | null): string | null => {
  if (!etag) {
    return null;
  }
  const normalized = etag.trim().replace(/^W\//i, '');
  return normalized || null;
};

const createTimeoutSignal = (ms: number): AbortSignal | undefined =>
  typeof AbortSignal !== 'undefined' &&
  typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined;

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
        signal: keepalive ? undefined : createTimeoutSignal(12_000),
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
      revision = normalizeRevision(response.headers.get('ETag'));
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
      hasSyncedFromServer = true;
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
  const hadSynced = hasSyncedFromServer;
  if (pull) {
    activeServerPulls += 1;
    notifySyncStatusListeners();
  }
  try {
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
  } finally {
    if (pull) {
      activeServerPulls = Math.max(0, activeServerPulls - 1);
      if (hasSyncedFromServer && activeServerPulls === 0) {
        serverSyncVersion += 1;
      }
      notifySyncStatusListeners();
    } else if (hasSyncedFromServer && !hadSynced && activeServerPulls === 0) {
      serverSyncVersion += 1;
      notifySyncStatusListeners();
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

export const isTavernReadyForAchievementChecks = (): boolean => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return true;
  }
  return hasSyncedFromServer && activeServerPulls === 0;
};

const getTavernSyncReadyVersion = (): number => {
  if (typeof window === 'undefined') {
    return 0;
  }
  if (!env.SERVER_WORLD_STORAGE) {
    return 1;
  }
  return hasSyncedFromServer && activeServerPulls === 0 ? serverSyncVersion : 0;
};

export const subscribeToTavernSyncStatus = (
  listener: () => void,
): (() => void) => {
  syncStatusListeners.add(listener);
  return () => {
    syncStatusListeners.delete(listener);
  };
};

export const useTavernSyncReadyVersion = (): number =>
  useSyncExternalStore(
    subscribeToTavernSyncStatus,
    getTavernSyncReadyVersion,
    () => 0,
  );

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
  hasSyncedFromServer = false;
  activeServerPulls = 0;
  serverSyncVersion = 0;
  notifySyncStatusListeners();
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

export const ensureInitialVillageMergeGame = (options?: {
  resetIfFinished?: boolean;
}) => {
  updateTavernState((current) => {
    const existing = current.villageMerge.savedGame;
    const isFinished = Boolean(existing?.isGameOver);
    if (existing && !(options?.resetIfFinished && isFinished)) {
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

export const resetFinishedVillageMergeGame = () => {
  if (getTavernState().villageMerge.savedGame?.isGameOver) {
    ensureInitialVillageMergeGame({ resetIfFinished: true });
  }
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

export const ensureInitialTavernDiceGame = (options?: {
  resetIfFinished?: boolean;
}) => {
  updateTavernState((current) => {
    const existing = current.tavernDice.savedGame;
    const isFinished =
      existing !== null &&
      (existing.phase === 'finished' || existing.winner !== null);
    if (existing && !(options?.resetIfFinished && isFinished)) {
      return current;
    }
    const fresh = createInitialTavernDiceGame();
    return {
      ...current,
      tavernDice: {
        ...current.tavernDice,
        gamesPlayed: current.tavernDice.gamesPlayed + 1,
        savedGame: fresh,
        gameUpdatedAt: Date.now(),
      },
    };
  });
};

export const resetFinishedTavernDiceGame = () => {
  const saved = getTavernState().tavernDice.savedGame;
  if (saved && (saved.phase === 'finished' || saved.winner !== null)) {
    ensureInitialTavernDiceGame({ resetIfFinished: true });
  }
};

export const saveTavernDiceProgress = (
  game: TavernDiceSavedGame,
  options?: {
    incrementGamesPlayed?: boolean;
    bankedAmount?: number;
    triggeredHotDice?: boolean;
    playerJustWon?: boolean;
  },
) => {
  updateTavernState((current) => {
    const bestTurn = Math.max(
      current.tavernDice.bestTurn,
      options?.bankedAmount ?? 0,
    );
    const prevFewest = current.tavernDice.fewestTurnsWin;
    const fewestTurnsWin = options?.playerJustWon
      ? prevFewest === null
        ? game.turnCount
        : Math.min(prevFewest, game.turnCount)
      : prevFewest;

    return {
      ...current,
      tavernDice: {
        ...current.tavernDice,
        bestTurn,
        gamesPlayed:
          current.tavernDice.gamesPlayed +
          (options?.incrementGamesPlayed ? 1 : 0),
        gamesWon:
          current.tavernDice.gamesWon + (options?.playerJustWon ? 1 : 0),
        hotDiceTriggered:
          current.tavernDice.hotDiceTriggered +
          (options?.triggeredHotDice ? 1 : 0),
        fewestTurnsWin,
        savedGame: game,
        gameUpdatedAt: Date.now(),
      },
    };
  });
};

export const ensureInitialCrackVaultGame = (options?: {
  resetIfFinished?: boolean;
}) => {
  updateTavernState((current) => {
    const existing = current.crackVault.savedGame;
    const isFinished = existing !== null && existing.status !== 'playing';
    if (existing && !(options?.resetIfFinished && isFinished)) {
      return current;
    }
    const fresh = createInitialCrackVaultGame();
    return {
      ...current,
      crackVault: {
        ...current.crackVault,
        gamesPlayed: current.crackVault.gamesPlayed + 1,
        savedGame: fresh,
        gameUpdatedAt: Date.now(),
      },
    };
  });
};

export const resetFinishedCrackVaultGame = () => {
  const saved = getTavernState().crackVault.savedGame;
  if (saved && saved.status !== 'playing') {
    ensureInitialCrackVaultGame({ resetIfFinished: true });
  }
};

export const saveCrackVaultProgress = (
  game: CrackVaultSavedGame,
  options?: {
    incrementGamesPlayed?: boolean;
    justWon?: boolean;
    justLost?: boolean;
  },
) => {
  updateTavernState((current) => {
    const nextCurrentStreak = options?.justWon
      ? current.crackVault.currentStreak + 1
      : options?.justLost
        ? 0
        : current.crackVault.currentStreak;
    const nextBestStreak = Math.max(
      current.crackVault.bestStreak,
      nextCurrentStreak,
    );
    const prevFewest = current.crackVault.fewestGuessesWin;
    const guessesCount = game.guesses.length;
    const fewestGuessesWin =
      options?.justWon && guessesCount >= 1
        ? prevFewest === null
          ? guessesCount
          : Math.min(prevFewest, guessesCount)
        : prevFewest;

    return {
      ...current,
      crackVault: {
        ...current.crackVault,
        gamesPlayed:
          current.crackVault.gamesPlayed +
          (options?.incrementGamesPlayed ? 1 : 0),
        gamesWon: current.crackVault.gamesWon + (options?.justWon ? 1 : 0),
        currentStreak: nextCurrentStreak,
        bestStreak: nextBestStreak,
        fewestGuessesWin,
        savedGame: game,
        gameUpdatedAt: Date.now(),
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
