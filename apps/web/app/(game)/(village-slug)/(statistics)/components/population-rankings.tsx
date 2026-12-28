import { clsx } from 'clsx';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSearch, LuX } from 'react-icons/lu';
import { Link, useSearchParams } from 'react-router';
import {
  type Faction,
  factionSchema,
} from '@pillage-first/types/models/faction';
import { type Tribe, tribeSchema } from '@pillage-first/types/models/tribe';
import { usePlayerRankings } from 'app/(game)/(village-slug)/(statistics)/components/hooks/use-player-rankings';
import {
  OverflowContainer,
  Section,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useMe } from 'app/(game)/(village-slug)/hooks/use-me';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Pagination } from 'app/components/ui/pagination';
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
import { useIntl } from 'app/hooks/use-intl';

// TODO: Consider whether this should be customizable through preferences
const RESULTS_PER_PAGE = 20;

const filterTribes = tribeSchema.exclude(['nature', 'spartans']).options;

export const PopulationRankings = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { player } = useMe();
  const { rankedPlayers } = usePlayerRankings();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState('');
  const [tribeFilter, setTribeFilter] = useState<'all' | Tribe>('all');
  const [factionFilter, setFactionFilter] = useState<'all' | Faction>('all');

  const indexedPlayers = useMemo(
    () => rankedPlayers.map((entry, index) => ({ ...entry, rank: index + 1 })),
    [rankedPlayers],
  );

  const currentPlayerEntry = useMemo(
    () => indexedPlayers.find(({ id }) => id === player.id) ?? null,
    [indexedPlayers, player.id],
  );

  const myPage = currentPlayerEntry
    ? Math.floor((currentPlayerEntry.rank - 1) / RESULTS_PER_PAGE) + 1
    : 1;

  const rawPageParam = Number.parseInt(searchParams.get('page') ?? '', 10);
  const urlPage =
    Number.isFinite(rawPageParam) && rawPageParam >= 1 ? rawPageParam : myPage;

  const setUrlPage = (newPage: number | ((prev: number) => number)) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const current = Number.parseInt(prev.get('page') ?? '', 10);
        const basePage =
          Number.isFinite(current) && current >= 1 ? current : myPage;
        const resolved =
          typeof newPage === 'function' ? newPage(basePage) : newPage;
        next.set('page', String(Math.max(1, resolved)));
        return next;
      },
      { replace: true },
    );
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasActiveFilters =
    normalizedQuery.length > 0 ||
    tribeFilter !== 'all' ||
    factionFilter !== 'all';

  const filteredPlayers = useMemo(() => {
    if (!hasActiveFilters) {
      return indexedPlayers;
    }

    return indexedPlayers.filter((entry) => {
      if (
        normalizedQuery.length > 0 &&
        !entry.name.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }

      if (tribeFilter !== 'all' && entry.tribe !== tribeFilter) {
        return false;
      }

      if (factionFilter !== 'all' && entry.faction !== factionFilter) {
        return false;
      }

      return true;
    });
  }, [
    indexedPlayers,
    hasActiveFilters,
    normalizedQuery,
    tribeFilter,
    factionFilter,
  ]);

  const pagination = usePagination(filteredPlayers, RESULTS_PER_PAGE, urlPage);
  const { currentPageItems } = pagination;

  const clearFilters = () => {
    setSearchQuery('');
    setTribeFilter('all');
    setFactionFilter('all');
    setUrlPage(1);
  };

  const jumpToMyRank = () => {
    if (!currentPlayerEntry) {
      return;
    }

    setSearchQuery('');
    setTribeFilter('all');
    setFactionFilter('all');
    setUrlPage(myPage);
  };

  return (
    <Section>
      <SectionHeader
        title={
          <div className="flex flex-wrap items-center gap-2">
            <Text as="h2">{t('Population rankings')}</Text>
            {currentPlayerEntry && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs tabular-nums"
                onClick={jumpToMyRank}
              >
                {t('Your rank: #{{rank}}', {
                  rank: formatNumber(currentPlayerEntry.rank),
                })}
              </Button>
            )}
          </div>
        }
      >
        <InformationPopover ariaLabel={t('Population rankings')}>
          <Text>
            {t(
              'A paginated list of players sorted by total population of all their villages.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1 sm:max-w-xs">
          <LuSearch
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label={t('Search players')}
            className="h-8 pl-8 pr-8"
            placeholder={t('Search players...')}
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.currentTarget.value);
              setUrlPage(1);
            }}
          />
          {searchQuery.length > 0 && (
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
        <Select<'all' | Tribe>
          value={tribeFilter}
          onValueChange={(value) => {
            setTribeFilter(value);
            setUrlPage(1);
          }}
        >
          <SelectTrigger
            aria-label={t('Filter by tribe')}
            size="sm"
            className="w-36"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('All tribes')}</SelectItem>
            {filterTribes.map((tribe) => (
              <SelectItem
                key={tribe}
                value={tribe}
              >
                {t(`TRIBES.${tribe.toUpperCase()}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select<'all' | Faction>
          value={factionFilter}
          onValueChange={(value) => {
            setFactionFilter(value);
            setUrlPage(1);
          }}
        >
          <SelectTrigger
            aria-label={t('Filter by faction')}
            size="sm"
            className="w-36"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('All factions')}</SelectItem>
            {factionSchema.options.map((faction) => (
              <SelectItem
                key={faction}
                value={faction}
              >
                {t(`FACTIONS.${faction.toUpperCase()}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
          >
            {t('Clear filters')}
          </Button>
        )}
      </div>

      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="w-10 px-2 text-left">
                #
              </TableHeaderCell>
              <TableHeaderCell className="px-2 text-left">
                {t('Player')}
              </TableHeaderCell>
              <TableHeaderCell className="px-2 text-left">
                {t('Tribe')}
              </TableHeaderCell>
              <TableHeaderCell className="hidden px-2 text-left whitespace-nowrap sm:table-cell">
                {t('Faction')}
              </TableHeaderCell>
              <TableHeaderCell className="w-14 px-2 text-right">
                {t('Villages')}
              </TableHeaderCell>
              <TableHeaderCell className="w-18 px-2 text-right">
                {t('Population')}
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {currentPageItems.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={6}
                  className="py-6 text-center text-muted-foreground"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span>{t('No players match your search.')}</span>
                    {hasActiveFilters && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={clearFilters}
                      >
                        {t('Clear filters')}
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
                  slug,
                  tribe,
                  faction,
                  villageCount,
                  totalPopulation,
                }) => (
                  <TableRow
                    key={id}
                    className={clsx(
                      id === player.id && 'bg-primary/10 hover:bg-primary/15',
                    )}
                  >
                    <TableCell className="px-2 text-left font-medium text-muted-foreground whitespace-nowrap tabular-nums">
                      {formatNumber(rank)}.
                    </TableCell>
                    <TableCell className="px-2 text-left">
                      <Link
                        className="font-medium text-link hover:underline"
                        to={`../players/${slug}`}
                      >
                        {name}
                      </Link>
                    </TableCell>
                    <TableCell className="px-2 text-left">
                      <div className="flex flex-col">
                        <span>{t(`TRIBES.${tribe.toUpperCase()}`)}</span>
                        <span className="text-2xs text-muted-foreground sm:hidden">
                          {t(`FACTIONS.${faction.toUpperCase()}`)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden px-2 text-left text-muted-foreground whitespace-nowrap sm:table-cell">
                      {t(`FACTIONS.${faction.toUpperCase()}`)}
                    </TableCell>
                    <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                      {formatNumber(villageCount)}
                    </TableCell>
                    <TableCell className="px-2 text-right font-medium whitespace-nowrap tabular-nums">
                      {formatNumber(totalPopulation)}
                    </TableCell>
                  </TableRow>
                ),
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
