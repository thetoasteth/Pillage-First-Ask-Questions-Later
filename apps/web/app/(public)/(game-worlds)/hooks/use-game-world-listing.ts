import { useQuery } from '@tanstack/react-query';
import { env } from '@pillage-first/utils/env';
import {
  getBrowserGameWorldListing,
  getGameWorldListing,
} from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { availableServerCacheKey } from 'app/(public)/constants/query-keys';

export const useGameWorldListing = () => {
  const { data, isLoading } = useQuery({
    queryKey: [availableServerCacheKey],
    queryFn: getGameWorldListing,
    ...(env.SERVER_WORLD_STORAGE
      ? {}
      : { initialData: getBrowserGameWorldListing }),
  });

  return {
    gameWorldListing: data ?? [],
    isGameWorldListingLoading: isLoading,
  };
};
