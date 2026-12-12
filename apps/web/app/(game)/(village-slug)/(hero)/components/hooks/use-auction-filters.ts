import type { HeroItemSlot } from '@pillage-first/types/models/hero-item';
import { useFilters } from 'app/hooks/use-filters';

export const ALL_AUCTION_FILTER_SLOTS: HeroItemSlot[] = [
  'head',
  'torso',
  'legs',
  'boots',
  'right-hand',
  'left-hand',
  'horse',
  'consumable',
  'non-equipable',
];

export const useAuctionFilters = () => {
  const { filters, onFiltersChange, page, handlePageChange } =
    useFilters<HeroItemSlot>({
      paramName: 'slot',
      defaultFilters: ALL_AUCTION_FILTER_SLOTS,
    });

  return {
    auctionFilters: filters,
    onAuctionFiltersChange: onFiltersChange,
    page,
    handlePageChange,
  };
};
