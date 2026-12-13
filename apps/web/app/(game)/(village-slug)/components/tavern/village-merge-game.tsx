import { clsx } from 'clsx';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuEye,
  LuEyeOff,
  LuRotateCcw,
  LuSparkles,
  LuTrophy,
} from 'react-icons/lu';
import { formatNumber } from '@pillage-first/utils/format';
import { Button } from 'app/components/ui/button';
import {
  ensureInitialVillageMergeGame,
  saveVillageMergeProgress,
  setVillageMergeShowNumbers,
  useTavernState,
} from './tavern-storage';
import type {
  VillageMergeDirection,
  VillageMergeSavedGame,
} from './tavern-types';
import {
  applyVillageMergeMove,
  createEmptyBoard,
  createInitialVillageMergeGame,
  getHighestTileValue,
  getVillageMergeTileMetadata,
  VILLAGE_MERGE_PROGRESSION,
  VILLAGE_MERGE_WIN_VALUE,
} from './village-merge-engine';
import { VillageMergeEmblem } from './village-merge-icons';

const SWIPE_THRESHOLD_PX = 24;
const CONFIRM_RESET_SCORE_THRESHOLD = 256;

const KEY_TO_DIRECTION: Record<string, VillageMergeDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
};

type VillageMergeGameProps = {
  isActive: boolean;
};

const EMPTY_PLACEHOLDER_GAME: VillageMergeSavedGame = {
  board: createEmptyBoard(),
  score: 0,
  moveCount: 0,
  hasWon: false,
  keepPlaying: false,
  isGameOver: false,
  nextTileId: 1,
};

export const VillageMergeGame = ({ isActive }: VillageMergeGameProps) => {
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const { bestScore, discoveredTiles, showNumbers, savedGame, gamesWon } =
    tavernState.villageMerge;

  const game = savedGame ?? EMPTY_PLACEHOLDER_GAME;

  const [lastScoreGain, setLastScoreGain] = useState<{
    amount: number;
    key: number;
  } | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [isGameOverCardDismissed, setIsGameOverCardDismissed] = useState(false);

  const pointerStartRef = useRef<{
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    if (!lastScoreGain) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setLastScoreGain((current) =>
        current?.key === lastScoreGain.key ? null : current,
      );
    }, 900);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [lastScoreGain]);

  useEffect(() => {
    if (!savedGame) {
      ensureInitialVillageMergeGame();
    }
  }, [savedGame]);

  const handleMove = useCallback(
    (direction: VillageMergeDirection) => {
      if (!savedGame) {
        return;
      }
      setConfirmingReset(false);
      const result = applyVillageMergeMove(savedGame, direction);
      if (!result.moved) {
        return;
      }

      if (result.gainedScore > 0) {
        setLastScoreGain({
          amount: result.gainedScore,
          key: result.game.moveCount,
        });
      }

      saveVillageMergeProgress(result.game, {
        justWon: result.justWon,
      });
    },
    [savedGame],
  );

  const handleStartNewGame = useCallback(() => {
    const fresh = createInitialVillageMergeGame();
    setConfirmingReset(false);
    setIsGameOverCardDismissed(false);
    setLastScoreGain(null);
    saveVillageMergeProgress(fresh, { incrementGamesPlayed: true });
  }, []);

  const handleRequestNewGame = useCallback(() => {
    if (
      !game.isGameOver &&
      game.score >= CONFIRM_RESET_SCORE_THRESHOLD &&
      !confirmingReset
    ) {
      setConfirmingReset(true);
      return;
    }
    handleStartNewGame();
  }, [confirmingReset, game.isGameOver, game.score, handleStartNewGame]);

  const handleKeepPlaying = useCallback(() => {
    if (!savedGame) {
      return;
    }
    saveVillageMergeProgress({
      ...savedGame,
      keepPlaying: true,
    });
  }, [savedGame]);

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

      const direction = KEY_TO_DIRECTION[event.key];
      if (!direction) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      handleMove(direction);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [handleMove, isActive]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    pointerStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== event.pointerId) {
      return;
    }
    pointerStartRef.current = null;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < SWIPE_THRESHOLD_PX) {
      return;
    }

    if (absX >= absY) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else {
      handleMove(dy > 0 ? 'down' : 'up');
    }
  };

  const handlePointerCancel = () => {
    pointerStartRef.current = null;
  };

  const discoveredSet = useMemo(
    () => new Set(discoveredTiles),
    [discoveredTiles],
  );

  const visibleProgression = useMemo(() => {
    return VILLAGE_MERGE_PROGRESSION.filter(
      (tile) => tile.value <= VILLAGE_MERGE_WIN_VALUE || discoveredSet.has(tile.value),
    );
  }, [discoveredSet]);

  const showVictoryOverlay = game.hasWon && !game.keepPlaying;
  const showGameOverOverlay = game.isGameOver && !showVictoryOverlay;
  const boardHighestTile = getHighestTileValue(game.board);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* Score & controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative flex min-w-18 flex-col rounded-md border border-border bg-muted/60 px-2 py-0.5 dark:border-[#3A4658] dark:bg-[#262E3A]">
            <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              {t('Score')}
            </span>
            <span className="text-sm font-bold text-foreground tabular-nums leading-tight">
              {formatNumber(game.score)}
            </span>
            {lastScoreGain && (
              <span
                key={lastScoreGain.key}
                className="pointer-events-none absolute -top-2 right-1.5 rounded bg-emerald-700 px-1 py-0.5 text-[10px] font-semibold text-white shadow-xs"
              >
                +{formatNumber(lastScoreGain.amount)}
              </span>
            )}
          </div>
          <div className="flex min-w-18 flex-col rounded-md border border-border bg-muted/60 px-2 py-0.5 dark:border-[#3A4658] dark:bg-[#262E3A]">
            <span className="inline-flex items-center gap-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <LuTrophy className="size-3 text-amber-500" />
              {t('Best')}
            </span>
            <span className="text-sm font-bold text-foreground tabular-nums leading-tight">
              {formatNumber(Math.max(bestScore, game.score))}
            </span>
          </div>
          {gamesWon > 0 && (
            <div
              className="hidden sm:flex flex-col rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1"
              title={t('Times you reached 2048')}
            >
              <span className="text-[10px] font-medium tracking-wide text-amber-700 dark:text-amber-300 uppercase">
                2048s
              </span>
              <span className="text-sm font-bold text-amber-800 dark:text-amber-200 tabular-nums leading-tight">
                {formatNumber(gamesWon)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            aria-pressed={showNumbers}
            aria-label={
              showNumbers ? t('Hide tile numbers') : t('Show tile numbers')
            }
            title={
              showNumbers ? t('Hide tile numbers') : t('Show tile numbers')
            }
            onClick={() => setVillageMergeShowNumbers(!showNumbers)}
            className="px-2.5"
          >
            {showNumbers ? (
              <LuEye className="size-4" />
            ) : (
              <LuEyeOff className="size-4" />
            )}
            <span className="hidden sm:inline text-xs">
              {showNumbers ? t('Numbers') : t('Art only')}
            </span>
          </Button>
          {confirmingReset ? (
            <div className="flex items-center gap-1">
              <Button
                variant="destructive"
                size="sm"
                onClick={handleStartNewGame}
                className="text-xs"
              >
                {t('Reset?')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmingReset(false)}
                className="px-2 text-xs"
              >
                {t('Cancel')}
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRequestNewGame}
              className="px-2.5 text-xs"
            >
              <LuRotateCcw className="size-3.5" />
              <span>{t('New')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* 4x4 Game Board */}
      <div
        role="application"
        aria-label={t('Village Merge 2048 board')}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className="relative mx-auto w-full max-w-[316px] sm:max-w-[344px] touch-none select-none rounded-xl border border-[#CFC5AB] bg-[#E5DEC9] p-1.5 shadow-inner dark:border-[#4D4034] dark:bg-[#2D251E]"
      >
        <div className="grid w-full grid-cols-4 gap-1.5">
          {game.board.map((row, rowIndex) =>
            row.map((tile, colIndex) => {
              const cellKey = `${rowIndex}-${colIndex}`;
              if (!tile) {
                return (
                  <div
                    key={cellKey}
                    className="aspect-square w-full min-w-0 min-h-0 rounded-lg border border-[#D8CEB5]/80 bg-[#F3EEE0]/85 dark:border-[#53463A] dark:bg-[#3D332A]"
                  />
                );
              }

              const meta = getVillageMergeTileMetadata(tile.value);

              return (
                <div
                  key={`${cellKey}-${tile.id}`}
                  title={`${meta.label} (${tile.value})`}
                  className={clsx(
                    'relative aspect-square w-full min-w-0 min-h-0 flex items-center justify-center overflow-hidden rounded-lg border p-1 shadow-[inset_0_-2px_0_rgba(0,0,0,0.12),0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-[inset_0_-2px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.28)] transition-transform duration-100 motion-reduce:transition-none',
                    meta.tileClassName,
                    tile.isMerged && 'scale-[1.04]',
                  )}
                >
                  <VillageMergeEmblem
                    value={tile.value}
                    className={clsx(
                      'shrink-0 drop-shadow-xs select-none',
                      showNumbers
                        ? 'size-[68%] -translate-y-1.5'
                        : 'size-[78%]',
                    )}
                  />

                  {showNumbers && (
                    <span
                      className={clsx(
                        'pointer-events-none absolute right-1.5 bottom-1 font-black leading-none tracking-tight tabular-nums',
                        tile.value < 100
                          ? 'text-[20px]'
                          : tile.value < 1000
                            ? 'text-[16px]'
                            : 'text-[13.5px]',
                        meta.badgeClassName,
                      )}
                    >
                      {tile.value}
                    </span>
                  )}
                </div>
              );
            }),
          )}
        </div>

        {/* Victory Overlay (2048 reached) */}
        {showVictoryOverlay && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/25 p-4 dark:bg-black/35">
            <div className="flex w-full max-w-[260px] flex-col items-center gap-2.5 rounded-xl border border-border bg-card/95 p-4 text-center shadow-lg dark:border-[#343E4D] dark:bg-[#1D232C]/95">
              <div className="flex size-12 items-center justify-center rounded-full border border-[#A87208] bg-[#D49412] p-2 text-[#573802] shadow-sm">
                <VillageMergeEmblem
                  value={VILLAGE_MERGE_WIN_VALUE}
                  className="h-full w-full"
                />
              </div>
              <div className="space-y-0.5">
                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                  <LuSparkles className="size-4 text-amber-500" />
                  {t('2048 — Main Building Forged!')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('Score: {{score}}. Keep going for 4096 or start fresh.', {
                    score: formatNumber(game.score),
                  })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="confirm"
                  size="sm"
                  onClick={handleKeepPlaying}
                >
                  {t('Keep playing')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleStartNewGame}
                >
                  {t('New game')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {showGameOverOverlay && !isGameOverCardDismissed && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/20 p-4 dark:bg-black/30">
            <div className="flex w-full max-w-[240px] flex-col items-center gap-2.5 rounded-xl border border-border bg-card/95 px-4 py-3.5 text-center shadow-lg dark:border-[#343E4D] dark:bg-[#1D232C]/95">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-foreground">
                  {t('No more moves')}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t('Final score: {{score}} · Best tile: {{tile}}', {
                    score: formatNumber(game.score),
                    tile: boardHighestTile,
                  })}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="confirm"
                  size="sm"
                  onClick={handleStartNewGame}
                >
                  <LuRotateCcw className="size-3.5" />
                  {t('Play again')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsGameOverCardDismissed(true)}
                >
                  {t('View board')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controls hint or dismissed Game Over bar */}
      {showGameOverOverlay && isGameOverCardDismissed ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-xs">
          <span className="truncate font-medium text-foreground tabular-nums">
            {t('No more moves · Best tile: {{tile}}', {
              tile: boardHighestTile,
            })}
          </span>
          <Button
            variant="confirm"
            size="sm"
            onClick={handleStartNewGame}
            className="h-7 shrink-0 px-2.5 text-xs"
          >
            <LuRotateCcw className="size-3" />
            {t('Play again')}
          </Button>
        </div>
      ) : (
        <p className="text-center text-[11px] leading-tight text-muted-foreground">
          {t('Swipe or use Arrow keys / WASD.')}
        </p>
      )}

      {/* Discovered Progression Strip */}
      <div className="min-w-0 overflow-hidden rounded-lg border border-border/80 bg-muted/35 p-1.5 dark:border-[#463B30] dark:bg-[#26201A]">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate font-medium text-foreground/85">
            {t('Village progression')}
          </span>
          <span className="shrink-0 tabular-nums">
            {t('{{discovered}}/{{total}} discovered', {
              discovered: visibleProgression.filter((tile) =>
                discoveredSet.has(tile.value),
              ).length,
              total: visibleProgression.length,
            })}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-11">
          {visibleProgression.map((tile) => {
            const isDiscovered = discoveredSet.has(tile.value);

            return (
              <div
                key={tile.value}
                title={
                  isDiscovered
                    ? `${tile.label} (${tile.value})`
                    : `${tile.value} — ???`
                }
                className={clsx(
                  'flex min-w-0 flex-col items-center gap-0.5 rounded-md border px-0.5 py-0.5',
                  isDiscovered
                    ? tile.tileClassName
                    : 'border-dashed border-border bg-muted/60 opacity-65 dark:border-[#524539] dark:bg-[#362D25] dark:opacity-80',
                )}
              >
                <div className="flex size-5 items-center justify-center">
                  {isDiscovered ? (
                    <VillageMergeEmblem
                      value={tile.value}
                      className="size-4.5"
                    />
                  ) : (
                    <span className="text-[10px] font-semibold text-muted-foreground">
                      ?
                    </span>
                  )}
                </div>
                <span
                  className={clsx(
                    'text-[8.5px] font-bold leading-none tabular-nums',
                    isDiscovered ? 'text-white' : 'text-foreground/75',
                  )}
                >
                  {tile.value}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
