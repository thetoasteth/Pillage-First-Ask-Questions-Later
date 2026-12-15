import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calculateHeroHealthAt,
  getHeroHealthRegenerationDeadline,
} from '@pillage-first/game-assets/utils/hero';
import type {
  Hero,
  HeroResourceToProduce,
} from '@pillage-first/types/models/hero';
import {
  currentVillageCacheKey,
  effectsCacheKey,
  heroCacheKey,
} from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { invalidateQueries } from 'app/utils/react-query';

export const useHero = () => {
  const { apiClient } = use(ApiContext);
  const { t } = useTranslation();
  const gameToast = useGameToast();

  const { data: heroSnapshot } = useSuspenseQuery({
    queryKey: [heroCacheKey],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/hero');

      return data;
    },
  });

  const { stats, nextHealthRegenerationAt, healthRegenerationInterval } =
    heroSnapshot;

  const health = useSyncExternalStore(subscribeToTimer, () =>
    calculateHeroHealthAt(
      stats.health,
      nextHealthRegenerationAt,
      healthRegenerationInterval,
      getCurrentTime(),
    ),
  );

  const hero = {
    ...heroSnapshot,
    nextHealthRegenerationAt: getHeroHealthRegenerationDeadline(
      health,
      nextHealthRegenerationAt,
      healthRegenerationInterval,
      health - stats.health,
    ),
    stats: { ...stats, health },
  };

  const { experience } = hero.stats;
  const isHeroAlive = hero.status.type !== 'dead';

  const { mutate: updateHeroAttributes, isPending: isUpdatingHeroAttributes } =
    useMutation({
      mutationFn: async (attributes: Hero['selectableAttributes']) => {
        const { data } = await apiClient.patch('/me/hero/attributes', {
          body: attributes,
        });

        return data;
      },
      onSuccess: async (
        { tileId, villageSlug },
        _args,
        _onMutateResult,
        context,
      ) => {
        await invalidateQueries(context, [
          [heroCacheKey],
          [effectsCacheKey, tileId],
          [currentVillageCacheKey, villageSlug],
        ]);
        gameToast('hero-attributes-saved', t('Hero attributes updated'), {
          variant: 'success',
        });
      },
    });

  const {
    mutate: updateHeroResourceToProduce,
    isPending: isUpdatingHeroResourceToProduce,
  } = useMutation({
    mutationFn: async (resource: HeroResourceToProduce) => {
      const { data } = await apiClient.patch('/me/hero/resource-to-produce', {
        body: { resource },
      });

      return data;
    },
    onSuccess: async (
      { tileId, villageSlug },
      _args,
      _onMutateResult,
      context,
    ) => {
      await invalidateQueries(context, [
        [heroCacheKey],
        [effectsCacheKey, tileId],
        [currentVillageCacheKey, villageSlug],
      ]);
      gameToast(
        'hero-resource-production-updated',
        t('Hero resource production updated'),
        {
          variant: 'success',
        },
      );
    },
  });

  return {
    hero,
    experience,
    health,
    isHeroAlive,
    updateHeroAttributes,
    isUpdatingHeroAttributes,
    updateHeroResourceToProduce,
    isUpdatingHeroResourceToProduce,
  };
};
