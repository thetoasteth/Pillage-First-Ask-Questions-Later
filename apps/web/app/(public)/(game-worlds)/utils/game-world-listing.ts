import type { Server } from '@pillage-first/types/models/server';
import { env } from '@pillage-first/utils/env';
import { availableServerCacheKey } from 'app/(public)/constants/query-keys';
import {
  fetchServerWorlds,
  type PublicWorldLease,
} from 'app/utils/server-worlds-api';

export type GameWorldListingEntry = Server & {
  lastOpenedAt?: number;
  lease?: PublicWorldLease;
  syncVersion?: number;
  savedAt?: number;
  lastUploadId?: string;
};

export const getBrowserGameWorldListing = (): GameWorldListingEntry[] => {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    return JSON.parse(
      window.localStorage.getItem(availableServerCacheKey) ?? '[]',
    );
  } catch {
    return [];
  }
};

export const getGameWorldListing = async (): Promise<
  GameWorldListingEntry[]
> => {
  if (typeof window === 'undefined') {
    return [];
  }

  if (env.SERVER_WORLD_STORAGE) {
    return fetchServerWorlds();
  }

  return getBrowserGameWorldListing();
};
