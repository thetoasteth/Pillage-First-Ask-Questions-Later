import { clsx } from 'clsx';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { FaSortAlphaDown } from 'react-icons/fa';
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
import {
  PillageFirstLogo,
  ValleyAttribution,
  valleyButtonClassName,
  valleyLinkClassName,
  valleyOutlineButtonClassName,
} from 'app/(public)/components/valley-brand';
import { tribeProfiles } from 'app/(public)/utils/tribe-profiles';
import { PageContents } from 'app/components/page-contents';
import { PocketsIcon } from 'app/components/pockets-brand';
import { Button } from 'app/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { Skeleton } from 'app/components/ui/skeleton';
import { useIntl } from 'app/hooks/use-intl';
import {
  getPocketPlayModePreference,
  isBrowserLocalPlaySupported,
  type PocketPlayModePreference,
  setPocketPlayModePreference,
  subscribePocketPlayModePreference,
} from 'app/utils/pocket-sync';
import { daysSince } from 'app/utils/time';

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
  const intl = useIntl();
  const stageRef = useRef<HTMLElement>(null);
  const [selectedWorldId, setSelectedWorldId] = useState<string | null>(null);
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

  const selectedWorld =
    visibleWorlds.find(({ id }) => id === selectedWorldId) ?? visibleWorlds[0];
  const hasWorlds = gameWorldListing.length > 0;
  const stageTribe =
    tribeProfiles[selectedWorld?.playerConfiguration.tribe ?? 'gauls'];

  const selectWorld = (id: string) => {
    setSelectedWorldId(id);

    // The selected world sits above the list on small screens.
    if (!window.matchMedia('(min-width: 64rem)').matches) {
      stageRef.current?.scrollIntoView({ block: 'start' });
    }
  };

  const title = t('{{title}} | Pillage First!', { title: 'Game worlds' });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="View, create, import, manage and continue playing your Pillage First! game worlds."
        pathname={pathname}
      />
      <main className="grid text-lg leading-snug lg:min-h-dvh lg:grid-cols-[440px_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-7 border-[#33463a] px-5 pt-9 pb-7 lg:border-r lg:px-8">
          <div>
            <PillageFirstLogo className="w-67.5" />
            <Link
              to="/#pockets"
              className="mt-3 inline-flex items-center gap-2.5 rounded-sm font-bold transition-colors outline-none hover:text-primary focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring"
            >
              <PocketsIcon
                tone="dark"
                className="size-4.5"
              />
              {t('Pockets Edition')}
            </Link>
          </div>

          <BrowserWorldMigrationBanner
            serverWorlds={gameWorldListing}
            isServerWorldsLoading={isGameWorldListingLoading}
          />

          <div className="flex flex-col gap-3">
            <h1 className="font-grenze text-[34px] leading-tight font-semibold">
              {t('Your game worlds')}
            </h1>

            {gameWorldListing.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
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
                    <SelectItem value="lastOpenedDesc">
                      Last opened ↓
                    </SelectItem>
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

            {isGameWorldListingLoading && (
              <div className="flex flex-col gap-2.5">
                <Skeleton className="h-24 rounded-[10px]" />
                <Skeleton className="h-24 rounded-[10px]" />
              </div>
            )}

            {visibleWorlds.length > 0 && (
              <ul className="flex flex-col gap-2.5">
                {visibleWorlds.map((world) => {
                  const tribe = tribeProfiles[world.playerConfiguration.tribe];

                  return (
                    <li key={world.id}>
                      <button
                        type="button"
                        aria-pressed={world.id === selectedWorld?.id}
                        onClick={() => selectWorld(world.id)}
                        className="group grid w-full grid-cols-[76px_minmax(0,1fr)] items-center gap-3.5 rounded-[10px] border-2 border-[#33463a] bg-card p-2 text-left transition-colors outline-none hover:border-input focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-meadow aria-pressed:text-meadow-foreground"
                      >
                        <img
                          src={tribe.mainBuildingSrc}
                          alt=""
                          width={76}
                          height={76}
                          className="size-19 object-contain"
                        />
                        <span className="min-w-0">
                          <span className="block text-xl font-bold wrap-break-word">
                            {world.name}
                          </span>
                          <span className="block text-base text-muted-foreground group-aria-pressed:text-[#3a4a3c]">
                            {tribe.name}, {world.configuration.speed}x speed
                          </span>
                          <span className="block text-base text-muted-foreground group-aria-pressed:text-[#3a4a3c]">
                            {world.lastOpenedAt
                              ? `Opened ${daysSince(world.lastOpenedAt, intl)}`
                              : 'Not opened yet'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {hasWorlds && visibleWorlds.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>No game worlds match your filters.</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setFilters({ mapSize: [], speed: [], tribe: [] })
                  }
                >
                  Reset filters
                </Button>
              </div>
            )}

            {!isGameWorldListingLoading && !hasWorlds && (
              <p className="text-muted-foreground">
                You don’t have any game worlds yet. Create your first one, or
                import a world you exported earlier.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              to="/game-worlds/create"
              className={clsx(
                hasWorlds
                  ? valleyOutlineButtonClassName
                  : valleyButtonClassName,
                'h-13 border-input px-2 text-center',
              )}
            >
              Create new world
            </Link>
            <Link
              to="/game-worlds/import"
              className={clsx(
                valleyOutlineButtonClassName,
                'h-13 border-input px-2 text-center',
              )}
            >
              Import world
            </Link>
          </div>

          {env.SERVER_WORLD_STORAGE && (
            <div>
              <p className="mb-1.5 font-bold">Play mode</p>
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
                  className="h-12! w-full rounded-lg! bg-card! text-lg!"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (local if remote)</SelectItem>
                  <SelectItem
                    value="local"
                    disabled={!isLocalPlaySupported}
                  >
                    This device (sync every 2 minutes)
                  </SelectItem>
                  <SelectItem value="server">Pocket server (live)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <footer className="mt-auto flex flex-col gap-3 pb-safe text-base text-muted-foreground">
            <nav
              aria-label="Footer"
              className="flex flex-wrap gap-x-5 gap-y-1 text-foreground"
            >
              <Link
                to="/"
                className={clsx(valleyLinkClassName, 'py-1.5')}
              >
                {t('Home')}
              </Link>
              <Link
                to="/getting-started"
                className={clsx(valleyLinkClassName, 'py-1.5')}
              >
                {t('Getting started')}
              </Link>
              <Link
                to="/frequently-asked-questions"
                className={clsx(valleyLinkClassName, 'py-1.5')}
              >
                FAQ
              </Link>
            </nav>
            <ValleyAttribution />
          </footer>
        </div>

        <section
          ref={stageRef}
          aria-label="Selected world"
          className="order-first min-w-0 lg:sticky lg:top-0 lg:order-0 lg:h-dvh lg:min-h-150"
        >
          <img
            src={stageTribe.villageSrc}
            srcSet={stageTribe.villageSrcSet}
            sizes="(min-width: 64rem) max(75vw, 160vh), 120vw"
            alt={`The walled village of the ${stageTribe.name}`}
            width={1280}
            height={800}
            className="block aspect-4/3 w-full object-cover lg:absolute lg:inset-0 lg:aspect-auto lg:h-full"
          />
          {selectedWorld && (
            <div className="lg:absolute lg:inset-x-8 lg:bottom-8">
              <ServerCard
                key={selectedWorld.id}
                server={selectedWorld}
              />
            </div>
          )}
        </section>
      </main>
    </PageContents>
  );
};

export default MyGameWorldsPage;
