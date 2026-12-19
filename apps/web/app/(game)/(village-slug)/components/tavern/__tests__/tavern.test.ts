// @vitest-environment happy-dom

import { beforeEach, describe, expect, test } from 'vitest';
import {
  appendCrackVaultDraftSymbol,
  clearCrackVaultDraft,
  createInitialCrackVaultGame,
  evaluateCrackVaultGuess,
  popCrackVaultDraftSymbol,
  removeCrackVaultDraftSymbolAt,
  submitCrackVaultGuess,
} from 'app/(game)/(village-slug)/components/tavern/crack-vault-engine';
import {
  getNewlyMetAchievementIds,
  getUnseenUnlockedAchievements,
  isTavernGameUnlocked,
  TAVERN_ACHIEVEMENT_BY_ID,
} from 'app/(game)/(village-slug)/components/tavern/tavern-achievements';
import {
  acknowledgeTavernDiceBust,
  bankTavernDiceTurn,
  createInitialTavernDiceGame,
  evaluateDiceSelection,
  findBestScoringSubset,
  getScorableDieIndices,
  hasAnyScoringCombination,
  rollTavernDice,
  TAVERN_DICE_TARGET_SCORE,
  toggleTavernDieSelection,
} from 'app/(game)/(village-slug)/components/tavern/tavern-dice-engine';
import {
  createDefaultTavernState,
  ensureInitialCrackVaultGame,
  ensureInitialTavernDiceGame,
  ensureInitialVillageMergeGame,
  getTavernState,
  markAllTavernAchievementsSeen,
  mergeTavernStates,
  parseTavernState,
  resetFinishedCrackVaultGame,
  resetFinishedTavernDiceGame,
  resetFinishedVillageMergeGame,
  resetTavernStoreCacheForTests,
  saveCrackVaultProgress,
  saveTavernDiceProgress,
  saveVillageMergeProgress,
  setVillageMergeShowNumbers,
  TAVERN_STORAGE_KEY,
  unlockTavernAchievements,
} from 'app/(game)/(village-slug)/components/tavern/tavern-storage';
import type {
  CrackVaultSavedGame,
  TavernDiceSavedGame,
  TavernProgressSnapshot,
  VillageMergeBoard,
  VillageMergeSavedGame,
} from 'app/(game)/(village-slug)/components/tavern/tavern-types';
import {
  applyVillageMergeMove,
  canMakeAnyMove,
  createInitialVillageMergeGame,
  getVillageMergeTileMetadata,
} from 'app/(game)/(village-slug)/components/tavern/village-merge-engine';

const boardFromValues = (rows: (number | null)[][]): VillageMergeBoard => {
  let id = 1;
  return rows.map((row) =>
    row.map((value) => (value === null ? null : { id: id++, value })),
  );
};

const valuesFromBoard = (board: VillageMergeBoard): (number | null)[][] =>
  board.map((row) => row.map((tile) => tile?.value ?? null));

const makeGame = (
  rows: (number | null)[][],
  overrides: Partial<VillageMergeSavedGame> = {},
): VillageMergeSavedGame => ({
  board: boardFromValues(rows),
  score: 0,
  moveCount: 0,
  hasWon: false,
  keepPlaying: false,
  isGameOver: false,
  nextTileId: 100,
  ...overrides,
});

const baseSnapshot = (
  overrides: Partial<TavernProgressSnapshot> = {},
): TavernProgressSnapshot => ({
  maxMainBuildingLevel: 1,
  highestVillagePopulation: 2,
  totalPopulation: 2,
  villageCount: 1,
  heroLevel: 0,
  builtBuildingIds: new Set(['MAIN_BUILDING']),
  villageMergeHighestTile: 0,
  tavernDiceBestTurn: 0,
  tavernDiceGamesWon: 0,
  tavernDiceHotDice: 0,
  crackVaultGamesWon: 0,
  crackVaultBestStreak: 0,
  crackVaultFewestGuesses: null,
  ...overrides,
});

describe('village-merge-engine', () => {
  test('creates an initial 4x4 board with exactly two starter tiles', () => {
    const game = createInitialVillageMergeGame(() => 0.1);
    const values = valuesFromBoard(game.board)
      .flat()
      .filter((v): v is number => v !== null);

    expect(values).toHaveLength(2);
    expect(values.every((value) => value === 2 || value === 4)).toBe(true);
    expect(game.score).toBe(0);
    expect(game.isGameOver).toBe(false);
    expect(game.hasWon).toBe(false);
  });

  test('merges each tile at most once per move and scores merged values', () => {
    const game = makeGame([
      [2, 2, 2, 2],
      [4, 2, 2, null],
      [null, null, null, null],
      [null, null, null, null],
    ]);

    const result = applyVillageMergeMove(game, 'left', () => 0);

    expect(result.moved).toBe(true);
    expect(result.gainedScore).toBe(12);
    expect(result.game.score).toBe(12);
    expect(result.game.moveCount).toBe(1);

    const row0 = valuesFromBoard(result.game.board)[0];
    const row1 = valuesFromBoard(result.game.board)[1];
    // Row 0: [2, 2, 2, 2] -> [4, 4, null, null] (spawn lands at first empty cell [0,2])
    expect(row0?.[0]).toBe(4);
    expect(row0?.[1]).toBe(4);
    // Row 1: [4, 2, 2, null] -> [4, 4, null, null] (not [8, ...])
    expect(row1).toEqual([4, 4, null, null]);
  });

  test('slides and merges cleanly in right, up, and down directions', () => {
    const rightResult = applyVillageMergeMove(
      makeGame([
        [null, 2, null, 2],
        [null, null, null, null],
        [null, null, null, null],
        [null, null, null, null],
      ]),
      'right',
      () => 0,
    );
    expect(valuesFromBoard(rightResult.game.board)[0]?.[3]).toBe(4);
    expect(rightResult.gainedScore).toBe(4);

    const downResult = applyVillageMergeMove(
      makeGame([
        [8, null, null, null],
        [null, null, null, null],
        [8, null, null, null],
        [null, null, null, null],
      ]),
      'down',
      () => 0,
    );
    expect(valuesFromBoard(downResult.game.board)[3]?.[0]).toBe(16);
    expect(downResult.gainedScore).toBe(16);

    const upResult = applyVillageMergeMove(
      makeGame([
        [null, null, null, null],
        [16, null, null, null],
        [null, null, null, null],
        [16, null, null, null],
      ]),
      'up',
      () => 0,
    );
    expect(valuesFromBoard(upResult.game.board)[0]?.[0]).toBe(32);
    expect(upResult.gainedScore).toBe(32);
  });

  test('does not spawn a tile or increment moveCount on a no-op move', () => {
    const game = makeGame([
      [2, 4, null, null],
      [null, null, null, null],
      [null, null, null, null],
      [null, null, null, null],
    ]);

    const result = applyVillageMergeMove(game, 'left', () => 0);

    expect(result.moved).toBe(false);
    expect(result.game).toBe(game);
  });

  test('triggers victory on reaching 2048 and supports endless mode after keepPlaying', () => {
    const game = makeGame([
      [1024, 1024, null, null],
      [null, null, null, null],
      [null, null, null, null],
      [null, null, null, null],
    ]);

    const winResult = applyVillageMergeMove(game, 'left', () => 0);
    expect(winResult.justWon).toBe(true);
    expect(winResult.game.hasWon).toBe(true);
    expect(winResult.game.score).toBe(2048);

    // Moves are paused while victory overlay is shown (keepPlaying = false)
    const blocked = applyVillageMergeMove(winResult.game, 'right', () => 0);
    expect(blocked.moved).toBe(false);

    // After keepPlaying = true, player can continue toward 4096
    const endless = applyVillageMergeMove(
      { ...winResult.game, keepPlaying: true },
      'right',
      () => 0,
    );
    expect(endless.moved).toBe(true);
  });

  test('detects game over only when no empty cells and no adjacent matches remain', () => {
    const lockedBoard = boardFromValues([
      [2, 4, 8, 16],
      [32, 64, 128, 256],
      [2, 4, 8, 16],
      [32, 64, 128, 256],
    ]);
    expect(canMakeAnyMove(lockedBoard)).toBe(false);

    const mergeableFullBoard = boardFromValues([
      [2, 4, 8, 16],
      [32, 64, 128, 256],
      [2, 4, 8, 16],
      [32, 64, 256, 256],
    ]);
    expect(canMakeAnyMove(mergeableFullBoard)).toBe(true);
  });

  test('maps classic 2-2048 progression and endless tiles to village illustrations', () => {
    expect(getVillageMergeTileMetadata(2).buildingId).toBe('WHEAT_FIELD');
    expect(getVillageMergeTileMetadata(16).buildingId).toBe('IRON_MINE');
    expect(getVillageMergeTileMetadata(256).buildingId).toBe('BARRACKS');
    expect(getVillageMergeTileMetadata(2048).buildingId).toBe('MAIN_BUILDING');
    expect(getVillageMergeTileMetadata(4096).buildingId).toBe('HEROS_MANSION');
    expect(getVillageMergeTileMetadata(8192).buildingId).toBe('TREASURY');
  });
});

describe('tavern-achievements and storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetTavernStoreCacheForTests();
  });

  test('unlocks Village Merge early via Main Building Lv. 3 or 25 population', () => {
    const firstFoundations = TAVERN_ACHIEVEMENT_BY_ID.get('first-foundations')!;

    expect(
      firstFoundations.evaluate(
        baseSnapshot({ maxMainBuildingLevel: 2, highestVillagePopulation: 15 }),
      ).met,
    ).toBe(false);

    expect(
      firstFoundations.evaluate(
        baseSnapshot({ maxMainBuildingLevel: 3, highestVillagePopulation: 10 }),
      ).met,
    ).toBe(true);

    expect(
      firstFoundations.evaluate(
        baseSnapshot({ maxMainBuildingLevel: 1, highestVillagePopulation: 25 }),
      ).met,
    ).toBe(true);
  });

  test('evaluates newly met achievements and unlocks Village Merge across browser storage', () => {
    const initial = getTavernState();
    expect(isTavernGameUnlocked(initial, 'village-merge')).toBe(false);

    const newlyMet = getNewlyMetAchievementIds(
      initial,
      baseSnapshot({
        maxMainBuildingLevel: 3,
        highestVillagePopulation: 20,
        totalPopulation: 20,
        builtBuildingIds: new Set(['MAIN_BUILDING', 'MARKETPLACE']),
      }),
    );

    expect(newlyMet).toContain('first-foundations');
    expect(newlyMet).toContain('merchant-guild');

    const unlocked = unlockTavernAchievements(newlyMet);
    expect(unlocked).toEqual(newlyMet);

    const updated = getTavernState();
    expect(isTavernGameUnlocked(updated, 'village-merge')).toBe(true);
    expect(getUnseenUnlockedAchievements(updated)).toEqual(newlyMet);

    markAllTavernAchievementsSeen();
    expect(getUnseenUnlockedAchievements(getTavernState())).toEqual([]);
  });

  test('persists Village Merge progress, discovered tiles, and number toggle safely', () => {
    const saved = makeGame(
      [
        [2, 64, null, null],
        [null, 256, null, null],
        [null, null, null, null],
        [null, null, null, null],
      ],
      { score: 1420, moveCount: 35 },
    );

    saveVillageMergeProgress(saved, { incrementGamesPlayed: true });
    setVillageMergeShowNumbers(false);

    const raw = window.localStorage.getItem(TAVERN_STORAGE_KEY);
    expect(raw).not.toBeNull();

    const reparsed = parseTavernState(raw);
    expect(reparsed.villageMerge.bestScore).toBe(1420);
    expect(reparsed.villageMerge.highestTile).toBe(256);
    expect(reparsed.villageMerge.gamesPlayed).toBe(1);
    expect(reparsed.villageMerge.showNumbers).toBe(false);
    expect(reparsed.villageMerge.discoveredTiles).toEqual([2, 64, 256]);
    expect(reparsed.villageMerge.savedGame?.moveCount).toBe(35);
  });

  test('initializes a starter board once via ensureInitialVillageMergeGame', () => {
    ensureInitialVillageMergeGame();
    const first = getTavernState().villageMerge;
    expect(first.savedGame).not.toBeNull();
    expect(first.gamesPlayed).toBe(1);
    expect(first.discoveredTiles.length).toBeGreaterThanOrEqual(1);

    // Calling again is a no-op once a saved board exists
    ensureInitialVillageMergeGame();
    expect(getTavernState().villageMerge.gamesPlayed).toBe(1);
  });

  test('falls back cleanly when localStorage contains malformed JSON', () => {
    expect(parseTavernState('{not valid json')).toEqual(
      createDefaultTavernState(),
    );
    expect(
      parseTavernState(
        JSON.stringify({ villageMerge: { savedGame: { board: [] } } }),
      ).villageMerge.savedGame,
    ).toBeNull();
  });

  test('merges multi-device tavern states without losing achievements, best scores, or newer boards', () => {
    const olderBoard = makeGame(
      [
        [2, 4, null, null],
        [null, null, null, null],
        [null, null, null, null],
        [null, null, null, null],
      ],
      { score: 120, moveCount: 8 },
    );
    const newerBoard = makeGame(
      [
        [2, 512, null, null],
        [null, 128, null, null],
        [null, null, null, null],
        [null, null, null, null],
      ],
      { score: 3400, moveCount: 92 },
    );

    const macbook = {
      ...createDefaultTavernState(),
      updatedAt: 3_000,
      unlockedAchievements: {
        'first-foundations': '2026-12-10T10:00:00.000Z',
        'merchant-guild': '2026-12-13T09:00:00.000Z',
      },
      seenAchievements: ['first-foundations' as const],
      villageMerge: {
        bestScore: 1800,
        highestTile: 256,
        gamesPlayed: 4,
        gamesWon: 1,
        discoveredTiles: [2, 4, 256],
        showNumbers: false,
        savedGame: olderBoard,
        boardUpdatedAt: 1_000,
      },
    };

    const phone = {
      ...createDefaultTavernState(),
      updatedAt: 2_000,
      unlockedAchievements: {
        'first-foundations': '2026-12-11T10:00:00.000Z',
        'merge-warehouse': '2026-12-12T10:00:00.000Z',
      },
      seenAchievements: ['merge-warehouse' as const],
      villageMerge: {
        bestScore: 3400,
        highestTile: 512,
        gamesPlayed: 2,
        gamesWon: 0,
        discoveredTiles: [2, 128, 512],
        showNumbers: true,
        savedGame: newerBoard,
        boardUpdatedAt: 2_000,
      },
    };

    const merged = mergeTavernStates(macbook, phone);
    expect(merged.unlockedAchievements).toEqual({
      'first-foundations': '2026-12-10T10:00:00.000Z',
      'merchant-guild': '2026-12-13T09:00:00.000Z',
      'merge-warehouse': '2026-12-12T10:00:00.000Z',
    });
    expect(merged.seenAchievements).toEqual([
      'first-foundations',
      'merge-warehouse',
    ]);
    expect(merged.villageMerge.bestScore).toBe(3400);
    expect(merged.villageMerge.highestTile).toBe(512);
    expect(merged.villageMerge.gamesPlayed).toBe(4);
    expect(merged.villageMerge.gamesWon).toBe(1);
    expect(merged.villageMerge.discoveredTiles).toEqual([2, 4, 128, 256, 512]);
    // Keeps phone's newer board even though macbook had a newer top-level updatedAt (from unlocking a village achievement).
    expect(merged.villageMerge.savedGame?.moveCount).toBe(92);
    expect(merged.villageMerge.boardUpdatedAt).toBe(2_000);
    expect(merged.villageMerge.showNumbers).toBe(false);
  });

  test('unlocks Tavern Dice via Open for Business (Marketplace) and persists match progress', () => {
    const initial = getTavernState();
    expect(isTavernGameUnlocked(initial, 'tavern-dice')).toBe(false);

    unlockTavernAchievements(['merchant-guild']);
    expect(isTavernGameUnlocked(getTavernState(), 'tavern-dice')).toBe(true);

    ensureInitialTavernDiceGame();
    const afterInit = getTavernState().tavernDice;
    expect(afterInit.savedGame).not.toBeNull();
    expect(afterInit.gamesPlayed).toBe(1);

    const progressed: TavernDiceSavedGame = {
      ...createInitialTavernDiceGame(),
      playerScore: TAVERN_DICE_TARGET_SCORE,
      turnCount: 6,
      rollNumber: 14,
      phase: 'finished',
      winner: 'player',
    };
    saveTavernDiceProgress(progressed, {
      bankedAmount: 1200,
      triggeredHotDice: true,
      playerJustWon: true,
    });

    const reparsed = parseTavernState(
      window.localStorage.getItem(TAVERN_STORAGE_KEY),
    );
    expect(reparsed.tavernDice.bestTurn).toBe(1200);
    expect(reparsed.tavernDice.gamesWon).toBe(1);
    expect(reparsed.tavernDice.hotDiceTriggered).toBe(1);
    expect(reparsed.tavernDice.fewestTurnsWin).toBe(6);
    expect(reparsed.tavernDice.savedGame?.winner).toBe('player');
  });
});

describe('tavern-dice-engine', () => {
  test('scores classic Farkle combinations and rejects selections with dead dice', () => {
    expect(evaluateDiceSelection([1])).toMatchObject({
      score: 100,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([5, 5])).toMatchObject({
      score: 100,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([1, 1, 1])).toMatchObject({
      score: 1000,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([4, 4, 4, 4])).toMatchObject({
      score: 800,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([1, 2, 3, 4, 5, 6])).toMatchObject({
      score: 1500,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([2, 3, 4, 5, 6])).toMatchObject({
      score: 750,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([1, 2, 3, 4, 5])).toMatchObject({
      score: 500,
      isValidSelection: true,
    });
    expect(evaluateDiceSelection([2, 2, 3, 3, 6, 6])).toMatchObject({
      score: 750,
      isValidSelection: true,
    });
    // Contains a non-scoring 2 alongside a 1 -> invalid selection
    expect(evaluateDiceSelection([1, 2]).isValidSelection).toBe(false);
  });

  test('detects busts, scorable dice, and optimal subset scoring', () => {
    expect(hasAnyScoringCombination([2, 3, 4, 6, 2, 3])).toBe(false);
    expect(hasAnyScoringCombination([2, 2, 3, 3, 4, 4])).toBe(true);
    expect(Array.from(getScorableDieIndices([2, 1, 4, 6, 3, 2]))).toEqual([1]);

    const best = findBestScoringSubset([1, 1, 1, 5, 2, 3]);
    expect(best.score).toBe(1050);
    expect(best.indices).toHaveLength(4);
  });

  test('supports Hot Dice re-roll, banking to win, and bust turn handoff', () => {
    // Sequence producing [1, 2, 3, 4, 5, 6] (full straight -> Hot Dice on select all)
    const straightRolls = [0, 0.2, 0.4, 0.6, 0.8, 0.99];
    let idx = 0;
    const seqRandom = () => straightRolls[idx++ % straightRolls.length]!;

    let game = createInitialTavernDiceGame();
    game = rollTavernDice(game, seqRandom).game;
    expect(game.phase).toBe('rolling');

    for (let dieId = 0; dieId < 6; dieId++) {
      game = toggleTavernDieSelection(game, dieId);
    }

    // Rolling with all 6 dice selected triggers Hot Dice and rolls 6 fresh dice
    const hotRoll = rollTavernDice(game, () => 0); // all 1s!
    expect(hotRoll.triggeredHotDice).toBe(true);
    expect(hotRoll.game.turnScore).toBe(1500);
    expect(hotRoll.game.hotDiceCount).toBe(1);

    // Select all six 1s (8,000 pts) and bank to win immediately
    let winCandidate = hotRoll.game;
    for (let dieId = 0; dieId < 6; dieId++) {
      winCandidate = toggleTavernDieSelection(winCandidate, dieId);
    }
    const banked = bankTavernDiceTurn(winCandidate, () => 0.5);
    expect(banked.playerJustWon).toBe(true);
    expect(banked.game.winner).toBe('player');
    expect(banked.game.phase).toBe('finished');

    // Bust flow hands off cleanly to Innkeeper and advances turn
    const bustGame: TavernDiceSavedGame = {
      ...createInitialTavernDiceGame(),
      phase: 'busted',
      turnCount: 2,
    };
    const afterBust = acknowledgeTavernDiceBust(bustGame, () => 0.5);
    expect(afterBust.game.turnCount).toBe(3);
    expect(afterBust.game.lastInnkeeperNote).not.toBeNull();
  });
});

describe('crack-vault-engine and unlocks', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetTavernStoreCacheForTests();
  });

  test('computes exact and misplaced Mastermind pegs accurately with duplicates', () => {
    expect(evaluateCrackVaultGuess([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({
      exact: 4,
      misplaced: 0,
    });
    expect(evaluateCrackVaultGuess([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({
      exact: 0,
      misplaced: 4,
    });
    // Secret has one 0; guessing three 0s yields 1 exact and 0 misplaced
    expect(evaluateCrackVaultGuess([0, 1, 2, 3], [0, 0, 0, 5])).toEqual({
      exact: 1,
      misplaced: 0,
    });
    // Secret has two 2s; guessing one exact and one misplaced
    expect(evaluateCrackVaultGuess([2, 2, 4, 5], [2, 3, 2, 0])).toEqual({
      exact: 1,
      misplaced: 1,
    });
  });

  test('handles draft editing, winning, and losing after 8 guesses', () => {
    let game: CrackVaultSavedGame = {
      ...createInitialCrackVaultGame(() => 0),
      secret: [0, 1, 2, 3],
    };

    game = appendCrackVaultDraftSymbol(game, 0);
    game = appendCrackVaultDraftSymbol(game, 5);
    game = popCrackVaultDraftSymbol(game);
    game = appendCrackVaultDraftSymbol(game, 1);
    game = appendCrackVaultDraftSymbol(game, 2);
    game = appendCrackVaultDraftSymbol(game, 4);
    game = removeCrackVaultDraftSymbolAt(game, 3);
    game = appendCrackVaultDraftSymbol(game, 3);
    expect(game.draft).toEqual([0, 1, 2, 3]);

    const winRes = submitCrackVaultGuess(game);
    expect(winRes.submitted).toBe(true);
    expect(winRes.justWon).toBe(true);
    expect(winRes.game.status).toBe('won');

    // Clear draft helper
    const draftGame = appendCrackVaultDraftSymbol(
      createInitialCrackVaultGame(),
      2,
    );
    expect(clearCrackVaultDraft(draftGame).draft).toEqual([]);

    // Losing on 8th wrong guess
    let loseGame: CrackVaultSavedGame = {
      secret: [0, 0, 0, 0],
      guesses: [],
      draft: [],
      status: 'playing',
    };
    for (let i = 0; i < 8; i++) {
      loseGame = { ...loseGame, draft: [1, 1, 1, 1] };
      const res = submitCrackVaultGuess(loseGame);
      loseGame = res.game;
      if (i === 7) {
        expect(res.justLost).toBe(true);
        expect(loseGame.status).toBe('lost');
      }
    }
  });

  test('unlocks Crack the Vault via Bustling Hamlet and persists streaks/best tries', () => {
    expect(isTavernGameUnlocked(getTavernState(), 'crack-vault')).toBe(false);
    unlockTavernAchievements(['bustling-hamlet']);
    expect(isTavernGameUnlocked(getTavernState(), 'crack-vault')).toBe(true);

    ensureInitialCrackVaultGame();
    expect(getTavernState().crackVault.savedGame).not.toBeNull();
    expect(getTavernState().crackVault.gamesPlayed).toBe(1);

    const wonGame: CrackVaultSavedGame = {
      secret: [0, 1, 2, 3],
      guesses: [
        { code: [0, 1, 2, 4], exact: 3, misplaced: 0 },
        { code: [0, 1, 2, 3], exact: 4, misplaced: 0 },
      ],
      draft: [],
      status: 'won',
    };
    saveCrackVaultProgress(wonGame, { justWon: true });

    const reparsed = parseTavernState(
      window.localStorage.getItem(TAVERN_STORAGE_KEY),
    );
    expect(reparsed.crackVault.gamesWon).toBe(1);
    expect(reparsed.crackVault.currentStreak).toBe(1);
    expect(reparsed.crackVault.bestStreak).toBe(1);
    expect(reparsed.crackVault.fewestGuessesWin).toBe(2);
  });

  test('resets finished Tavern games on navigate-away while preserving in-progress games', () => {
    // 1. Pillage 2048: active game is kept, game-over board resets
    saveVillageMergeProgress(
      makeGame(
        [
          [2, 4, null, null],
          [null, null, null, null],
          [null, null, null, null],
          [null, null, null, null],
        ],
        { score: 500, isGameOver: false },
      ),
    );
    resetFinishedVillageMergeGame();
    expect(getTavernState().villageMerge.savedGame?.score).toBe(500);

    saveVillageMergeProgress(
      makeGame(
        [
          [2, 4, 8, 16],
          [32, 64, 128, 256],
          [2, 4, 8, 16],
          [32, 64, 128, 256],
        ],
        { score: 2568, isGameOver: true },
      ),
    );
    resetFinishedVillageMergeGame();
    expect(getTavernState().villageMerge.savedGame?.isGameOver).toBe(false);
    expect(getTavernState().villageMerge.savedGame?.score).toBe(0);

    // 2. Tavern Dice: mid-match kept, finished match resets
    saveTavernDiceProgress({
      ...createInitialTavernDiceGame(),
      playerScore: 1450,
      phase: 'rolling',
    });
    resetFinishedTavernDiceGame();
    expect(getTavernState().tavernDice.savedGame?.playerScore).toBe(1450);

    saveTavernDiceProgress({
      ...createInitialTavernDiceGame(),
      playerScore: 4100,
      phase: 'finished',
      winner: 'player',
    });
    resetFinishedTavernDiceGame();
    expect(getTavernState().tavernDice.savedGame?.phase).toBe('ready');
    expect(getTavernState().tavernDice.savedGame?.winner).toBeNull();

    // 3. Crack the Vault: playing vault kept, won/lost vault resets
    saveCrackVaultProgress({
      secret: [0, 1, 2, 3],
      guesses: [{ code: [0, 0, 0, 0], exact: 1, misplaced: 0 }],
      draft: [2],
      status: 'playing',
    });
    resetFinishedCrackVaultGame();
    expect(getTavernState().crackVault.savedGame?.guesses).toHaveLength(1);

    saveCrackVaultProgress({
      secret: [0, 1, 2, 3],
      guesses: [{ code: [0, 1, 2, 3], exact: 4, misplaced: 0 }],
      draft: [],
      status: 'won',
    });
    resetFinishedCrackVaultGame();
    expect(getTavernState().crackVault.savedGame?.status).toBe('playing');
    expect(getTavernState().crackVault.savedGame?.guesses).toHaveLength(0);
  });
});
