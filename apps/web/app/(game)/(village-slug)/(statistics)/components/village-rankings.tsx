import { clsx } from 'clsx';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSearch, LuX } from 'react-icons/lu';
import { Link, useSearchParams } from 'react-router';
import { useVillageRankings } from 'app/(game)/(village-slug)/(statistics)/components/hooks/use-village-rankings';
import {
  OverflowContainer,
  Section,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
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

// TODO: Consider whether this should be customizable through preferences
const RESULTS_PER_PAGE = 20;

export const VillageRankings = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { rankedVillages } = useVillageRankings();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');

  const indexedVillages = useMemo(
    () => rankedVillages.map((entry, index) => ({ ...entry, rank: index + 1 })),
    [rankedVillages],
  );

  const currentVillageEntry = useMemo(
    () => indexedVillages.find(({ id }) => id === currentVillage.id) ?? null,
    [indexedVillages, currentVillage.id],
  );

  const myVillagePage = currentVillageEntry
    ? Math.floor((currentVillageEntry.rank - 1) / RESULTS_PER_PAGE) + 1
    : 1;

  const rawPageParam = Number.parseInt(searchParams.get('page') ?? '', 10);
  const urlPage =
    Number.isFinite(rawPageParam) && rawPageParam >= 1
      ? rawPageParam
      : myVillagePage;

  const setUrlPage = (newPage: number | ((prev: number) => number)) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const current = Number.parseInt(prev.get('page') ?? '', 10);
        const basePage =
          Number.isFinite(current) && current >= 1 ? current : myVillagePage;
        const resolved =
          typeof newPage === 'function' ? newPage(basePage) : newPage;
        next.set('page', String(Math.max(1, resolved)));
        return next;
      },
      { replace: true },
    );
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasSearch = normalizedQuery.length > 0;

  const filteredVillages = useMemo(() => {
    if (!hasSearch) {
      return indexedVillages;
    }

    return indexedVillages.filter(
      (entry) =>
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.playerName.toLowerCase().includes(normalizedQuery),
    );
  }, [indexedVillages, hasSearch, normalizedQuery]);

  const pagination = usePagination(filteredVillages, RESULTS_PER_PAGE, urlPage);
  const { currentPageItems } = pagination;

  const jumpToCurrentVillage = () => {
    if (!currentVillageEntry) {
      return;
    }

    setSearchQuery('');
    setUrlPage(myVillagePage);
  };

  return (
    <Section>
      <SectionHeader
        title={
          <div className="flex flex-wrap items-center gap-2">
            <Text as="h2">{t('Village rankings')}</Text>
            {currentVillageEntry && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs tabular-nums"
                onClick={jumpToCurrentVillage}
              >
                {t('Current village: #{{rank}}', {
                  rank: formatNumber(currentVillageEntry.rank),
                })}
              </Button>
            )}
          </div>
        }
      >
        <InformationPopover ariaLabel={t('Village rankings')}>
          <Text>{t('A paginated list of villages sorted by population.')}</Text>
        </InformationPopover>
      </SectionHeader>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <LuSearch
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label={t('Search villages or players')}
            className="h-8 pl-8 pr-8"
            placeholder={t('Search villages or players...')}
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.currentTarget.value);
              setUrlPage(1);
            }}
          />
          {hasSearch && (
            <button
              type="button"
              aria-label={t('Clear search')}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-xs p-0.5 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setSearchQuery('');
                setUrlPage(1);
              }}
            >
              <LuX className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="w-10 px-2 text-left">
                #
              </TableHeaderCell>
              <TableHeaderCell className="px-2 text-left">
                {t('Village')}
              </TableHeaderCell>
              <TableHeaderCell className="px-2 text-left">
                {t('Player')}
              </TableHeaderCell>
              <TableHeaderCell className="w-18 px-2 text-right">
                {t('Population')}
              </TableHeaderCell>
              <TableHeaderCell className="hidden w-20 px-2 text-right sm:table-cell">
                {t('Coordinates')}
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {currentPageItems.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={5}
                  className="py-6 text-center text-muted-foreground"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span>{t('No villages match your search.')}</span>
                    {hasSearch && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSearchQuery('');
                          setUrlPage(1);
                        }}
                      >
                        {t('Clear search')}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              currentPageItems.map(
                ({
                  id,
                  rank,
                  name,
                  coordinates,
                  playerName,
                  population,
                  playerSlug,
                }) => {
                  const villageUrl = `../map?x=${coordinates.x}&y=${coordinates.y}`;

                  return (
                    <TableRow
                      key={id}
                      className={clsx(
                        id === currentVillage.id &&
                          'bg-primary/10 hover:bg-primary/15',
                      )}
                    >
                      <TableCell className="px-2 text-left font-medium text-muted-foreground whitespace-nowrap tabular-nums">
                        {formatNumber(rank)}.
                      </TableCell>
                      <TableCell className="px-2 text-left">
                        <div className="flex flex-col">
                          <Link
                            className="font-medium text-link hover:underline"
                            to={villageUrl}
                          >
                            {name}
                          </Link>
                          <Link
                            className="text-2xs text-muted-foreground hover:text-foreground hover:underline sm:hidden"
                            to={villageUrl}
                          >
                            ({coordinates.x} | {coordinates.y})
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 text-left">
                        <Link
                          className="font-medium text-link hover:underline"
                          to={`../players/${playerSlug}`}
                        >
                          {playerName}
                        </Link>
                      </TableCell>
                      <TableCell className="px-2 text-right font-medium whitespace-nowrap tabular-nums">
                        {formatNumber(population)}
                      </TableCell>
                      <TableCell className="hidden px-2 text-right whitespace-nowrap sm:table-cell">
                        <Link
                          className="text-link hover:underline"
                          to={villageUrl}
                        >
                          ({coordinates.x} | {coordinates.y})
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                },
              )
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
      {pagination.pageCount > 1 && (
        <div className="flex w-full justify-end">
          <Pagination
            {...pagination}
            setPage={setUrlPage}
          />
        </div>
      )}
    </Section>
  );
};
