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
  LuTarget,
  LuTrophy,
} from 'react-icons/lu';
import { Button } from 'app/components/ui/button';
import { useIntl } from 'app/hooks/use-intl';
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
  resetFinishedTavernDiceGame,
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
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const { savedGame, gamesWon, bestTurn, fewestTurnsWin } =
    tavernState.tavernDice;

  const game = savedGame ?? EMPTY_PLACEHOLDER_DICE_GAME;

  const [showRules, setShowRules] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    ensureInitialTavernDiceGame({ resetIfFinished: true });
    return () => {
      resetFinishedTavernDiceGame();
    };
  }, []);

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
    <div className="mx-auto flex w-full max-w-[352px] min-w-0 flex-[1_0_auto] flex-col gap-3">
      {/* Airy de-boxed scoreboard */}
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 pt-0.5">
        <div className="min-w-0 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            {!game.winner && (
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-emerald-500 dark:bg-emerald-400"
              />
            )}
            <span>{t('You')}</span>
          </div>
          <div className="text-2xl font-extrabold tracking-tight text-foreground tabular-nums leading-none">
            {formatNumber(game.playerScore)}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-200 dark:bg-emerald-400"
              style={{ width: `${playerPercent}%` }}
            />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1 px-1 text-center">
          <LuTarget
            aria-hidden="true"
            className="size-6 text-amber-600 dark:text-[#F2B84B]"
          />
          <span className="text-[11px] font-medium whitespace-nowrap text-muted-foreground tabular-nums">
            {t('First to {{target}}', {
              target: formatNumber(TAVERN_DICE_TARGET_SCORE),
            })}
          </span>
        </div>

        <div className="min-w-0 space-y-1.5 text-right">
          <div className="truncate text-xs font-semibold text-muted-foreground">
            {t('Innkeeper')}
          </div>
          <div className="text-2xl font-extrabold tracking-tight text-foreground tabular-nums leading-none">
            {formatNumber(game.innkeeperScore)}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
            <div
              className="h-full rounded-full bg-amber-500 transition-[width] duration-200 dark:bg-[#F2B84B]"
              style={{ width: `${innkeeperPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Collapsible scoring cheat sheet */}
      {showRules && (
        <div className="shrink-0 rounded-lg border border-border bg-muted/45 p-2 text-xs dark:border-[#3C3C3A] dark:bg-[#232322]">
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

      {/* Stitched deep-emerald Tavern Felt Dice Mat */}
      <div className="flex flex-[1_0_auto] flex-col justify-center">
        <div className="relative flex w-full flex-[1_0_auto] max-h-[352px] select-none flex-col rounded-2xl border border-[#2A5B40] bg-[radial-gradient(ellipse_at_50%_30%,rgba(64,142,96,0.32),transparent_72%),linear-gradient(180deg,#235038_0%,#193C29_100%)] p-2 shadow-inner dark:bg-[radial-gradient(ellipse_at_50%_30%,rgba(45,118,78,0.34),transparent_72%),linear-gradient(180deg,#163022_0%,#10241A_100%)]">
          <div className="flex flex-[1_0_auto] items-center rounded-xl border border-dashed border-emerald-200/25 p-2.5">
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
                      isReady && 'border-white/10 bg-black/20 opacity-55',
                      isLocked && 'border-white/8 bg-black/35 opacity-45',
                      isBusted &&
                        !isLocked &&
                        'border-rose-400/75 bg-rose-500/25 opacity-95',
                      !isReady &&
                        !isLocked &&
                        !isBusted &&
                        isSelected &&
                        'border-[#F2B84B] bg-[#F2B84B]/22 -translate-y-1 shadow-md ring-2 ring-[#F2B84B]/55',
                      !isReady &&
                        !isLocked &&
                        !isBusted &&
                        !isSelected &&
                        isScorable &&
                        'cursor-pointer border-white/22 bg-black/20 hover:-translate-y-0.5 hover:border-[#F2B84B]/75',
                      !isReady &&
                        !isLocked &&
                        !isBusted &&
                        !isSelected &&
                        !isScorable &&
                        'cursor-pointer border-white/10 bg-black/25 opacity-65',
                    )}
                  >
                    <TavernDiceFace
                      value={die.value}
                      className={clsx(
                        'size-[86%] drop-shadow-xs',
                        isSelected && 'scale-[1.03]',
                      )}
                    />
                    {isLocked && (
                      <span className="pointer-events-none absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-black/65 text-white">
                        <LuLock className="size-2.5" />
                      </span>
                    )}
                    {isSelected && (
                      <span className="pointer-events-none absolute -top-1 -right-1 flex size-4.5 items-center justify-center rounded-full bg-[#F2B84B] text-[10px] font-black text-[#1C1508] shadow-xs">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Match Finished Overlay (unblurred scrim matching Pillage 2048) */}
          {game.winner && (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-black/25 p-4 dark:bg-black/35">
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
      </div>

      {/* Turn haul, actions & personal stats */}
      <div className="flex shrink-0 flex-col gap-3">
        {/* Turn haul, Innkeeper note & subtle utility actions */}
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-1.5 text-xs">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            {game.phase === 'busted' ? (
              <span className="font-semibold text-destructive">
                {t('Bust! Turn haul lost.')}
              </span>
            ) : game.phase === 'ready' ? (
              <span className="truncate text-muted-foreground">
                {game.lastInnkeeperNote
                  ? game.lastInnkeeperNote
                  : t('Roll to start turn {{turn}}.', { turn: game.turnCount })}
              </span>
            ) : hasSelectedDice && !selectedEvaluation.isValidSelection ? (
              <span className="font-medium text-amber-700 dark:text-amber-300">
                {t('Select only scoring dice.')}
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <span>{t('Turn haul')}:</span>
                  <strong className="font-bold text-foreground tabular-nums">
                    {formatNumber(game.turnScore)}
                  </strong>
                  {selectedEvaluation.score > 0 && (
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{formatNumber(selectedEvaluation.score)}
                    </span>
                  )}
                </span>
                {willTriggerHotDice ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-[#F2B84B]">
                    <LuFlame className="size-3.5" />
                    {t('Hot Dice!')}
                  </span>
                ) : selectedEvaluation.labels.length > 0 ? (
                  <span className="inline-flex items-center gap-1 truncate text-[11px] font-medium text-foreground/85">
                    <LuSparkles className="size-3 shrink-0 text-amber-500" />
                    {selectedEvaluation.labels.join(' + ')}
                  </span>
                ) : null}
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={showRules}
              aria-label={t('Scoring rules')}
              title={t('Scoring rules')}
              onClick={() => setShowRules((current) => !current)}
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            >
              <LuCircleHelp className="size-4" />
            </Button>
            {confirmingReset ? (
              <div className="flex items-center gap-1">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleStartNewMatch}
                  className="h-7 px-2 text-xs"
                >
                  {t('Reset?')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmingReset(false)}
                  className="h-7 px-1.5 text-xs"
                >
                  {t('Cancel')}
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('New match')}
                title={t('New match')}
                onClick={handleRequestNewMatch}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
              >
                <LuRotateCcw className="size-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Primary Action Buttons */}
        {!game.winner && (
          <div className="grid grid-cols-2 gap-2">
            {game.phase === 'busted' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleAcknowledgeBust}
                className="col-span-2 h-10 rounded-xl font-semibold"
              >
                <LuDices className="size-4" />
                <span>{t("End turn (Innkeeper's roll)")}</span>
              </Button>
            ) : (
              <>
                <Button
                  variant="default"
                  size="sm"
                  disabled={!canRoll}
                  onClick={handleRoll}
                  className="h-10 rounded-xl bg-[#E5A734] font-bold text-[#1D1506] hover:bg-[#D99B26] dark:bg-[#F2B84B] dark:text-[#1D1506] dark:hover:bg-[#E5AA3B]"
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
                  className="h-10 rounded-xl font-bold"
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
    </div>
  );
};
