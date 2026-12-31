import {
  createContext,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { Village } from '@pillage-first/types/models/village';
import type { VillageCustomLayout } from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';

export type ActiveBuildingDrag = {
  sourceFieldId: number;
  leftPct: number;
  topPct: number;
  snapTargetFieldId: number | null;
};

type VillageMapContextValue = {
  activeDrag: ActiveBuildingDrag | null;
  bookmarks: Record<string, string>;
  currentVillage: Village;
  handleRearrangeSlotTap: (fieldId: number) => void;
  isRearrangingMode: boolean;
  isWiderThanLg: boolean;
  rallyPointVisualSlotId: number;
  sceneContainerRef: RefObject<HTMLDivElement | null>;
  selectedSwapFieldId: number | null;
  showLevelBadges: boolean;
  startBuildingDrag: (
    fieldId: number,
    event: ReactPointerEvent<HTMLElement>,
  ) => void;
  suppressNextClickRef: RefObject<boolean>;
  toggleBuildingFlip: (fieldId: number) => void;
  villageLayout: VillageCustomLayout | null;
};

export const VillageMapContext = createContext<VillageMapContextValue>(
  {} as VillageMapContextValue,
);
