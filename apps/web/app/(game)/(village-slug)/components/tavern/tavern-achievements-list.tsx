import { clsx } from 'clsx';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuCheck,
  LuDices,
  LuLock,
  LuSparkles,
  LuTrophy,
} from 'react-icons/lu';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Progress } from 'app/components/ui/progress';
import {
  isAchievementUnlocked,
  TAVERN_ACHIEVEMENTS,
  TAVERN_GAMES,
} from './tavern-achievements';
import type {
  TavernGameId,
  TavernProgressSnapshot,
  TavernState,
} from './tavern-types';

type TavernAchievementsListProps = {
  tavernState: TavernState;
  progressSnapshot: TavernProgressSnapshot;
  onPlayGame?: (gameId: TavernGameId) => void;
};

export const TavernAchievementsList = ({
  tavernState,
  progressSnapshot,
  onPlayGame,
}: TavernAchievementsListProps) => {
  const { t } = useTranslation();

  const unlockedCount = useMemo(
    () =>
      TAVERN_ACHIEVEMENTS.filter((achievement) =>
        isAchievementUnlocked(tavernState, achievement.id),
      ).length,
    [tavernState],
  );

  const villageAchievements = useMemo(
    () => TAVERN_ACHIEVEMENTS.filter((a) => a.category === 'village'),
    [],
  );
  const tavernAchievements = useMemo(
    () => TAVERN_ACHIEVEMENTS.filter((a) => a.category === 'tavern'),
    [],
  );

  const renderAchievementRow = (
    achievement: (typeof TAVERN_ACHIEVEMENTS)[number],
  ) => {
    const unlocked = isAchievementUnlocked(tavernState, achievement.id);
    const evaluation = achievement.evaluate(progressSnapshot);
    const illustrationSrc = getBuildingIllustrationSrc(
      achievement.illustrationBuildingId,
    );
    const unlockedGame = achievement.unlocksGameId
      ? TAVERN_GAMES.find((game) => game.id === achievement.unlocksGameId)
      : null;

    return (
      <li
        key={achievement.id}
        className={clsx(
          'flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors',
          unlocked
            ? 'border-emerald-500/35 bg-emerald-500/8 dark:bg-emerald-950/25'
            : 'border-border bg-card/70',
        )}
      >
        <div
          className={clsx(
            'flex size-10 shrink-0 items-center justify-center rounded-lg border p-1',
            unlocked
              ? 'border-emerald-500/40 bg-emerald-100/70 dark:bg-emerald-950/60'
              : 'border-border bg-muted/60 grayscale opacity-75',
          )}
        >
          {illustrationSrc ? (
            <img
              src={illustrationSrc}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-contain"
            />
          ) : (
            <LuTrophy className="size-5 text-muted-foreground" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-sm font-semibold text-foreground leading-tight">
              {t(achievement.title)}
            </span>
            {unlocked ? (
              <Badge
                variant="successive"
                className="text-[10px] px-1.5 py-0"
              >
                <LuCheck className="size-3" />
                {t('Unlocked')}
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="text-[10px] px-1.5 py-0 text-muted-foreground"
              >
                <LuLock className="size-3" />
                {t('Locked')}
              </Badge>
            )}
          </div>

          <p className="text-xs text-muted-foreground leading-snug">
            {t(achievement.description)}
          </p>

          {unlockedGame && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <p className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <LuSparkles className="size-3 shrink-0" />
                {t('Unlocks {{game}}', { game: t(unlockedGame.name) })}
              </p>
              {unlocked && onPlayGame && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onPlayGame(unlockedGame.id)}
                  className="h-7 px-2.5 text-xs"
                >
                  <LuDices className="size-3.5" />
                  <span>{t('Play')}</span>
                </Button>
              )}
            </div>
          )}

          {!unlocked && (
            <div className="space-y-1 pt-0.5">
              <Progress
                value={evaluation.progressPercent}
                className="h-1.5"
              />
              <span className="block text-[11px] text-muted-foreground tabular-nums">
                {evaluation.progressLabel}
              </span>
            </div>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">
            {t('Tavern progress (shared across worlds)')}
          </span>
          <span className="font-semibold text-foreground tabular-nums">
            {unlockedCount}/{TAVERN_ACHIEVEMENTS.length}
          </span>
        </div>
        <Progress
          value={Math.round(
            (unlockedCount / TAVERN_ACHIEVEMENTS.length) * 100,
          )}
          className="h-2"
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('Village milestones')}
        </h3>
        <ul className="space-y-2">
          {villageAchievements.map(renderAchievementRow)}
        </ul>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('Tavern mastery')}
        </h3>
        <ul className="space-y-2">
          {tavernAchievements.map(renderAchievementRow)}
        </ul>
      </div>
    </div>
  );
};
