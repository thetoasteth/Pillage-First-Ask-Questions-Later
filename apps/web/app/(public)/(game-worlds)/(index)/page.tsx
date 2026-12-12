import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { FaSortAlphaDown } from 'react-icons/fa';
import { LuLaptop } from 'react-icons/lu';
import { Link, useLocation } from 'react-router';
import { env } from '@pillage-first/utils/env';
import { BrowserWorldMigrationBanner } from 'app/(public)/(game-worlds)/(index)/components/browser-world-migration-banner';
import {
  type GameWorldFilterSelection,
  GameWorldFilters,
} from 'app/(public)/(game-worlds)/(index)/components/game-world-filters';
import { ServerCard } from 'app/(public)/(game-worlds)/(index)/components/server-card';
import { useGameWorldListing } from 'app/(public)/(game-worlds)/hooks/use-game-world-listing';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from 'app/components/ui/breadcrumb';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { Skeleton } from 'app/components/ui/skeleton';
import {
  getPocketPlayModePreference,
  isBrowserLocalPlaySupported,
  type PocketPlayModePreference,
  setPocketPlayModePreference,
  subscribePocketPlayModePreference,
} from 'app/utils/pocket-sync';

type SortOrder =
  | 'lastOpenedDesc'
  | 'lastOpenedAsc'
  | 'createdDesc'
  | 'createdAsc'
  | 'name';

const compareWorlds = (
  first: GameWorldListingEntry,
  second: GameWorldListingEntry,
  sortOrder: SortOrder,
) => {
  if (sortOrder !== 'name') {
    const sortByCreation =
      sortOrder === 'createdAsc' || sortOrder === 'createdDesc';
    const timestamp = sortByCreation ? 'createdAt' : 'lastOpenedAt';
    const firstTime = first[timestamp];
    const secondTime = second[timestamp];

    if (firstTime !== secondTime) {
      if (firstTime === undefined) {
        return 1;
      }
      if (secondTime === undefined) {
        return -1;
      }
      const ascending =
        sortOrder === 'createdAsc' || sortOrder === 'lastOpenedAsc';
      return ascending ? firstTime - secondTime : secondTime - firstTime;
    }
  }

  return first.name.localeCompare(second.name, undefined, {
    sensitivity: 'base',
  });
};

const matchesFilter = (selected: string[], value: string | number) =>
  selected.length === 0 || selected.includes(String(value));

const MyGameWorldsPage = () => {
  const { t } = useTranslation('public');
  const { pathname } = useLocation();
  const { gameWorldListing, isGameWorldListingLoading } = useGameWorldListing();
  const [sortOrder, setSortOrder] = useState<SortOrder>('lastOpenedDesc');
  const playModePreference = useSyncExternalStore(
    subscribePocketPlayModePreference,
    getPocketPlayModePreference,
    () => 'auto' as PocketPlayModePreference,
  );
  const isLocalPlaySupported = isBrowserLocalPlaySupported();
  const [filters, setFilters] = useState<GameWorldFilterSelection>({
    mapSize: [],
    speed: [],
    tribe: [],
  });

  const visibleWorlds = gameWorldListing
    .filter(
      (world) =>
        matchesFilter(filters.mapSize, world.configuration.mapSize) &&
        matchesFilter(filters.speed, world.configuration.speed) &&
        matchesFilter(filters.tribe, world.playerConfiguration.tribe),
    )
    .toSorted((first, second) => compareWorlds(first, second, sortOrder));

  const title = t('{{title}} | Pillage First!', { title: 'Game worlds' });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="View, create, import, manage and continue playing your Pillage First! game worlds."
        pathname={pathname}
      />
      <div className="flex flex-col gap-4 max-w-3xl px-2 lg:px-0 mx-auto">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">{t('Home')}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>{t('Game worlds')}</BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <main className="flex flex-col gap-4">
          <Text
            as="h1"
            className="text-3xl font-medium leading-tight lg:text-5xl"
          >
            {t('Your game worlds')}
          </Text>
          <Text>
            {env.SERVER_WORLD_STORAGE
              ? 'Your game worlds are stored in your Pocket server volume (/data). On high-latency connections, Auto mode runs the engine locally in your browser for instant clicks and syncs snapshots back to your Pocket every 2 minutes.'
              : 'Your current game worlds are listed below. To prevent data corruptions, each game world may only be opened in a single browser window or tab simultaneously.'}
          </Text>

          <BrowserWorldMigrationBanner
            serverWorlds={gameWorldListing}
            isServerWorldsLoading={isGameWorldListingLoading}
          />

          {gameWorldListing.length > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {env.SERVER_WORLD_STORAGE && (
                <Select<PocketPlayModePreference>
                  value={playModePreference}
                  onValueChange={(value) => {
                    if (value === 'local' && !isLocalPlaySupported) {
                      return;
                    }
                    setPocketPlayModePreference(value);
                  }}
                >
                  <SelectTrigger
                    aria-label="Play mode"
                    size="sm"
                  >
                    <LuLaptop aria-hidden="true" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">
                      Play: Auto (local if remote)
                    </SelectItem>
                    <SelectItem
                      value="local"
                      disabled={!isLocalPlaySupported}
                    >
                      Play: This device (sync every 2m)
                    </SelectItem>
                    <SelectItem value="server">
                      Play: Pocket server (live)
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
              <Select<SortOrder>
                value={sortOrder}
                onValueChange={setSortOrder}
              >
                <SelectTrigger
                  aria-label="Sort by"
                  size="sm"
                >
                  <FaSortAlphaDown aria-hidden="true" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lastOpenedDesc">Last opened ↓</SelectItem>
                  <SelectItem value="lastOpenedAsc">Last opened ↑</SelectItem>
                  <SelectItem value="createdDesc">Created ↓</SelectItem>
                  <SelectItem value="createdAsc">Created ↑</SelectItem>
                  <SelectItem value="name">A–Z</SelectItem>
                </SelectContent>
              </Select>
              <GameWorldFilters
                filters={filters}
                onChange={setFilters}
              />
            </div>
          )}

          <div className="flex flex-col gap-3">
            {isGameWorldListingLoading && (
              <>
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
                  <Skeleton className="h-6 w-48" />
                  <div className="flex gap-2">
                    <Skeleton className="h-5 w-12" />
                    <Skeleton className="h-5 w-16" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                  <Skeleton className="h-4 w-64" />
                  <Skeleton className="h-9 w-20" />
                </div>
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
                  <Skeleton className="h-6 w-40" />
                  <div className="flex gap-2">
                    <Skeleton className="h-5 w-12" />
                    <Skeleton className="h-5 w-16" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                  <Skeleton className="h-4 w-56" />
                  <Skeleton className="h-9 w-20" />
                </div>
              </>
            )}
            {visibleWorlds.map((server) => (
              <ServerCard
                key={server.id}
                server={server}
              />
            ))}
            {gameWorldListing.length > 0 && visibleWorlds.length === 0 && (
              <Alert variant="info">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>No game worlds match your filters.</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setFilters({
                        mapSize: [],
                        speed: [],
                        tribe: [],
                      })
                    }
                  >
                    Reset filters
                  </Button>
                </div>
              </Alert>
            )}
            {!isGameWorldListingLoading && gameWorldListing.length === 0 && (
              <Alert variant="info">
                You don't have any existing game worlds. You may create your
                first one by clicking on the button below.
              </Alert>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Text>Want to create or import an existing game state?</Text>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/game-worlds/create"
                className={buttonVariants()}
              >
                Create a new game world
              </Link>
              <Link
                to="/game-worlds/import"
                className={buttonVariants({ variant: 'outline' })}
              >
                Import existing game state
              </Link>
            </div>
          </div>
        </main>
      </div>
    </PageContents>
  );
};

export default MyGameWorldsPage;
