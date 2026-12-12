import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { silverItem } from '@pillage-first/game-assets/items';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { formatNumber } from '@pillage-first/utils/format';
import { AuctionFilters } from 'app/(game)/(village-slug)/(hero)/components/auction-filters';
import { useAuctionFilters } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-auction-filters';
import { useHeroAuctionSellListings } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-hero-auctions';
import { ItemTooltip } from 'app/(game)/(village-slug)/(hero)/components/item-tooltip';
import {
  isAuctionItemVisible,
  isAuctionSellableItem,
} from 'app/(game)/(village-slug)/(hero)/components/utils/auction-items';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useHeroInventory } from 'app/(game)/(village-slug)/hooks/use-hero-inventory';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Pagination } from 'app/components/ui/pagination';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Slider } from 'app/components/ui/slider';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

const getEstimatedPriceRange = (
  basePrice: number,
  amount: number,
  priceModifier: number,
) => {
  return {
    minimum: Math.max(1, Math.round(basePrice * amount * priceModifier * 0.9)),
    maximum: Math.max(1, Math.round(basePrice * amount * priceModifier * 1.1)),
  };
};

export const AuctionsSellItem = () => {
  const { t } = useTranslation();
  const { page, handlePageChange, ...auctionFilters } = useAuctionFilters();
  const { heroInventory } = useHeroInventory();
  const { sellListings, sellItem, isSellingItem } =
    useHeroAuctionSellListings();
  const [sellAmounts, setSellAmounts] = useState<Record<number, number>>({});

  const silverAmount =
    heroInventory.find(({ id }) => id === silverItem.id)?.amount ?? 0;

  const filteredInventory = useMemo(() => {
    return heroInventory.filter(({ id }) => {
      return (
        isAuctionSellableItem(id) &&
        isAuctionItemVisible(id, auctionFilters.auctionFilters)
      );
    });
  }, [heroInventory, auctionFilters.auctionFilters]);

  const pagination = usePagination(filteredInventory, 20, page);

  return (
    <Section>
      <SectionContent>
        <InformationPopover ariaLabel={t('Sell items')}>
          <Text>
            {t(
              'Sell hero items immediately for quick silver, or list them on auction for a better return after 24 hours.',
            )}
          </Text>
        </InformationPopover>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pr-12">
          <Text as="h2">{t('Sell items')}</Text>
          <span className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
            {t('Silver')}: {formatNumber(silverAmount)}
          </span>
        </div>
      </SectionContent>
      <SectionContent>
        <AuctionFilters {...auctionFilters} />
      </SectionContent>
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="text-left">
                {t('Item')}
              </TableHeaderCell>
              <TableHeaderCell className="text-left">
                {t('Sell amount')}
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
                  colSpan={3}
                  className="py-6 text-center text-muted-foreground"
                >
                  {t('No inventory items match your filters')}
                </TableCell>
              </TableRow>
            ) : (
              pagination.currentPageItems.map((inventoryItem) => {
                const item = getItemDefinition(inventoryItem.id);
                const defaultAmount = inventoryItem.amount === 1 ? 1 : 0;
                const amount = Math.min(
                  inventoryItem.amount,
                  sellAmounts[inventoryItem.id] ?? defaultAmount,
                );
                const setAmount = (value: number) => {
                  const nextAmount = Math.min(
                    inventoryItem.amount,
                    Math.max(0, Number.isFinite(value) ? Math.trunc(value) : 0),
                  );

                  setSellAmounts((previousAmounts) => ({
                    ...previousAmounts,
                    [inventoryItem.id]: nextAmount,
                  }));
                };
                const instantPrice = getEstimatedPriceRange(
                  item.basePrice!,
                  amount,
                  0.2,
                );
                const auctionPrice = getEstimatedPriceRange(
                  item.basePrice!,
                  amount,
                  0.4,
                );

                return (
                  <TableRow key={inventoryItem.id}>
                    <TableCell className="text-left">
                      <ItemTooltip
                        item={item}
                        className="items-start! text-left underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
                      >
                        {t(`ITEMS.${item.name}.NAME`)}
                      </ItemTooltip>
                    </TableCell>
                    <TableCell className="text-left">
                      <div className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2">
                        <div className="hidden min-w-12 flex-1 sm:block">
                          <Slider
                            aria-label={t('Sell amount')}
                            min={0}
                            max={inventoryItem.amount}
                            value={[amount]}
                            onValueChange={([value]) => setAmount(value)}
                          />
                        </div>
                        <div className="w-14 shrink-0 sm:w-16">
                          <Input
                            aria-label={t('Sell amount')}
                            className="h-8 px-1.5 text-center tabular-nums"
                            type="number"
                            min={0}
                            max={inventoryItem.amount}
                            value={amount}
                            hideSpinner
                            onChange={(event) => {
                              setAmount(Number(event.currentTarget.value));
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={t('Select maximum ({{count}})', {
                            count: inventoryItem.amount,
                          })}
                          className="px-1.5 text-xs tabular-nums"
                          onClick={() => setAmount(inventoryItem.amount)}
                        >
                          ({formatNumber(inventoryItem.amount)})
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Popover>
                        <PopoverTrigger
                          render={
                            <Button
                              size="sm"
                              disabled={isSellingItem || amount === 0}
                            >
                              {t('Sell')}
                            </Button>
                          }
                        />
                        <PopoverContent
                          align="end"
                          className="w-60 rounded-lg p-2.5 shadow-xl"
                        >
                          <div className="flex flex-col gap-2">
                            <PopoverClose
                              render={
                                <Button
                                  className="h-auto flex-col items-start gap-0.5 py-2 text-left"
                                  disabled={isSellingItem || amount === 0}
                                  onClick={() => {
                                    sellItem({
                                      itemId: inventoryItem.id,
                                      amount,
                                      mode: 'auction',
                                    });
                                  }}
                                >
                                  <span className="font-semibold">
                                    {t('Auction (24h)')}
                                  </span>
                                  <span className="text-xs font-normal opacity-90 tabular-nums">
                                    {formatNumber(auctionPrice.minimum)}–
                                    {formatNumber(auctionPrice.maximum)}{' '}
                                    {t('silver')}
                                  </span>
                                </Button>
                              }
                            />
                            <PopoverClose
                              render={
                                <Button
                                  variant="outline"
                                  className="h-auto flex-col items-start gap-0.5 py-2 text-left"
                                  disabled={isSellingItem || amount === 0}
                                  onClick={() => {
                                    sellItem({
                                      itemId: inventoryItem.id,
                                      amount,
                                      mode: 'instant',
                                    });
                                  }}
                                >
                                  <span className="font-semibold">
                                    {t('Instant (now)')}
                                  </span>
                                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                                    {formatNumber(instantPrice.minimum)}–
                                    {formatNumber(instantPrice.maximum)}{' '}
                                    {t('silver')}
                                  </span>
                                </Button>
                              }
                            />
                          </div>
                        </PopoverContent>
                      </Popover>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
      {filteredInventory.length > 20 && (
        <div className="flex w-full justify-end">
          <Pagination
            {...pagination}
            setPage={handlePageChange}
          />
        </div>
      )}
      <SectionContent>
        <div className="inline-flex items-center gap-2">
          <Text as="h3">{t('Pending sales')}</Text>
          {sellListings.length > 0 && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {formatNumber(sellListings.length)}
            </span>
          )}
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
                className="w-14 text-right"
                title={t('Amount')}
              >
                {t('Qty')}
              </TableHeaderCell>
              <TableHeaderCell className="w-18 text-right">
                {t('Price')}
              </TableHeaderCell>
              <TableHeaderCell className="w-22 text-right">
                {t('Sells in')}
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sellListings.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={4}
                  className="py-6 text-center text-muted-foreground"
                >
                  {t('No items are currently being sold')}
                </TableCell>
              </TableRow>
            ) : (
              sellListings.map((listing) => {
                const item = getItemDefinition(listing.itemId);

                return (
                  <TableRow key={listing.id}>
                    <TableCell className="text-left">
                      <ItemTooltip
                        item={item}
                        className="items-start! text-left underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
                      >
                        {t(`ITEMS.${item.name}.NAME`)}
                      </ItemTooltip>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {formatNumber(listing.amount)}
                    </TableCell>
                    <TableCell className="text-right font-medium whitespace-nowrap">
                      {formatNumber(listing.price)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                      <Countdown endsAt={listing.sellsAt} />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
    </Section>
  );
};
