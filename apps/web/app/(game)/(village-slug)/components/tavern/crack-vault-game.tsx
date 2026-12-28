import { clsx } from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuCheck,
  LuCircleHelp,
  LuDelete,
  LuLock,
  LuLockOpen,
  LuRotateCcw,
} from 'react-icons/lu';
import { Button } from 'app/components/ui/button';
import { useIntl } from 'app/hooks/use-intl';
import {
  appendCrackVaultDraftSymbol,
  CRACK_VAULT_CODE_LENGTH,
  CRACK_VAULT_MAX_GUESSES,
  CRACK_VAULT_SYMBOLS,
  clearCrackVaultDraft,
  createInitialCrackVaultGame,
  getCrackVaultSymbolMetadata,
  popCrackVaultDraftSymbol,
  removeCrackVaultDraftSymbolAt,
  submitCrackVaultGuess,
} from './crack-vault-engine';
import {
  ensureInitialCrackVaultGame,
  resetFinishedCrackVaultGame,
  saveCrackVaultProgress,
  useTavernState,
} from './tavern-storage';
import type { CrackVaultSavedGame, CrackVaultSymbol } from './tavern-types';
import { VillageMergeEmblem } from './village-merge-icons';

type CrackVaultGameProps = {
  isActive: boolean;
};

const EMPTY_PLACEHOLDER_VAULT: CrackVaultSavedGame = {
  secret: [0, 1, 2, 3],
  guesses: [],
  draft: [],
  status: 'playing',
};

const KEY_TO_SYMBOL: Record<string, CrackVaultSymbol> = {
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  '5': 4,
  '6': 5,
};

const ROW_INDICES = Array.from(
  { length: CRACK_VAULT_MAX_GUESSES },
  (_, index) => index,
);
const SLOT_INDICES = Array.from(
  { length: CRACK_VAULT_CODE_LENGTH },
  (_, index) => index,
);

type FeedbackPegsProps = {
  exact: number;
  misplaced: number;
  hasFeedback: boolean;
};

const FeedbackPegs = ({ exact, misplaced, hasFeedback }: FeedbackPegsProps) => {
  const { t } = useTranslation();
  const pegs: { id: string; kind: 'exact' | 'misplaced' | 'empty' }[] = [];
  for (let i = 0; i < exact; i++) {
    pegs.push({ id: `exact-${i}`, kind: 'exact' });
  }
  for (let i = 0; i < misplaced; i++) {
    pegs.push({ id: `misplaced-${i}`, kind: 'misplaced' });
  }
  while (pegs.length < CRACK_VAULT_CODE_LENGTH) {
    pegs.push({ id: `empty-${pegs.length}`, kind: 'empty' });
  }

  return (
    <div
      title={
        hasFeedback
          ? t('{{exact}} exact · {{misplaced}} wrong spot', {
              exact,
              misplaced,
            })
          : undefined
      }
      className="grid shrink-0 grid-cols-2 gap-1 rounded-md border border-[#CFC5AB]/80 bg-[#DBD3BC]/70 p-[3px] dark:border-[#393937] dark:bg-[#1F1F1E]"
    >
      {pegs.map((peg) => (
        <span
          key={peg.id}
          className={clsx(
            'size-2.5 rounded-full',
            peg.kind === 'exact' &&
              'bg-emerald-500 ring-1 ring-emerald-300/80 shadow-2xs',
            peg.kind === 'misplaced' &&
              'border-2 border-amber-500 bg-amber-100/90 dark:border-amber-400 dark:bg-amber-950/60',
            peg.kind === 'empty' && 'bg-[#C6BBA0]/75 dark:bg-[#3A3A37]',
          )}
        />
      ))}
    </div>
  );
};

export const CrackVaultGame = ({ isActive }: CrackVaultGameProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const { savedGame, gamesWon, currentStreak, fewestGuessesWin } =
    tavernState.crackVault;

  const game = savedGame ?? EMPTY_PLACEHOLDER_VAULT;

  const [showRules, setShowRules] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    ensureInitialCrackVaultGame({ resetIfFinished: true });
    return () => {
      resetFinishedCrackVaultGame();
    };
  }, []);

  useEffect(() => {
    if (!savedGame) {
      ensureInitialCrackVaultGame();
    }
  }, [savedGame]);

  const handlePickSymbol = useCallback(
    (symbol: CrackVaultSymbol) => {
      if (!savedGame) {
        return;
      }
      setConfirmingReset(false);
      const next = appendCrackVaultDraftSymbol(savedGame, symbol);
      if (next !== savedGame) {
        saveCrackVaultProgress(next);
      }
    },
    [savedGame],
  );

  const handleRemoveDraftAt = useCallback(
    (index: number) => {
      if (!savedGame) {
        return;
      }
      setConfirmingReset(false);
      const next = removeCrackVaultDraftSymbolAt(savedGame, index);
      if (next !== savedGame) {
        saveCrackVaultProgress(next);
      }
    },
    [savedGame],
  );

  const handleBackspace = useCallback(() => {
    if (!savedGame) {
      return;
    }
    setConfirmingReset(false);
    const next = popCrackVaultDraftSymbol(savedGame);
    if (next !== savedGame) {
      saveCrackVaultProgress(next);
    }
  }, [savedGame]);

  const handleClearDraft = useCallback(() => {
    if (!savedGame) {
      return;
    }
    setConfirmingReset(false);
    const next = clearCrackVaultDraft(savedGame);
    if (next !== savedGame) {
      saveCrackVaultProgress(next);
    }
  }, [savedGame]);

  const handleSubmit = useCallback(() => {
    if (!savedGame) {
      return;
    }
    setConfirmingReset(false);
    const result = submitCrackVaultGuess(savedGame);
    if (!result.submitted) {
      return;
    }
    saveCrackVaultProgress(result.game, {
      justWon: result.justWon,
      justLost: result.justLost,
    });
  }, [savedGame]);

  const handleStartNewVault = useCallback(() => {
    const fresh = createInitialCrackVaultGame();
    setConfirmingReset(false);
    saveCrackVaultProgress(fresh, { incrementGamesPlayed: true });
  }, []);

  const handleRequestNewVault = useCallback(() => {
    const isMidGame = game.status === 'playing' && game.guesses.length > 0;
    if (isMidGame && !confirmingReset) {
      setConfirmingReset(true);
      return;
    }
    handleStartNewVault();
  }, [confirmingReset, game.guesses.length, game.status, handleStartNewVault]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mappedSymbol = KEY_TO_SYMBOL[event.key];
      if (mappedSymbol !== undefined && game.status === 'playing') {
        event.preventDefault();
        handlePickSymbol(mappedSymbol);
        return;
      }

      if (event.key === 'Backspace' && game.status === 'playing') {
        event.preventDefault();
        handleBackspace();
        return;
      }

      if (
        event.key === 'Enter' &&
        game.status === 'playing' &&
        game.draft.length === CRACK_VAULT_CODE_LENGTH
      ) {
        event.preventDefault();
        handleSubmit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    game.draft.length,
    game.status,
    handleBackspace,
    handlePickSymbol,
    handleSubmit,
    isActive,
  ]);

  const isRevealed = game.status !== 'playing';
  const activeRowIndex = game.guesses.length;
  const canSubmit =
    game.status === 'playing' && game.draft.length === CRACK_VAULT_CODE_LENGTH;

  return (
    <div className="mx-auto flex w-full max-w-[352px] min-w-0 flex-[1_0_auto] flex-col gap-2">
      {/* Top vault secret strip, controls & status banners */}
      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-muted/60 px-2 py-1 dark:border-[#3C3C3A] dark:bg-[#262625]">
            <span
              className={clsx(
                'inline-flex shrink-0 items-center justify-center',
                game.status === 'won'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : game.status === 'lost'
                    ? 'text-destructive'
                    : 'text-amber-600 dark:text-amber-400',
              )}
            >
              {game.status === 'won' ? (
                <LuLockOpen className="size-4" />
              ) : (
                <LuLock className="size-4" />
              )}
            </span>
            <div className="flex items-center gap-1">
              {SLOT_INDICES.map((slotIndex) => {
                const secretSymbol = game.secret[slotIndex]!;
                const meta = getCrackVaultSymbolMetadata(secretSymbol);
                return (
                  <div
                    key={slotIndex}
                    title={isRevealed ? t(meta.label) : t('Hidden emblem')}
                    className={clsx(
                      'flex size-6 items-center justify-center rounded border',
                      isRevealed
                        ? meta.tileClassName
                        : 'border-dashed border-border bg-background/70 text-muted-foreground dark:border-[#444441] dark:bg-[#1F1F1E]',
                    )}
                  >
                    {isRevealed ? (
                      <VillageMergeEmblem
                        value={meta.emblemValue}
                        className="size-4.5"
                      />
                    ) : (
                      <span className="text-[11px] font-bold">?</span>
                    )}
                  </div>
                );
              })}
            </div>
            <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
              {game.guesses.length}/{CRACK_VAULT_MAX_GUESSES}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              aria-expanded={showRules}
              aria-label={t('How to play')}
              title={t('How to play')}
              onClick={() => setShowRules((current) => !current)}
              className="px-2"
            >
              <LuCircleHelp className="size-4" />
            </Button>
            {confirmingReset ? (
              <div className="flex items-center gap-1">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleStartNewVault}
                  className="px-2 text-xs"
                >
                  {t('Reset?')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmingReset(false)}
                  className="px-1.5 text-xs"
                >
                  {t('Cancel')}
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRequestNewVault}
                className="px-2 text-xs"
              >
                <LuRotateCcw className="size-3.5" />
                <span className="hidden sm:inline">{t('New')}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Collapsible rules legend */}
        {showRules && (
          <div className="space-y-1.5 rounded-lg border border-border bg-muted/45 p-2 text-[11px] text-muted-foreground dark:border-[#3C3C3A] dark:bg-[#262625]">
            <p className="text-foreground font-medium">
              {t(
                'Guess the hidden 4-emblem vault code in 8 tries (emblems can repeat).',
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-emerald-500 ring-1 ring-emerald-300/80" />
                <span>{t('Right emblem & spot')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full border-2 border-amber-500 bg-amber-100/90 dark:border-amber-400 dark:bg-amber-950/60" />
                <span>{t('Right emblem, wrong spot')}</span>
              </span>
            </div>
          </div>
        )}

        {/* Win / Loss compact status banner (keeps full deduction board visible!) */}
        {isRevealed && (
          <div
            className={clsx(
              'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs',
              game.status === 'won'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                : 'border-destructive/40 bg-destructive/10 text-destructive',
            )}
          >
            <span className="font-semibold">
              {game.status === 'won'
                ? t('Vault cracked in {{count}} {{unit}}!', {
                    count: game.guesses.length,
                    unit: game.guesses.length === 1 ? t('try') : t('tries'),
                  })
                : t('Vault sealed! Code revealed above.')}
            </span>
            <Button
              variant="confirm"
              size="sm"
              onClick={handleStartNewVault}
              className="h-7 shrink-0 px-2.5 text-xs"
            >
              <LuRotateCcw className="size-3" />
              <span>{t('New vault')}</span>
            </Button>
          </div>
        )}
      </div>

      {/* 8-Row Deduction Board (matches Pillage 2048 graphite/parchment play area) */}
      <div className="my-auto w-full select-none rounded-xl border border-[#CFC5AB] bg-[#E5DEC9] p-2 shadow-inner dark:border-[#3E3E3B] dark:bg-[#262624]">
        <div className="flex flex-col gap-1">
          {ROW_INDICES.map((rowIndex) => {
            const pastGuess = game.guesses[rowIndex];
            const isActiveRow =
              game.status === 'playing' && rowIndex === activeRowIndex;
            const rowSymbols = pastGuess
              ? pastGuess.code
              : isActiveRow
                ? game.draft
                : [];

            return (
              <div
                key={rowIndex}
                className={clsx(
                  'flex items-center justify-between gap-2 rounded-lg border px-2 py-0.5 transition-colors',
                  isActiveRow
                    ? 'border-[#D49412]/80 bg-[#F3EEE0] shadow-2xs dark:border-amber-400/60 dark:bg-[#31312F]'
                    : pastGuess
                      ? 'border-[#D8CEB5]/70 bg-[#EDE6D3]/75 dark:border-[#3E3E3B] dark:bg-[#2B2B29]/90'
                      : 'border-transparent bg-[#ECE5D3]/45 opacity-60 dark:bg-[#222220]/75',
                )}
              >
                <span className="w-4 shrink-0 text-center text-[11px] font-bold text-muted-foreground tabular-nums">
                  {rowIndex + 1}
                </span>

                <div className="flex items-center gap-1.5">
                  {SLOT_INDICES.map((slotIndex) => {
                    const symbol = rowSymbols[slotIndex];
                    const meta =
                      symbol !== undefined
                        ? getCrackVaultSymbolMetadata(symbol)
                        : null;

                    if (isActiveRow && meta) {
                      return (
                        <button
                          key={slotIndex}
                          type="button"
                          title={t('Remove {{label}}', {
                            label: t(meta.label),
                          })}
                          onClick={() => handleRemoveDraftAt(slotIndex)}
                          className={clsx(
                            'flex size-8 items-center justify-center rounded-md border shadow-xs transition-transform active:scale-95 cursor-pointer',
                            meta.tileClassName,
                          )}
                        >
                          <VillageMergeEmblem
                            value={meta.emblemValue}
                            className="size-5.5 drop-shadow-xs"
                          />
                        </button>
                      );
                    }

                    return (
                      <div
                        key={slotIndex}
                        title={meta ? t(meta.label) : undefined}
                        className={clsx(
                          'flex size-8 items-center justify-center rounded-md border',
                          meta
                            ? clsx(meta.tileClassName, 'shadow-2xs')
                            : isActiveRow && slotIndex === game.draft.length
                              ? 'border-dashed border-[#B89B5E] bg-background/70 dark:border-amber-400/50 dark:bg-[#262624]'
                              : 'border-[#D8CEB5]/75 bg-[#F3EEE0]/65 dark:border-[#444441] dark:bg-[#2B2B29]',
                        )}
                      >
                        {meta && (
                          <VillageMergeEmblem
                            value={meta.emblemValue}
                            className="size-5.5 drop-shadow-xs"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <FeedbackPegs
                  exact={pastGuess?.exact ?? 0}
                  misplaced={pastGuess?.misplaced ?? 0}
                  hasFeedback={Boolean(pastGuess)}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 6-Emblem Picker, Action Bar & Personal Stats Footer */}
      <div className="flex shrink-0 flex-col gap-2">
        {game.status === 'playing' && (
          <div className="flex w-full flex-col gap-1.5">
            <div className="grid grid-cols-6 gap-1.5">
              {CRACK_VAULT_SYMBOLS.map((entry, idx) => (
                <button
                  key={entry.symbol}
                  type="button"
                  disabled={game.draft.length >= CRACK_VAULT_CODE_LENGTH}
                  title={`${t(entry.label)} (${idx + 1})`}
                  aria-label={t('Add {{label}}', { label: t(entry.label) })}
                  onClick={() => handlePickSymbol(entry.symbol)}
                  className={clsx(
                    'relative aspect-square w-full flex items-center justify-center rounded-lg border shadow-[inset_0_-2px_0_rgba(0,0,0,0.16),0_1px_2px_rgba(0,0,0,0.12)] transition-[transform,opacity] cursor-pointer hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-55',
                    entry.tileClassName,
                  )}
                >
                  <VillageMergeEmblem
                    value={entry.emblemValue}
                    className="size-[70%] drop-shadow-xs"
                  />
                </button>
              ))}
            </div>

            <div className="grid grid-cols-[auto_1fr] gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={game.draft.length === 0}
                onClick={handleBackspace}
                onDoubleClick={handleClearDraft}
                aria-label={t('Remove last emblem')}
                title={t('Remove last emblem (Backspace)')}
                className="px-2.5"
              >
                <LuDelete className="size-4" />
              </Button>
              <Button
                variant="confirm"
                size="sm"
                disabled={!canSubmit}
                onClick={handleSubmit}
              >
                <LuCheck className="size-4" />
                <span>
                  {canSubmit
                    ? t('Test code')
                    : t('Pick {{remaining}} more', {
                        remaining: CRACK_VAULT_CODE_LENGTH - game.draft.length,
                      })}
                </span>
              </Button>
            </div>
          </div>
        )}

        {/* Compact personal stats footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
          <span>
            {t('Cracked: {{wins}} · Streak: {{streak}}', {
              wins: formatNumber(gamesWon),
              streak: formatNumber(currentStreak),
            })}
          </span>
          {fewestGuessesWin !== null && (
            <span>
              {t('Best: {{tries}} {{unit}}', {
                tries: fewestGuessesWin,
                unit: fewestGuessesWin === 1 ? t('try') : t('tries'),
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
