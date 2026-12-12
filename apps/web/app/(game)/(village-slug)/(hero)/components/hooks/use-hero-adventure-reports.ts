import { useSuspenseQuery } from '@tanstack/react-query';
import { use } from 'react';
import { reportListingsCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';

export const useHeroAdventureReports = () => {
  const { apiClient } = use(ApiContext);

  const { data: adventureReports } = useSuspenseQuery({
    queryKey: [reportListingsCacheKey, 'adventures'],
    queryFn: async () => {
      const { data } = await apiClient.get('/me/hero/adventures/reports');

      return data;
    },
  });

  return {
    adventureReports,
  };
};
