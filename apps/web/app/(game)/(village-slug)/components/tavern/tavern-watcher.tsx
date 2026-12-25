import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  flushPendingVillageLayoutSync,
  syncVillageLayoutsFromServer,
} from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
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
  isTavernReadyForAchievementChecks,
  syncTavernStateFromServer,
  unlockTavernAchievements,
  useTavernState,
  useTavernSyncReadyVersion,
} from './tavern-storage';
import { useTavernProgressSnapshot } from './use-tavern-progress';

export const TavernAchievementWatcher = () => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const gameToast = useGameToast();
  const tavernState = useTavernState();
  const tavernSyncReadyVersion = useTavernSyncReadyVersion();
  const snapshot = useTavernProgressSnapshot();

  useEffect(() => {
    void syncTavernStateFromServer();
    void syncVillageLayoutsFromServer();

    let hiddenAt: number | null = null;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        void flushPendingTavernSync({ keepalive: true });
        void flushPendingVillageLayoutSync({ keepalive: true });
        return;
      }

      if (document.visibilityState === 'visible') {
        const awayMs = hiddenAt === null ? 0 : Date.now() - hiddenAt;
        hiddenAt = null;
        if (awayMs >= 5_000) {
          void syncTavernStateFromServer();
          void syncVillageLayoutsFromServer();
        }
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void syncTavernStateFromServer();
        void syncVillageLayoutsFromServer();
      }
    };

    const handlePageHide = () => {
      void flushPendingTavernSync({ keepalive: true });
      void flushPendingVillageLayoutSync({ keepalive: true });
    };

    const handleOnline = () => {
      void syncTavernStateFromServer();
      void syncVillageLayoutsFromServer();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
      void flushPendingTavernSync({ keepalive: true });
      void flushPendingVillageLayoutSync({ keepalive: true });
    };
  }, []);

  useEffect(() => {
    if (tavernSyncReadyVersion === 0 || !isTavernReadyForAchievementChecks()) {
      return;
    }

    const newlyMetIds = getNewlyMetAchievementIds(tavernState, snapshot);
    if (newlyMetIds.length === 0) {
      return;
    }

    const actuallyUnlocked = unlockTavernAchievements(newlyMetIds);
    if (actuallyUnlocked.length === 0) {
      return;
    }

    void flushPendingTavernSync();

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
          description: t('Open the Tavern (T) to play while building.'),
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
        description: t('Open the Tavern (T) to view your progress.'),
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
  }, [gameToast, snapshot, t, tavernState, tavernSyncReadyVersion, tribe]);

  return null;
};
