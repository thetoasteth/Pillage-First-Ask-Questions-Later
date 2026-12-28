import { clsx } from 'clsx';
import { use, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { AuctionPrice } from 'app/(game)/(village-slug)/(hero)/components/auction-price';
import { useHeroAuctionHistory } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-hero-auction-history';
import { ItemTooltip } from 'app/(game)/(village-slug)/(hero)/components/item-tooltip';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import {
  formatCompactTimestamp,
  formatFullTimestamp,
} from 'app/(game)/(village-slug)/utils/format-compact-timestamp';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';
import { CookieContext } from 'app/providers/cookie-context';

type TradeHistoryFilter = 'all' | 'buy' | 'sell';

export const AuctionsTradeHistory = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { locale } = use(CookieContext);
  const { auctionHistory } = useHeroAuctionHistory();
  const [filter, setFilter] = useState<TradeHistoryFilter>('all');

  const filteredHistory = useMemo(() => {
    if (filter === 'all') {
      return auctionHistory;
    }

    return auctionHistory.filter((entry) => entry.type === filter);
  }, [auctionHistory, filter]);

  const pagination = usePagination(filteredHistory, 20);

  return (
    <Section>
      <SectionContent>
        <SectionHeader
          title={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <Text as="h2">{t('Trade history')}</Text>
                {filteredHistory.length > 0 && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    {formatNumber(filteredHistory.length)}
                  </span>
                )}
              </div>
              {auctionHistory.length > 0 && (
                <fieldset
                  aria-label={t('Filter trade history')}
                  className="m-0 inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 p-0.5"
                >
                  {(
                    [
                      { value: 'all', label: t('All') },
                      { value: 'buy', label: t('Buy') },
                      { value: 'sell', label: t('Sell') },
                    ] as const
                  ).map((option) => (
                    <Button
                      key={option.value}
                      type="button"
                      size="sm"
                      variant={filter === option.value ? 'default' : 'ghost'}
                      className="h-7 px-2.5 text-xs"
                      aria-pressed={filter === option.value}
                      onClick={() => {
                        setFilter(option.value);
                        pagination.setPage(1);
                      }}
                    >
                      {option.label}
                    </Button>
                  ))}
                </fieldset>
              )}
            </div>
          }
        >
          <InformationPopover ariaLabel={t('Trade history')}>
            <Text>
              {t(
                "Review your recent auctions — see what you've bought, sold, and how much silver was exchanged.",
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="w-14 text-left">
                {t('Type')}
              </TableHeaderCell>
              <TableHeaderCell className="text-left">
                {t('Item')}
              </TableHeaderCell>
              <TableHeaderCell
                className="w-12 px-2 text-right"
                title={t('Amount')}
              >
                {t('Qty')}
              </TableHeaderCell>
              <TableHeaderCell className="w-18 px-2 text-right">
                {t('Price')}
              </TableHeaderCell>
              <TableHeaderCell
                className="hidden w-18 text-right sm:table-cell"
                title={t('Completed at')}
              >
                {t('Date')}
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
                  {auctionHistory.length === 0
                    ? t('No auction trades completed yet')
                    : t('No matching auction trades')}
                </TableCell>
              </TableRow>
            ) : (
              pagination.currentPageItems.map((historyEntry) => {
                const item = getItemDefinition(historyEntry.itemId);
                const compactTimestamp = formatCompactTimestamp(
                  historyEntry.completedAt,
                  locale,
                );
                const fullTimestamp = formatFullTimestamp(
                  historyEntry.completedAt,
                  locale,
                );
                const isBuy = historyEntry.type === 'buy';

                return (
                  <TableRow key={historyEntry.id}>
                    <TableCell className="text-left whitespace-nowrap">
                      <Badge variant={isBuy ? 'secondary' : 'outline'}>
                        {isBuy ? t('Buy') : t('Sell')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-left">
                      <div className="flex flex-col gap-0.5">
                        <ItemTooltip
                          item={item}
                          className="items-start! text-left underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
                        >
                          {t(`ITEMS.${item.name}.NAME`)}
                        </ItemTooltip>
                        <span className="text-2xs leading-tight text-muted-foreground tabular-nums sm:hidden">
                          {compactTimestamp}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                      {formatNumber(historyEntry.amount)}
                    </TableCell>
                    <TableCell
                      className={clsx(
                        'px-2 text-right font-medium whitespace-nowrap tabular-nums',
                        isBuy
                          ? 'text-destructive'
                          : 'text-emerald-700 dark:text-emerald-400',
                      )}
                    >
                      <span className="inline-flex items-center justify-end gap-0.5">
                        <span>{isBuy ? '−' : '+'}</span>
                        <AuctionPrice price={historyEntry.price} />
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-right text-xs text-muted-foreground whitespace-nowrap sm:table-cell">
                      <span
                        data-tooltip-content={fullTimestamp}
                        data-tooltip-id="general-tooltip"
                      >
                        {compactTimestamp}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
      {filteredHistory.length > 20 && (
        <div className="flex w-full justify-end">
          <Pagination {...pagination} />
        </div>
      )}
    </Section>
  );
};
