import { createContext } from 'react';
import type { Village } from '@pillage-first/types/models/village';

type VillageMapContextValue = {
  bookmarks: Record<string, string>;
  currentVillage: Village;
  isWiderThanLg: boolean;
  showLevelBadges: boolean;
};

export const VillageMapContext = createContext<VillageMapContextValue>(
  {} as VillageMapContextValue,
);
