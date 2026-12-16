import type { CrackVaultSavedGame, CrackVaultSymbol } from './tavern-types';

export const CRACK_VAULT_CODE_LENGTH = 4;
export const CRACK_VAULT_MAX_GUESSES = 8;
export const CRACK_VAULT_SYMBOL_COUNT = 6;

export type CrackVaultSymbolMetadata = {
  symbol: CrackVaultSymbol;
  label: string;
  emblemValue: number;
  tileClassName: string;
};

/**
 * Six high-contrast enamel tokens reusing the crisp ivory medieval emblems
 * so every slot is distinguishable by BOTH color and shape.
 */
export const CRACK_VAULT_SYMBOLS: readonly CrackVaultSymbolMetadata[] = [
  {
    symbol: 0,
    label: 'Wheat',
    emblemValue: 2,
    tileClassName: 'bg-[#D9A73B] border-[#B98924] text-[#5C410A]',
  },
  {
    symbol: 1,
    label: 'Wood',
    emblemValue: 4,
    tileClassName: 'bg-[#568750] border-[#426D3D] text-[#1D3B1A]',
  },
  {
    symbol: 2,
    label: 'Clay',
    emblemValue: 8,
    tileClassName: 'bg-[#C96034] border-[#A74B24] text-[#54210D]',
  },
  {
    symbol: 3,
    label: 'Iron',
    emblemValue: 16,
    tileClassName: 'bg-[#566C84] border-[#42556B] text-[#1E2B3A]',
  },
  {
    symbol: 4,
    label: 'Shield',
    emblemValue: 256,
    tileClassName: 'bg-[#B63A4D] border-[#932A3B] text-[#4C111B]',
  },
  {
    symbol: 5,
    label: 'Crown',
    emblemValue: 8192,
    tileClassName: 'bg-[#6E4BA3] border-[#553684] text-[#2B174A]',
  },
] as const;

export const getCrackVaultSymbolMetadata = (
  symbol: CrackVaultSymbol,
): CrackVaultSymbolMetadata => CRACK_VAULT_SYMBOLS[symbol]!;

const randomSymbol = (random: () => number): CrackVaultSymbol => {
  const index = Math.floor(random() * CRACK_VAULT_SYMBOL_COUNT);
  if (index <= 0) {
    return 0;
  }
  if (index === 1) {
    return 1;
  }
  if (index === 2) {
    return 2;
  }
  if (index === 3) {
    return 3;
  }
  if (index === 4) {
    return 4;
  }
  return 5;
};

export const createInitialCrackVaultGame = (
  random: () => number = Math.random,
): CrackVaultSavedGame => ({
  secret: Array.from({ length: CRACK_VAULT_CODE_LENGTH }, () =>
    randomSymbol(random),
  ),
  guesses: [],
  draft: [],
  status: 'playing',
});

/**
 * Classic Mastermind feedback:
 * - `exact`: symbols matching in both value and position
 * - `misplaced`: symbols present in the secret at a different unmatched position
 */
export const evaluateCrackVaultGuess = (
  secret: readonly CrackVaultSymbol[],
  guess: readonly CrackVaultSymbol[],
): { exact: number; misplaced: number } => {
  let exact = 0;
  const secretRemainder = [0, 0, 0, 0, 0, 0];
  const guessRemainder = [0, 0, 0, 0, 0, 0];

  for (let i = 0; i < CRACK_VAULT_CODE_LENGTH; i++) {
    const s = secret[i]!;
    const g = guess[i]!;
    if (s === g) {
      exact += 1;
    } else {
      secretRemainder[s] = (secretRemainder[s] ?? 0) + 1;
      guessRemainder[g] = (guessRemainder[g] ?? 0) + 1;
    }
  }

  let misplaced = 0;
  for (let sym = 0; sym < CRACK_VAULT_SYMBOL_COUNT; sym++) {
    misplaced += Math.min(secretRemainder[sym] ?? 0, guessRemainder[sym] ?? 0);
  }

  return { exact, misplaced };
};

export const appendCrackVaultDraftSymbol = (
  game: CrackVaultSavedGame,
  symbol: CrackVaultSymbol,
): CrackVaultSavedGame => {
  if (
    game.status !== 'playing' ||
    game.draft.length >= CRACK_VAULT_CODE_LENGTH
  ) {
    return game;
  }

  return {
    ...game,
    draft: [...game.draft, symbol],
  };
};

export const removeCrackVaultDraftSymbolAt = (
  game: CrackVaultSavedGame,
  index: number,
): CrackVaultSavedGame => {
  if (game.status !== 'playing' || index < 0 || index >= game.draft.length) {
    return game;
  }

  return {
    ...game,
    draft: game.draft.filter((_, i) => i !== index),
  };
};

export const popCrackVaultDraftSymbol = (
  game: CrackVaultSavedGame,
): CrackVaultSavedGame => {
  if (game.status !== 'playing' || game.draft.length === 0) {
    return game;
  }

  return {
    ...game,
    draft: game.draft.slice(0, -1),
  };
};

export const clearCrackVaultDraft = (
  game: CrackVaultSavedGame,
): CrackVaultSavedGame => {
  if (game.status !== 'playing' || game.draft.length === 0) {
    return game;
  }

  return {
    ...game,
    draft: [],
  };
};

export type CrackVaultSubmitResult = {
  game: CrackVaultSavedGame;
  submitted: boolean;
  justWon: boolean;
  justLost: boolean;
};

export const submitCrackVaultGuess = (
  game: CrackVaultSavedGame,
): CrackVaultSubmitResult => {
  if (
    game.status !== 'playing' ||
    game.draft.length !== CRACK_VAULT_CODE_LENGTH
  ) {
    return { game, submitted: false, justWon: false, justLost: false };
  }

  const feedback = evaluateCrackVaultGuess(game.secret, game.draft);
  const nextGuesses = [
    ...game.guesses,
    {
      code: [...game.draft],
      exact: feedback.exact,
      misplaced: feedback.misplaced,
    },
  ];

  const justWon = feedback.exact === CRACK_VAULT_CODE_LENGTH;
  const justLost = !justWon && nextGuesses.length >= CRACK_VAULT_MAX_GUESSES;

  return {
    game: {
      ...game,
      guesses: nextGuesses,
      draft: [],
      status: justWon ? 'won' : justLost ? 'lost' : 'playing',
    },
    submitted: true,
    justWon,
    justLost,
  };
};
