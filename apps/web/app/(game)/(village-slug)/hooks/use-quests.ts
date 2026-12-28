import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { getQuestRewards } from '@pillage-first/game-assets/utils/quests';
import type { Quest } from '@pillage-first/types/models/quest';
import {
  isHeroExperienceQuestReward,
  isResourceQuestReward,
} from '@pillage-first/utils/guards/quest';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import {
  collectableQuestCountCacheKey,
  culturePointsCacheKey,
  currentVillageCacheKey,
  heroCacheKey,
  questsCacheKey,
} from 'app/(game)/constants/query-keys';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { ApiContext } from 'app/(game)/providers/api-context';
import { useIntl } from 'app/hooks/use-intl';
import { invalidateQueries } from 'app/utils/react-query';

export const useQuests = () => {
  const { formatNumber } = useIntl();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { t } = useTranslation();
  const gameToast = useGameToast();

  const { data: quests } = useSuspenseQuery({
    queryKey: [questsCacheKey, currentVillage.id],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/quests', {
        query: {
          villageId: currentVillage.id,
        },
      });

      return data;
    },
  });

  const { mutate: completeQuest, isPending: isCollectingQuest } = useMutation<
    void,
    Error,
    { questId: Quest['id'] }
  >({
    mutationFn: async ({ questId }) => {
      await apiClient.post('/me/quests/:questId/collect', {
        body: { villageId: currentVillage.id },
        path: {
          questId,
        },
      });
    },
    onSuccess: async (_data, { questId }, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [questsCacheKey],
        [collectableQuestCountCacheKey],
        [currentVillageCacheKey],
        [heroCacheKey],
        [culturePointsCacheKey],
      ]);

      const rewardParts: string[] = [];

      for (const reward of getQuestRewards(questId)) {
        if (isResourceQuestReward(reward)) {
          rewardParts.push(
            t('+{{amount}} each resource', {
              amount: formatNumber(reward.amount),
            }),
          );
        } else if (isHeroExperienceQuestReward(reward)) {
          rewardParts.push(`+${formatNumber(reward.amount)} XP`);
        } else if (reward.type === 'culture-points') {
          rewardParts.push(`+${formatNumber(reward.amount)} CP`);
        }
      }

      gameToast(
        'quest-reward-collected',
        rewardParts.length > 0
          ? t('Quest reward collected: {{rewards}}', {
              rewards: rewardParts.join(', '),
            })
          : t('Quest reward collected'),
        { variant: 'success' },
      );
    },
  });

  return {
    quests,
    completeQuest,
    isCollectingQuest,
  };
};
