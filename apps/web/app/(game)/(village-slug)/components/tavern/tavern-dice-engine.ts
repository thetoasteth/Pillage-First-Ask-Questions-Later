import type {
  TavernDiceDie,
  TavernDiceSavedGame,
  TavernDiceValue,
} from './tavern-types';

export const TAVERN_DICE_COUNT = 6;
export const TAVERN_DICE_TARGET_SCORE = 4000;

export type DiceScoreEvaluation = {
  score: number;
  isValidSelection: boolean;
  labels: string[];
};

const countValues = (values: readonly TavernDiceValue[]): number[] => {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const value of values) {
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
};

const scoreOfAKind = (face: number, count: number): number => {
  if (count < 3) {
    return 0;
  }
  const base = face === 1 ? 1000 : face * 100;
  return base * 2 ** (count - 3);
};

/**
 * Evaluates a set of dice values using classic medieval Farkle scoring:
 * - Single 1 = 100, Single 5 = 50
 * - 3 of a kind: 1s = 1000, others = face * 100; each additional die doubles it
 * - Full straight (1-2-3-4-5-6) = 1500
 * - High straight (2-3-4-5-6) = 750, Low straight (1-2-3-4-5) = 500
 * - Three pairs = 750
 *
 * `isValidSelection` is true iff the selection scores > 0 AND every single die
 * in `values` contributes to the score (no wasted non-scoring dice).
 */
export const evaluateDiceSelection = (
  values: readonly TavernDiceValue[],
): DiceScoreEvaluation => {
  const n = values.length;
  if (n === 0) {
    return { score: 0, isValidSelection: false, labels: [] };
  }

  const counts = countValues(values);

  // Full 6-die straight (1-6)
  if (
    n === 6 &&
    counts[1] === 1 &&
    counts[2] === 1 &&
    counts[3] === 1 &&
    counts[4] === 1 &&
    counts[5] === 1 &&
    counts[6] === 1
  ) {
    return {
      score: 1500,
      isValidSelection: true,
      labels: ['Full straight (1–6)'],
    };
  }

  // Track best valid evaluation where ALL dice in `values` are used.
  let bestScore = 0;
  let bestLabels: string[] = [];

  const consider = (score: number, labels: string[]) => {
    if (score > bestScore) {
      bestScore = score;
      bestLabels = labels;
    }
  };

  // Three pairs (including 4-of-a-kind + pair, handled against standard scoring below)
  if (n === 6) {
    let pairCount = 0;
    for (let face = 1; face <= 6; face++) {
      const c = counts[face] ?? 0;
      if (c === 2) {
        pairCount += 1;
      } else if (c === 4) {
        pairCount += 2;
      } else if (c === 6) {
        pairCount += 3;
      }
    }
    if (pairCount === 3) {
      consider(750, ['Three pairs']);
    }
  }

  // Partial straights (5 dice, or 6 dice where the 6th die is a scoring 1 or 5)
  const checkPartialStraight = (
    faces: readonly number[],
    baseScore: number,
    name: string,
  ) => {
    if (n !== 5 && n !== 6) {
      return;
    }
    const remaining = [...counts];
    for (const face of faces) {
      if ((remaining[face] ?? 0) < 1) {
        return;
      }
      remaining[face] = (remaining[face] ?? 0) - 1;
    }

    if (n === 5) {
      consider(baseScore, [name]);
      return;
    }

    // 1 extra die left: must be a 1 (100) or 5 (50) to be a valid full-selection score
    if (remaining[1] === 1) {
      consider(baseScore + 100, [name, 'Single 1']);
    } else if (remaining[5] === 1) {
      consider(baseScore + 50, [name, 'Single 5']);
    }
  };

  checkPartialStraight([2, 3, 4, 5, 6], 750, 'High straight (2–6)');
  checkPartialStraight([1, 2, 3, 4, 5], 500, 'Low straight (1–5)');

  // Standard multiples + single 1s / 5s
  let standardScore = 0;
  const standardLabels: string[] = [];
  let hasUnusedDie = false;

  for (let face = 1; face <= 6; face++) {
    const c = counts[face] ?? 0;
    if (c === 0) {
      continue;
    }
    if (c >= 3) {
      standardScore += scoreOfAKind(face, c);
      standardLabels.push(`${c}× ${face}s`);
    } else if (face === 1) {
      standardScore += c * 100;
      standardLabels.push(c === 1 ? 'Single 1' : 'Two 1s');
    } else if (face === 5) {
      standardScore += c * 50;
      standardLabels.push(c === 1 ? 'Single 5' : 'Two 5s');
    } else {
      hasUnusedDie = true;
    }
  }

  if (!hasUnusedDie && standardScore > 0) {
    consider(standardScore, standardLabels);
  }

  return {
    score: bestScore,
    isValidSelection: bestScore > 0,
    labels: bestLabels,
  };
};

/**
 * Checks whether a set of rolled dice contains at least one valid scoring combo.
 */
export const hasAnyScoringCombination = (
  values: readonly TavernDiceValue[],
): boolean => {
  if (values.length === 0) {
    return false;
  }
  const counts = countValues(values);
  if ((counts[1] ?? 0) > 0 || (counts[5] ?? 0) > 0) {
    return true;
  }
  for (let face = 1; face <= 6; face++) {
    if ((counts[face] ?? 0) >= 3) {
      return true;
    }
  }
  // High straight (2-3-4-5-6) contains a 5 (already handled above),
  // Full straight contains 1 & 5 (already handled above),
  // Three pairs without 1s or 5s (e.g. 2-2, 3-3, 4-4) IS possible!
  if (values.length === 6) {
    let pairCount = 0;
    for (let face = 1; face <= 6; face++) {
      const c = counts[face] ?? 0;
      if (c === 2) {
        pairCount += 1;
      } else if (c === 4) {
        pairCount += 2;
      } else if (c === 6) {
        pairCount += 3;
      }
    }
    if (pairCount === 3) {
      return true;
    }
  }
  return false;
};

/**
 * Returns the indices (within `values`) that participate in at least one valid
 * scoring subset — used to highlight scorable dice on the tabletop.
 */
export const getScorableDieIndices = (
  values: readonly TavernDiceValue[],
): Set<number> => {
  const scorable = new Set<number>();
  const n = values.length;
  if (n === 0) {
    return scorable;
  }

  // Quick check: if whole set is a special 5- or 6-die combo, mark participating dice
  if (evaluateDiceSelection(values).isValidSelection) {
    for (let i = 0; i < n; i++) {
      scorable.add(i);
    }
    return scorable;
  }

  const counts = countValues(values);

  // Check if a 5-die partial straight exists inside 6 rolled dice
  const markStraightFaces = (faces: readonly number[]) => {
    const hasAll = faces.every((face) => (counts[face] ?? 0) >= 1);
    if (!hasAll) {
      return;
    }
    for (let i = 0; i < n; i++) {
      if (faces.includes(values[i]!)) {
        scorable.add(i);
      }
    }
  };
  markStraightFaces([1, 2, 3, 4, 5]);
  markStraightFaces([2, 3, 4, 5, 6]);

  for (let i = 0; i < n; i++) {
    const face = values[i]!;
    if (face === 1 || face === 5 || (counts[face] ?? 0) >= 3) {
      scorable.add(i);
    }
  }

  return scorable;
};

/**
 * Finds the highest-scoring valid subset of `values` (used by the Innkeeper AI
 * and for quick scoring checks). With at most 6 dice (63 non-empty subsets),
 * exhaustive subset search is instantaneous and guaranteed optimal.
 */
export const findBestScoringSubset = (
  values: readonly TavernDiceValue[],
): { indices: number[]; score: number; labels: string[] } => {
  const n = values.length;
  let bestIndices: number[] = [];
  let bestScore = 0;
  let bestLabels: string[] = [];

  const totalMasks = 1 << n;
  for (let mask = 1; mask < totalMasks; mask++) {
    const subsetValues: TavernDiceValue[] = [];
    const subsetIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) !== 0) {
        subsetValues.push(values[i]!);
        subsetIndices.push(i);
      }
    }
    const evaluation = evaluateDiceSelection(subsetValues);
    if (
      evaluation.isValidSelection &&
      (evaluation.score > bestScore ||
        (evaluation.score === bestScore &&
          subsetIndices.length > bestIndices.length))
    ) {
      bestScore = evaluation.score;
      bestIndices = subsetIndices;
      bestLabels = evaluation.labels;
    }
  }

  return { indices: bestIndices, score: bestScore, labels: bestLabels };
};

const rollSingleDie = (random: () => number): TavernDiceValue => {
  const value = Math.floor(random() * 6) + 1;
  if (value <= 1) {
    return 1;
  }
  if (value === 2) {
    return 2;
  }
  if (value === 3) {
    return 3;
  }
  if (value === 4) {
    return 4;
  }
  if (value === 5) {
    return 5;
  }
  return 6;
};

const createInitialDice = (): TavernDiceDie[] =>
  Array.from({ length: TAVERN_DICE_COUNT }, (_, index) => ({
    id: index,
    value: ((index % 6) + 1) as TavernDiceValue,
    status: 'rolled',
  }));

export const createInitialTavernDiceGame = (): TavernDiceSavedGame => ({
  dice: createInitialDice(),
  phase: 'ready',
  playerScore: 0,
  innkeeperScore: 0,
  turnScore: 0,
  turnCount: 1,
  rollNumber: 0,
  hotDiceCount: 0,
  lastInnkeeperNote: null,
  winner: null,
});

export type InnkeeperTurnResult = {
  banked: number;
  busted: boolean;
  rolls: number;
  note: string;
};

/**
 * Simulates a snappy, fair Innkeeper turn with classic push-your-luck risk:
 * - Always banks if reaching the target score.
 * - Banks once turn haul >= 400 with <= 2 dice left, or >= 550 with 3 dice left,
 *   or >= 800 with 4+ dice left (always re-rolls on Hot Dice!).
 */
export const simulateInnkeeperTurn = (
  innkeeperCurrentScore: number,
  random: () => number = Math.random,
): InnkeeperTurnResult => {
  let remainingDice = TAVERN_DICE_COUNT;
  let turnHaul = 0;
  let rolls = 0;

  while (rolls < 12) {
    rolls += 1;
    const rolled: TavernDiceValue[] = Array.from(
      { length: remainingDice },
      () => rollSingleDie(random),
    );
    const best = findBestScoringSubset(rolled);
    if (best.score === 0) {
      return {
        banked: 0,
        busted: true,
        rolls,
        note: 'Innkeeper got greedy and busted!',
      };
    }

    turnHaul += best.score;
    remainingDice -= best.indices.length;

    if (innkeeperCurrentScore + turnHaul >= TAVERN_DICE_TARGET_SCORE) {
      return {
        banked: turnHaul,
        busted: false,
        rolls,
        note: `Innkeeper banked +${turnHaul.toLocaleString()} and hit ${TAVERN_DICE_TARGET_SCORE.toLocaleString()}!`,
      };
    }

    // Hot Dice! All dice scored -> roll all 6 again unless haul is already huge
    if (remainingDice === 0) {
      if (turnHaul >= 1200) {
        return {
          banked: turnHaul,
          busted: false,
          rolls,
          note: `Innkeeper banked +${turnHaul.toLocaleString()} after Hot Dice.`,
        };
      }
      remainingDice = TAVERN_DICE_COUNT;
      continue;
    }

    const shouldBank =
      (remainingDice <= 2 && turnHaul >= 350) ||
      (remainingDice === 3 && turnHaul >= 550) ||
      (remainingDice >= 4 && turnHaul >= 850);

    if (shouldBank) {
      return {
        banked: turnHaul,
        busted: false,
        rolls,
        note: `Innkeeper banked +${turnHaul.toLocaleString()}.`,
      };
    }
  }

  return {
    banked: turnHaul,
    busted: false,
    rolls,
    note: `Innkeeper banked +${turnHaul.toLocaleString()}.`,
  };
};

export const getSelectedDiceEvaluation = (
  dice: readonly TavernDiceDie[],
): DiceScoreEvaluation => {
  const selectedValues = dice
    .filter((die) => die.status === 'selected')
    .map((die) => die.value);
  return evaluateDiceSelection(selectedValues);
};

export type TavernDiceActionResult = {
  game: TavernDiceSavedGame;
  triggeredHotDice?: boolean;
  bankedAmount?: number;
  playerJustWon?: boolean;
};

/**
 * Starts a fresh roll (from 'ready' or after locking current valid selection).
 */
export const rollTavernDice = (
  game: TavernDiceSavedGame,
  random: () => number = Math.random,
): TavernDiceActionResult => {
  if (game.winner) {
    return { game };
  }

  if (game.phase === 'ready') {
    const nextDice: TavernDiceDie[] = game.dice.map((die) => ({
      ...die,
      value: rollSingleDie(random),
      status: 'rolled',
    }));
    const rolledValues = nextDice.map((die) => die.value);
    const isBust = !hasAnyScoringCombination(rolledValues);

    return {
      game: {
        ...game,
        dice: nextDice,
        phase: isBust ? 'busted' : 'rolling',
        turnScore: 0,
        rollNumber: game.rollNumber + 1,
      },
    };
  }

  if (game.phase === 'rolling') {
    const selectedEval = getSelectedDiceEvaluation(game.dice);
    if (!selectedEval.isValidSelection) {
      return { game };
    }

    const nextTurnScore = game.turnScore + selectedEval.score;
    const lockedAfterCommit = game.dice.map((die) =>
      die.status === 'selected' ? { ...die, status: 'locked' as const } : die,
    );
    const unlockedCount = lockedAfterCommit.filter(
      (die) => die.status !== 'locked',
    ).length;

    const isHotDice = unlockedCount === 0;
    const nextDice: TavernDiceDie[] = lockedAfterCommit.map((die) => {
      if (isHotDice || die.status !== 'locked') {
        return {
          ...die,
          value: rollSingleDie(random),
          status: 'rolled',
        };
      }
      return die;
    });

    const newlyRolledValues = nextDice
      .filter((die) => die.status === 'rolled')
      .map((die) => die.value);
    const isBust = !hasAnyScoringCombination(newlyRolledValues);

    return {
      game: {
        ...game,
        dice: nextDice,
        phase: isBust ? 'busted' : 'rolling',
        turnScore: isBust ? 0 : nextTurnScore,
        rollNumber: game.rollNumber + 1,
        hotDiceCount: game.hotDiceCount + (isHotDice ? 1 : 0),
      },
      triggeredHotDice: isHotDice,
    };
  }

  return { game };
};

export const toggleTavernDieSelection = (
  game: TavernDiceSavedGame,
  dieId: number,
): TavernDiceSavedGame => {
  if (game.phase !== 'rolling' || game.winner) {
    return game;
  }

  const target = game.dice.find((die) => die.id === dieId);
  if (!target || target.status === 'locked') {
    return game;
  }

  const nextDice: TavernDiceDie[] = game.dice.map((die) => {
    if (die.id !== dieId) {
      return die;
    }
    return {
      ...die,
      status: die.status === 'selected' ? 'rolled' : 'selected',
    };
  });

  return {
    ...game,
    dice: nextDice,
  };
};

/**
 * Banks the player's current turn score + valid selection, then resolves the
 * Innkeeper's turn unless the player already reached the target score.
 */
export const bankTavernDiceTurn = (
  game: TavernDiceSavedGame,
  random: () => number = Math.random,
): TavernDiceActionResult => {
  if (game.phase !== 'rolling' || game.winner) {
    return { game };
  }

  const selectedEval = getSelectedDiceEvaluation(game.dice);
  const hasSelectedDice = game.dice.some((die) => die.status === 'selected');
  if (hasSelectedDice && !selectedEval.isValidSelection) {
    return { game };
  }

  const bankedAmount = game.turnScore + selectedEval.score;
  if (bankedAmount <= 0) {
    return { game };
  }

  const nextPlayerScore = game.playerScore + bankedAmount;
  if (nextPlayerScore >= TAVERN_DICE_TARGET_SCORE) {
    return {
      game: {
        ...game,
        playerScore: nextPlayerScore,
        turnScore: 0,
        phase: 'finished',
        winner: 'player',
        lastInnkeeperNote: null,
      },
      bankedAmount,
      playerJustWon: true,
    };
  }

  const innkeeperTurn = simulateInnkeeperTurn(game.innkeeperScore, random);
  const nextInnkeeperScore = game.innkeeperScore + innkeeperTurn.banked;
  const innkeeperWon = nextInnkeeperScore >= TAVERN_DICE_TARGET_SCORE;

  return {
    game: {
      ...game,
      dice: game.dice.map((die) => ({ ...die, status: 'rolled' })),
      playerScore: nextPlayerScore,
      innkeeperScore: nextInnkeeperScore,
      turnScore: 0,
      turnCount: game.turnCount + 1,
      phase: innkeeperWon ? 'finished' : 'ready',
      winner: innkeeperWon ? 'innkeeper' : null,
      lastInnkeeperNote: innkeeperTurn.note,
    },
    bankedAmount,
    playerJustWon: false,
  };
};

/**
 * Advances past a busted roll: resolves the Innkeeper's turn and readies the
 * next player turn.
 */
export const acknowledgeTavernDiceBust = (
  game: TavernDiceSavedGame,
  random: () => number = Math.random,
): TavernDiceActionResult => {
  if (game.phase !== 'busted' || game.winner) {
    return { game };
  }

  const innkeeperTurn = simulateInnkeeperTurn(game.innkeeperScore, random);
  const nextInnkeeperScore = game.innkeeperScore + innkeeperTurn.banked;
  const innkeeperWon = nextInnkeeperScore >= TAVERN_DICE_TARGET_SCORE;

  return {
    game: {
      ...game,
      dice: game.dice.map((die) => ({ ...die, status: 'rolled' })),
      innkeeperScore: nextInnkeeperScore,
      turnScore: 0,
      turnCount: game.turnCount + 1,
      phase: innkeeperWon ? 'finished' : 'ready',
      winner: innkeeperWon ? 'innkeeper' : null,
      lastInnkeeperNote: innkeeperTurn.note,
    },
  };
};
