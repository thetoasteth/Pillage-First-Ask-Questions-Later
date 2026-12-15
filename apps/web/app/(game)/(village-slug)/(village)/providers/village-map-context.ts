import { createContext, type RefObject } from 'react';
import type { Village } from '@pillage-first/types/models/village';
import type { VillageCustomLayout } from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';

type VillageMapContextValue = {
  bookmarks: Record<string, string>;
  currentVillage: Village;
  isArrangingVillage: boolean;
  isWiderThanLg: boolean;
  onMoveBuildingField: (fieldId: number, top: number, left: number) => void;
  onToggleFlipBuildingField: (fieldId: number) => void;
  sceneContainerRef: RefObject<HTMLDivElement | null>;
  showLevelBadges: boolean;
  villageLayout: VillageCustomLayout | null;
};

export const VillageMapContext = createContext<VillageMapContextValue>(
  {} as VillageMapContextValue,
);
