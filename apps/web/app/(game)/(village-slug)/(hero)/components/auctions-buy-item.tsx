import { clsx } from 'clsx';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { silverItem } from '@pillage-first/game-assets/items';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { formatNumber } from '@pillage-first/utils/format';
import { AuctionFilters } from 'app/(game)/(village-slug)/(hero)/components/auction-filters';
import { useAuctionFilters } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-auction-filters';
import { useHeroAuctionBuyListings } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-hero-auctions';
import { ItemTooltip } from 'app/(game)/(village-slug)/(hero)/components/item-tooltip';
import {
  getAuctionWearableOwnershipStatus,
  isAuctionItemVisible,
} from 'app/(game)/(village-slug)/(hero)/components/utils/auction-items';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useHeroInventory } from 'app/(game)/(village-slug)/hooks/use-hero-inventory';
import { useHeroLoadout } from 'app/(game)/(village-slug)/hooks/use-hero-loadout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Checkbox } from 'app/components/ui/checkbox';
import { Label } from 'app/components/ui/label';
import { Pagination } from 'app/components/ui/pagination';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

// t('owned')
// t('better-owned')
// t('equipped')
// t('better-equipped')

type BuySortOption = 'default' | 'price-asc' | 'price-desc' | 'expiring-soon';

export const AuctionsBuyItem = () => {
  const { t } = useTranslation();

  const { page, handlePageChange, ...auctionFilters } = useAuctionFilters();
  const { buyListings, buyListing, isBuyingListing } =
    useHeroAuctionBuyListings();
  const { heroInventory } = useHeroInventory();
  const { heroLoadout } = useHeroLoadout();

  const [sortBy, setSortBy] = useState<BuySortOption>('default');
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [hideOwned, setHideOwned] = useState(false);

  const silverAmount =
    heroInventory.find(({ id }) => id === silverItem.id)?.amount ?? 0;

  const filteredListings = useMemo(() => {
    const filtered = buyListings.filter((listing) => {
      if (
        !isAuctionItemVisible(listing.itemId, auctionFilters.auctionFilters)
      ) {
        return false;
      }

      if (affordableOnly && listing.price > silverAmount) {
        return false;
      }

      if (hideOwned) {
        const ownershipStatus = getAuctionWearableOwnershipStatus(
          listing.itemId,
          heroInventory,
          heroLoadout,
        );

        if (ownershipStatus !== null) {
          return false;
        }
      }

      return true;
    });

    if (sortBy === 'default') {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'expiring-soon':
          return a.expiresAt - b.expiresAt;
        default:
          return 0;
      }
    });
  }, [
    buyListings,
    auctionFilters.auctionFilters,
    affordableOnly,
    hideOwned,
    silverAmount,
    heroInventory,
    heroLoadout,
    sortBy,
  ]);

  const pagination = usePagination(filteredListings, 20, page);

  return (
    <Section>
      <SectionContent>
        <InformationPopover ariaLabel={t('Buy items')}>
          <Text>
            {t(
              'Browse and bid on hero items using silver. Find equipment or consumables that fit your needs.',
            )}
          </Text>
        </InformationPopover>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pr-12">
          <Text as="h2">{t('Buy items')}</Text>
          <span className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
            {t('Silver')}: {formatNumber(silverAmount)}
          </span>
        </div>
      </SectionContent>
      <SectionContent>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <AuctionFilters {...auctionFilters} />
          <Select<BuySortOption>
            value={sortBy}
            onValueChange={(value) => {
              setSortBy(value);
              handlePageChange(1);
            }}
          >
            <SelectTrigger
              aria-label={t('Sort listings')}
              size="sm"
              className="w-44"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">{t('Sort: Default')}</SelectItem>
              <SelectItem value="price-asc">
                {t('Price: Low to high')}
              </SelectItem>
              <SelectItem value="price-desc">
                {t('Price: High to low')}
              </SelectItem>
              <SelectItem value="expiring-soon">
                {t('Expiring soon')}
              </SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Checkbox
              id="auctions-affordable-only"
              checked={affordableOnly}
              onCheckedChange={(checked) => {
                setAffordableOnly(checked);
                handlePageChange(1);
              }}
            />
            <Label
              htmlFor="auctions-affordable-only"
              className="cursor-pointer text-sm font-normal"
            >
              {t('Affordable only')}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="auctions-hide-owned"
              checked={hideOwned}
              onCheckedChange={(checked) => {
                setHideOwned(checked);
                handlePageChange(1);
              }}
            />
            <Label
              htmlFor="auctions-hide-owned"
              className="cursor-pointer text-sm font-normal"
            >
              {t('Hide owned')}
            </Label>
          </div>
        </div>
      </SectionContent>
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="text-left">
                {t('Item')}
              </TableHeaderCell>
              <TableHeaderCell
                className="w-12 px-2 text-right"
                title={t('Amount')}
              >
                {t('Qty')}
              </TableHeaderCell>
              <TableHeaderCell className="w-16 px-2 text-right">
                {t('Price')}
              </TableHeaderCell>
              <TableHeaderCell
                className="hidden w-20 text-right sm:table-cell"
                title={t('Expires in')}
              >
                {t('Expires')}
              </TableHeaderCell>
              <TableHeaderCell className="w-16 text-right">
                {t('Action')}
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.currentPageItems.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={5}
                  className="py-6 text-center text-muted-foreground"
                >
                  {t('No auction listings match your filters')}
                </TableCell>
              </TableRow>
            ) : (
              pagination.currentPageItems.map((listing) => {
                const item = getItemDefinition(listing.itemId);
                const itemName = t(`ITEMS.${item.name}.NAME`);
                const canAffordListing = silverAmount >= listing.price;
                const ownershipStatus = getAuctionWearableOwnershipStatus(
                  listing.itemId,
                  heroInventory,
                  heroLoadout,
                );

                return (
                  <TableRow key={listing.id}>
                    <TableCell className="text-left">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ItemTooltip
                            item={item}
                            className="items-start! text-left underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
                          >
                            <span>{itemName}</span>
                          </ItemTooltip>
                          {ownershipStatus && (
                            <Badge
                              variant={
                                ownershipStatus.includes('equipped')
                                  ? 'successive'
                                  : 'secondary'
                              }
                            >
                              {t(ownershipStatus)}
                            </Badge>
                          )}
                        </div>
                        <span className="text-2xs leading-tight text-muted-foreground sm:hidden">
                          <Countdown endsAt={listing.expiresAt} />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                      {formatNumber(listing.amount)}
                    </TableCell>
                    <TableCell
                      className={clsx(
                        'px-2 text-right font-medium whitespace-nowrap tabular-nums',
                        !canAffordListing && 'text-muted-foreground',
                      )}
                    >
                      {formatNumber(listing.price)}
                    </TableCell>
                    <TableCell className="hidden text-right text-xs text-muted-foreground whitespace-nowrap sm:table-cell">
                      <Countdown endsAt={listing.expiresAt} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {!canAffordListing ? (
                        <span
                          className="inline-block"
                          data-tooltip-content={t('Not enough silver')}
                          data-tooltip-id="general-tooltip"
                        >
                          <Button
                            size="sm"
                            disabled
                          >
                            {t('Buy')}
                          </Button>
                        </span>
                      ) : (
                        <Popover>
                          <PopoverTrigger
                            render={
                              <Button
                                size="sm"
                                disabled={isBuyingListing}
                              >
                                {t('Buy')}
                              </Button>
                            }
                          />
                          <PopoverContent
                            align="end"
                            className="w-64 p-3 text-left"
                          >
                            <div className="flex flex-col gap-2.5">
                              <Text className="text-sm font-medium">
                                {t('Confirm purchase')}
                              </Text>
                              <Text className="text-xs text-muted-foreground whitespace-normal">
                                {t(
                                  'Buy {{amount}}x {{item}} for {{price}} silver?',
                                  {
                                    amount: formatNumber(listing.amount),
                                    item: itemName,
                                    price: formatNumber(listing.price),
                                  },
                                )}
                              </Text>
                              <div className="flex justify-end gap-2">
                                <PopoverClose
                                  render={
                                    <Button
                                      size="sm"
                                      variant="outline"
                                    >
                                      {t('Cancel')}
                                    </Button>
                                  }
                                />
                                <PopoverClose
                                  render={
                                    <Button
                                      size="sm"
                                      disabled={isBuyingListing}
                                      onClick={() => {
                                        buyListing(listing.id);
                                      }}
                                    >
                                      {t('Confirm')}
                                    </Button>
                                  }
                                />
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
      {filteredListings.length > 20 && (
        <div className="flex w-full justify-end">
          <Pagination
            {...pagination}
            setPage={handlePageChange}
          />
        </div>
      )}
    </Section>
  );
};
