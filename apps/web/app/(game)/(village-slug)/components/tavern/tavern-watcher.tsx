import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import {
  getNewlyMetAchievementIds,
  TAVERN_ACHIEVEMENT_BY_ID,
  TAVERN_GAME_BY_ID,
} from './tavern-achievements';
import {
  flushPendingTavernSync,
  syncTavernStateFromServer,
  unlockTavernAchievements,
  useTavernState,
} from './tavern-storage';
import { useTavernProgressSnapshot } from './use-tavern-progress';

export const TavernAchievementWatcher = () => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const gameToast = useGameToast();
  const tavernState = useTavernState();
  const snapshot = useTavernProgressSnapshot();

  useEffect(() => {
    void syncTavernStateFromServer();

    let hiddenAt: number | null = null;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        flushPendingTavernSync({ keepalive: true });
        return;
      }

      if (document.visibilityState === 'visible') {
        const awayMs = hiddenAt === null ? 0 : Date.now() - hiddenAt;
        hiddenAt = null;
        if (awayMs >= 5_000) {
          void syncTavernStateFromServer();
        }
      }
    };

    const handlePageHide = () => {
      flushPendingTavernSync({ keepalive: true });
    };

    const handleOnline = () => {
      flushPendingTavernSync();
      void syncTavernStateFromServer();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
      flushPendingTavernSync({ keepalive: true });
    };
  }, []);

  useEffect(() => {
    const newlyMetIds = getNewlyMetAchievementIds(tavernState, snapshot);
    if (newlyMetIds.length === 0) {
      return;
    }

    const actuallyUnlocked = unlockTavernAchievements(newlyMetIds);
    if (actuallyUnlocked.length === 0) {
      return;
    }

    const gameUnlockAchievement = actuallyUnlocked
      .map((id) => TAVERN_ACHIEVEMENT_BY_ID.get(id))
      .find((achievement) => achievement?.unlocksGameId);

    if (gameUnlockAchievement?.unlocksGameId) {
      const unlockedGame = TAVERN_GAME_BY_ID.get(
        gameUnlockAchievement.unlocksGameId,
      );
      const iconSrc = getBuildingIllustrationSrc(
        unlockedGame?.illustrationBuildingId ?? 'BREWERY',
        { tribe },
      );

      gameToast(
        `tavern-game-unlock-${gameUnlockAchievement.id}`,
        t('Tavern unlocked: {{game}}!', {
          game: t(unlockedGame?.name ?? gameUnlockAchievement.title),
        }),
        {
          variant: 'success',
          description: t('Open the Village Tavern (T) to play while building.'),
          icon: iconSrc ? (
            <img
              src={iconSrc}
              alt=""
              aria-hidden="true"
              className="size-6 object-contain"
            />
          ) : undefined,
        },
      );
      return;
    }

    if (actuallyUnlocked.length === 1) {
      const achievement = TAVERN_ACHIEVEMENT_BY_ID.get(actuallyUnlocked[0]!);
      if (!achievement) {
        return;
      }
      const iconSrc = getBuildingIllustrationSrc(
        achievement.illustrationBuildingId,
        { tribe },
      );

      gameToast(
        `tavern-achievement-${achievement.id}`,
        t('Achievement unlocked: {{title}}', {
          title: t(achievement.title),
        }),
        {
          variant: 'success',
          description: t(achievement.description),
          icon: iconSrc ? (
            <img
              src={iconSrc}
              alt=""
              aria-hidden="true"
              className="size-6 object-contain"
            />
          ) : undefined,
        },
      );
      return;
    }

    const brewerySrc = getBuildingIllustrationSrc('BREWERY', { tribe });
    gameToast(
      'tavern-achievements-batch',
      t('{{count}} Tavern achievements unlocked!', {
        count: actuallyUnlocked.length,
      }),
      {
        variant: 'success',
        description: t('Open the Village Tavern (T) to view your progress.'),
        icon: brewerySrc ? (
          <img
            src={brewerySrc}
            alt=""
            aria-hidden="true"
            className="size-6 object-contain"
          />
        ) : undefined,
      },
    );
  }, [gameToast, snapshot, t, tavernState, tribe]);

  return null;
};
