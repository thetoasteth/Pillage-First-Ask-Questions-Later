import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import {
  currentVillageCacheKey,
  eventsCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { invalidateQueries } from 'app/utils/react-query';

export const useReviveHero = () => {
  const { currentVillage } = useCurrentVillage();
  const { apiClient } = use(ApiContext);

  const { mutate: reviveHero, isPending } = useMutation({
    mutationFn: async () => {
      await apiClient.post('/events', {
        body: {
          villageId: currentVillage.id,
          type: 'heroRevival',
        } as never,
      });
    },
    onSuccess: async (_data, _vars, _onMutateResult, context) => {
      await invalidateQueries(context, [
        [currentVillageCacheKey, currentVillage.slug],
        [eventsCacheKey, 'heroRevival', currentVillage.id],
      ]);
    },
  });

  return {
    reviveHero,
    isPending,
  };
};
