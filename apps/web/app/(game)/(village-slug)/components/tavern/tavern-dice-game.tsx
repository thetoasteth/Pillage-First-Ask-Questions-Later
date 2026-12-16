import { clsx } from 'clsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuCircleHelp,
  LuDices,
  LuFlame,
  LuLock,
  LuRotateCcw,
  LuSparkles,
  LuTrophy,
} from 'react-icons/lu';
import { formatNumber } from '@pillage-first/utils/format';
import { Button } from 'app/components/ui/button';
import { Progress } from 'app/components/ui/progress';
import {
  acknowledgeTavernDiceBust,
  bankTavernDiceTurn,
  createInitialTavernDiceGame,
  getScorableDieIndices,
  getSelectedDiceEvaluation,
  rollTavernDice,
  TAVERN_DICE_COUNT,
  TAVERN_DICE_TARGET_SCORE,
  toggleTavernDieSelection,
} from './tavern-dice-engine';
import { TavernDiceFace } from './tavern-dice-face';
import {
  ensureInitialTavernDiceGame,
  saveTavernDiceProgress,
  useTavernState,
} from './tavern-storage';
import type { TavernDiceSavedGame } from './tavern-types';

type TavernDiceGameProps = {
  isActive: boolean;
};

const EMPTY_PLACEHOLDER_DICE_GAME: TavernDiceSavedGame =
  createInitialTavernDiceGame();

const SCORING_GUIDE = [
  { combo: 'Single 1', pts: '100' },
  { combo: 'Single 5', pts: '50' },
  { combo: 'Three 1s', pts: '1,000' },
  { combo: 'Three 2s–6s', pts: '200–600' },
  { combo: '4× / 5× / 6× same', pts: '×2 each' },
  { combo: '1–6 Straight', pts: '1,500' },
  { combo: '2–6 / 1–5 Straight', pts: '750 / 500' },
  { combo: 'Three Pairs', pts: '750' },
] as const;

export const TavernDiceGame = ({ isActive }: TavernDiceGameProps) => {
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const { savedGame, gamesWon, bestTurn, fewestTurnsWin } =
    tavernState.tavernDice;

  const game = savedGame ?? EMPTY_PLACEHOLDER_DICE_GAME;

  const [showRules, setShowRules] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!savedGame) {
      ensureInitialTavernDiceGame();
    }
  }, [savedGame]);

  const selectedEvaluation = useMemo(
    () => getSelectedDiceEvaluation(game.dice),
    [game.dice],
  );

  const hasSelectedDice = useMemo(
    () => game.dice.some((die) => die.status === 'selected'),
    [game.dice],
  );

  const scorableDieIds = useMemo(() => {
    if (game.phase !== 'rolling') {
      return new Set<number>();
    }
    const activeDice = game.dice.filter((die) => die.status !== 'locked');
    const scorableIndexes = getScorableDieIndices(
      activeDice.map((die) => die.value),
    );
    const ids = new Set<number>();
    for (const index of scorableIndexes) {
      const die = activeDice[index];
      if (die) {
        ids.add(die.id);
      }
    }
    return ids;
  }, [game.dice, game.phase]);

  const unlockedDiceCount = useMemo(
    () => game.dice.filter((die) => die.status !== 'locked').length,
    [game.dice],
  );

  const selectedCount = useMemo(
    () => game.dice.filter((die) => die.status === 'selected').length,
    [game.dice],
  );

  const remainingAfterSelection = unlockedDiceCount - selectedCount;
  const willTriggerHotDice =
    game.phase === 'rolling' &&
    selectedEvaluation.isValidSelection &&
    remainingAfterSelection === 0;

  const potentialBankAmount =
    game.phase === 'rolling' &&
    (!hasSelectedDice || selectedEvaluation.isValidSelection)
      ? game.turnScore + selectedEvaluation.score
      : 0;

  const canRoll =
    game.phase === 'ready' ||
    (game.phase === 'rolling' && selectedEvaluation.isValidSelection);
  const canBank = game.phase === 'rolling' && potentialBankAmount > 0;

  const handleRoll = useCallback(() => {
    if (!savedGame) {
      return;
    }
    setConfirmingReset(false);
    const result = rollTavernDice(savedGame);
    if (result.game === savedGame) {
      return;
    }
    saveTavernDiceProgress(result.game, {
      triggeredHotDice: result.triggeredHotDice,
    });
  }, [savedGame]);

  const handleToggleDie = useCallback(
    (dieId: number) => {
      if (!savedGame) {
        return;
      }
      setConfirmingReset(false);
      const next = toggleTavernDieSelection(savedGame, dieId);
      if (next !== savedGame) {
        saveTavernDiceProgress(next);
      }
    },
    [savedGame],
  );

  const handleBank = useCallback(() => {
    if (!savedGame) {
      return;
    }
    setConfirmingReset(false);
    const result = bankTavernDiceTurn(savedGame);
    if (result.game === savedGame) {
      return;
    }
    saveTavernDiceProgress(result.game, {
      bankedAmount: result.bankedAmount,
      playerJustWon: result.playerJustWon,
    });
  }, [savedGame]);

  const handleAcknowledgeBust = useCallback(() => {
    if (!savedGame) {
      return;
    }
    setConfirmingReset(false);
    const result = acknowledgeTavernDiceBust(savedGame);
    if (result.game !== savedGame) {
      saveTavernDiceProgress(result.game);
    }
  }, [savedGame]);

  const handleStartNewMatch = useCallback(() => {
    const fresh = createInitialTavernDiceGame();
    setConfirmingReset(false);
    saveTavernDiceProgress(fresh, { incrementGamesPlayed: true });
  }, []);

  const handleRequestNewMatch = useCallback(() => {
    const isMidMatch =
      !game.winner && (game.playerScore > 0 || game.innkeeperScore > 0);
    if (isMidMatch && !confirmingReset) {
      setConfirmingReset(true);
      return;
    }
    handleStartNewMatch();
  }, [
    confirmingReset,
    game.innkeeperScore,
    game.playerScore,
    game.winner,
    handleStartNewMatch,
  ]);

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
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === ' ' || event.key === 'r' || event.key === 'R') {
        if (game.phase === 'busted') {
          event.preventDefault();
          handleAcknowledgeBust();
        } else if (canRoll) {
          event.preventDefault();
          handleRoll();
        }
      } else if ((event.key === 'b' || event.key === 'B') && canBank) {
        event.preventDefault();
        handleBank();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    canBank,
    canRoll,
    game.phase,
    handleAcknowledgeBust,
    handleBank,
    handleRoll,
    isActive,
  ]);

  const playerPercent = Math.min(
    100,
    Math.round((game.playerScore / TAVERN_DICE_TARGET_SCORE) * 100),
  );
  const innkeeperPercent = Math.min(
    100,
    Math.round((game.innkeeperScore / TAVERN_DICE_TARGET_SCORE) * 100),
  );

  const rollButtonLabel =
    game.phase === 'ready'
      ? t('Roll {{count}} dice', { count: TAVERN_DICE_COUNT })
      : willTriggerHotDice
        ? t('Hot Dice! Roll 6')
        : t('Roll {{count}} left', { count: remainingAfterSelection });

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* Match scoreboard & controls */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
          <div className="flex min-w-0 flex-col gap-0.5 rounded-md border border-border bg-muted/60 px-2 py-1 dark:border-[#3C3C3A] dark:bg-[#262625]">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                {t('You')}
              </span>
              <span className="text-xs font-bold text-foreground tabular-nums">
                {formatNumber(game.playerScore)}
                <span className="font-normal text-muted-foreground">
                  /{formatNumber(TAVERN_DICE_TARGET_SCORE)}
                </span>
              </span>
            </div>
            <Progress
              value={playerPercent}
              className="h-1.5"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-0.5 rounded-md border border-border bg-muted/60 px-2 py-1 dark:border-[#3C3C3A] dark:bg-[#262625]">
            <div className="flex items-baseline justify-between gap-1">
              <span className="truncate text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                {t('Innkeeper')}
              </span>
              <span className="text-xs font-bold text-foreground tabular-nums">
                {formatNumber(game.innkeeperScore)}
                <span className="font-normal text-muted-foreground">
                  /{formatNumber(TAVERN_DICE_TARGET_SCORE)}
                </span>
              </span>
            </div>
            <Progress
              value={innkeeperPercent}
              className="h-1.5"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={showRules}
            aria-label={t('Scoring rules')}
            title={t('Scoring rules')}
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
                onClick={handleStartNewMatch}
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
              onClick={handleRequestNewMatch}
              className="px-2 text-xs"
            >
              <LuRotateCcw className="size-3.5" />
              <span className="hidden sm:inline">{t('New')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Collapsible scoring cheat sheet */}
      {showRules && (
        <div className="rounded-lg border border-border bg-muted/45 p-2 text-xs dark:border-[#3C3C3A] dark:bg-[#232322]">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-foreground">
              {t('Scoring combinations (First to {{target}})', {
                target: formatNumber(TAVERN_DICE_TARGET_SCORE),
              })}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            {SCORING_GUIDE.map((entry) => (
              <div
                key={entry.combo}
                className="flex items-center justify-between gap-1"
              >
                <dt className="text-muted-foreground">{t(entry.combo)}</dt>
                <dd className="font-semibold text-foreground tabular-nums">
                  {entry.pts}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Innkeeper last-turn summary */}
      {game.lastInnkeeperNote && !game.winner && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground dark:border-[#3C3C3A] dark:bg-[#222221]">
          <span className="truncate">{game.lastInnkeeperNote}</span>
          <span className="shrink-0 tabular-nums">
            {t('Turn {{turn}}', { turn: game.turnCount })}
          </span>
        </div>
      )}

      {/* 3x2 Dice Tray (Tavern Walnut in dark mode, warm parchment in light mode) */}
      <div className="relative mx-auto w-full max-w-[316px] sm:max-w-[344px] select-none rounded-xl border border-[#CFC5AB] bg-[#E5DEC9] p-2.5 shadow-inner dark:border-[#3E3E3B] dark:bg-[#262624]">
        <div className="grid w-full grid-cols-3 gap-2.5">
          {game.dice.map((die) => {
            const isLocked = die.status === 'locked';
            const isSelected = die.status === 'selected';
            const isReady = game.phase === 'ready';
            const isBusted = game.phase === 'busted';
            const isScorable = scorableDieIds.has(die.id);
            const canClick =
              game.phase === 'rolling' && !isLocked && !game.winner;

            return (
              <button
                key={die.id}
                type="button"
                disabled={!canClick}
                aria-pressed={isSelected}
                aria-label={t('Die {{index}}: {{value}}', {
                  index: die.id + 1,
                  value: die.value,
                })}
                onClick={() => handleToggleDie(die.id)}
                className={clsx(
                  'relative aspect-square w-full min-w-0 min-h-0 flex items-center justify-center rounded-xl border p-1.5 transition-[transform,opacity,border-color,box-shadow] duration-150 motion-reduce:transition-none',
                  isReady &&
                    'border-[#D8CEB5]/80 bg-[#F3EEE0]/85 opacity-55 dark:border-[#444441] dark:bg-[#31312F]',
                  isLocked &&
                    'border-[#C8BEA4] bg-[#DBD3BC]/75 opacity-45 dark:border-[#393937] dark:bg-[#1F1F1E]',
                  isBusted &&
                    !isLocked &&
                    'border-rose-500/60 bg-rose-500/15 opacity-90',
                  !isReady &&
                    !isLocked &&
                    !isBusted &&
                    isSelected &&
                    'border-[#D49412] bg-[#D49412]/25 -translate-y-1 shadow-md ring-2 ring-amber-400/75 dark:bg-amber-500/20',
                  !isReady &&
                    !isLocked &&
                    !isBusted &&
                    !isSelected &&
                    isScorable &&
                    'cursor-pointer border-[#C9B996] bg-[#F3EEE0] hover:-translate-y-0.5 hover:border-amber-500/80 dark:border-[#52524E] dark:bg-[#31312F] dark:hover:border-amber-400/70',
                  !isReady &&
                    !isLocked &&
                    !isBusted &&
                    !isSelected &&
                    !isScorable &&
                    'cursor-pointer border-[#D8CEB5]/70 bg-[#EDE6D3]/80 opacity-65 dark:border-[#3F3F3C] dark:bg-[#2C2C2A]',
                )}
              >
                <TavernDiceFace
                  value={die.value}
                  className={clsx(
                    'size-[88%] drop-shadow-xs',
                    isSelected && 'scale-[1.03]',
                  )}
                />
                {isLocked && (
                  <span className="pointer-events-none absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-black/55 text-white">
                    <LuLock className="size-2.5" />
                  </span>
                )}
                {isSelected && (
                  <span className="pointer-events-none absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-[#D49412] text-[10px] font-bold text-white shadow-xs">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Match Finished Overlay (unblurred scrim matching Pillage 2048) */}
        {game.winner && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/25 p-4 dark:bg-black/35">
            <div className="flex w-full max-w-[250px] flex-col items-center gap-2.5 rounded-xl border border-border bg-card/95 p-4 text-center shadow-lg dark:border-[#333331] dark:bg-[#1C1C1B]/95">
              <div
                className={clsx(
                  'flex size-11 items-center justify-center rounded-full border shadow-sm',
                  game.winner === 'player'
                    ? 'border-[#A87208] bg-[#D49412] text-white'
                    : 'border-rose-500/60 bg-rose-600/90 text-white',
                )}
              >
                {game.winner === 'player' ? (
                  <LuTrophy className="size-5" />
                ) : (
                  <LuDices className="size-5" />
                )}
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-foreground">
                  {game.winner === 'player'
                    ? t('You beat the Innkeeper!')
                    : t('Innkeeper wins!')}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t('{{player}} – {{innkeeper}} in {{turns}} turns', {
                    player: formatNumber(game.playerScore),
                    innkeeper: formatNumber(game.innkeeperScore),
                    turns: game.turnCount,
                  })}
                </p>
              </div>
              <Button
                variant="confirm"
                size="sm"
                onClick={handleStartNewMatch}
              >
                <LuRotateCcw className="size-3.5" />
                {t('Play again')}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Turn haul & live combo feedback */}
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-1.5 rounded-lg border border-border/80 bg-muted/40 px-2.5 py-1 text-xs dark:border-[#3C3C3A] dark:bg-[#21211F]">
        {game.phase === 'busted' ? (
          <span className="font-semibold text-destructive">
            {t('Bust! No scoring dice — turn haul lost.')}
          </span>
        ) : game.phase === 'ready' ? (
          <span className="text-muted-foreground">
            {t('Roll the dice to start turn {{turn}}.', {
              turn: game.turnCount,
            })}
          </span>
        ) : hasSelectedDice && !selectedEvaluation.isValidSelection ? (
          <span className="font-medium text-amber-700 dark:text-amber-300">
            {t(
              'Select only scoring dice (1s, 5s, triples, straights, 3 pairs).',
            )}
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span>{t('Turn haul')}:</span>
              <strong className="font-bold text-foreground tabular-nums">
                {formatNumber(game.turnScore)}
              </strong>
              {selectedEvaluation.score > 0 && (
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  +{formatNumber(selectedEvaluation.score)}
                </span>
              )}
            </span>
            {willTriggerHotDice ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                <LuFlame className="size-3.5" />
                {t('Hot Dice!')}
              </span>
            ) : selectedEvaluation.labels.length > 0 ? (
              <span className="inline-flex items-center gap-1 truncate text-[11px] font-medium text-foreground/85">
                <LuSparkles className="size-3 shrink-0 text-amber-500" />
                {selectedEvaluation.labels.join(' + ')}
              </span>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                {t('Tap glowing dice to lock points')}
              </span>
            )}
          </>
        )}
      </div>

      {/* Action buttons */}
      {!game.winner && (
        <div className="grid grid-cols-2 gap-2">
          {game.phase === 'busted' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleAcknowledgeBust}
              className="col-span-2"
            >
              <LuDices className="size-4" />
              <span>{t("End turn (Innkeeper's roll)")}</span>
            </Button>
          ) : (
            <>
              <Button
                variant={willTriggerHotDice ? 'confirm' : 'default'}
                size="sm"
                disabled={!canRoll}
                onClick={handleRoll}
              >
                {willTriggerHotDice ? (
                  <LuFlame className="size-4" />
                ) : (
                  <LuDices className="size-4" />
                )}
                <span>{rollButtonLabel}</span>
              </Button>
              <Button
                variant="confirm"
                size="sm"
                disabled={!canBank}
                onClick={handleBank}
              >
                <span>
                  {canBank
                    ? t('Bank +{{amount}}', {
                        amount: formatNumber(potentialBankAmount),
                      })
                    : t('Bank')}
                </span>
              </Button>
            </>
          )}
        </div>
      )}

      {/* Compact personal stats footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
        <span>
          {t('Wins: {{wins}} · Best turn: {{best}}', {
            wins: formatNumber(gamesWon),
            best: formatNumber(bestTurn),
          })}
        </span>
        {fewestTurnsWin !== null && (
          <span>
            {t('Fastest win: {{turns}} turns', { turns: fewestTurnsWin })}
          </span>
        )}
      </div>
    </div>
  );
};
