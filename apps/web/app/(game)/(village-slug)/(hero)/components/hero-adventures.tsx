import { clsx } from 'clsx';
import { Suspense, use } from 'react';
import { useTranslation } from 'react-i18next';
import { FaHeart } from 'react-icons/fa';
import { FaSkull } from 'react-icons/fa6';
import { LuCircleAlert, LuClock } from 'react-icons/lu';
import { PiPathBold } from 'react-icons/pi';
import { Link } from 'react-router';
import {
  getAdventureDuration,
  getAdventurePointTimings,
} from '@pillage-first/game-assets/utils/adventures';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import {
  type AdventureBlocker,
  useAdventuresActionsErrorBag,
} from 'app/(game)/(village-slug)/(hero)/components/hooks/use-adventures-actions-error-bag';
import { useHeroAdventureReports } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-hero-adventure-reports';
import { ItemTooltip } from 'app/(game)/(village-slug)/(hero)/components/item-tooltip';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useDeveloperSettings } from 'app/(game)/(village-slug)/hooks/use-developer-settings';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useHeroAdventures } from 'app/(game)/(village-slug)/hooks/use-hero-adventures';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import {
  formatCompactTimestamp,
  formatFullTimestamp,
} from 'app/(game)/(village-slug)/utils/format-compact-timestamp';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Separator } from 'app/components/ui/separator';
import { Skeleton } from 'app/components/ui/skeleton';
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
import {
  type FormatDurationOptions,
  formatDuration,
  formatTime,
} from 'app/utils/time';
import { AdventureSurvivalWarning } from './adventure-survival-warning';

const ageFormatOptions: FormatDurationOptions = {
  omitZeroSeconds: true,
  spellOutDays: true,
};
const intervalFormatOptions: FormatDurationOptions = {
  largestUnit: 'hours',
  omitZeroSeconds: true,
};

const LOW_HEALTH_WARNING_THRESHOLD = 25;

const blockerClassNameBySeverity = {
  info: 'text-foreground',
  muted: 'text-muted-foreground',
  error: 'text-destructive',
} satisfies Record<AdventureBlocker['severity'], string>;

const HeroAdventureLog = () => {
  const { t } = useTranslation();
  const { formatNumber } = useIntl();
  const { locale } = use(CookieContext);
  const { adventureReports } = useHeroAdventureReports();
  const pagination = usePagination(adventureReports, 10);

  let totalExperienceEarned = 0;
  for (const report of adventureReports) {
    if (report.healthAfter > 0) {
      totalExperienceEarned += report.adventureId * 10;
    }
  }

  return (
    <SectionContent className="gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <Text as="h3">{t('Past adventures')}</Text>
          {adventureReports.length > 0 && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {formatNumber(adventureReports.length)}
            </span>
          )}
        </div>
        {totalExperienceEarned > 0 && (
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {t('+{{xp}} XP total', {
              xp: formatNumber(totalExperienceEarned),
            })}
          </span>
        )}
      </div>

      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell
                aria-label={t('Adventure')}
                className="w-14 text-left sm:w-16"
                scope="col"
              >
                #
              </TableHeaderCell>
              <TableHeaderCell
                className="text-left"
                scope="col"
              >
                {t('Outcome')}
              </TableHeaderCell>
              <TableHeaderCell
                className="w-20 text-right sm:w-24"
                scope="col"
              >
                {t('Health')}
              </TableHeaderCell>
              <TableHeaderCell
                className="w-12 px-2 text-right sm:w-14"
                scope="col"
                title={t('Experience')}
              >
                {t('XP')}
              </TableHeaderCell>
              <TableHeaderCell
                className="hidden w-18 text-right sm:table-cell"
                scope="col"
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
                  {t('No adventure reports yet.')}
                </TableCell>
              </TableRow>
            ) : (
              pagination.currentPageItems.map((report) => {
                const {
                  id,
                  adventureId,
                  healthBefore,
                  healthAfter,
                  itemId,
                  itemAmount,
                  outcome,
                  timestamp,
                  isRead,
                } = report;
                const healthDifference = healthAfter - healthBefore;
                const formattedHealthDifference = `${healthDifference > 0 ? '+' : ''}${healthDifference}%`;
                const hasHeroDied = healthAfter === 0;
                const experienceGained = hasHeroDied ? 0 : adventureId * 10;
                const item = itemId !== null ? getItemDefinition(itemId) : null;
                const compactTimestamp = formatCompactTimestamp(
                  timestamp,
                  locale,
                );
                const fullTimestamp = formatFullTimestamp(timestamp, locale);

                return (
                  <TableRow key={id}>
                    <TableCell className="text-left whitespace-nowrap">
                      <Link
                        className={clsx(
                          'inline-flex items-center gap-1.5 hover:underline',
                          isRead
                            ? 'text-foreground font-normal'
                            : 'text-link font-semibold',
                        )}
                        to={`../reports/${id}`}
                      >
                        <Icon
                          type={outcome}
                          className="size-3.5 shrink-0"
                        />
                        <span>#{formatNumber(adventureId)}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-left">
                      <div className="flex flex-col gap-0.5">
                        {hasHeroDied ? (
                          <span className="font-medium text-destructive">
                            {t('Hero died.')}
                          </span>
                        ) : item !== null && itemAmount !== null ? (
                          <span className="inline-flex flex-wrap items-baseline gap-x-1 leading-snug">
                            <span className="font-medium tabular-nums">
                              {formatNumber(itemAmount)}x
                            </span>
                            <ItemTooltip
                              item={item}
                              className="items-start! text-left underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
                            >
                              {t(`ITEMS.${item.name}.NAME`)}
                            </ItemTooltip>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {t('Nothing found')}
                          </span>
                        )}
                        <Link
                          className="text-2xs leading-tight text-muted-foreground tabular-nums hover:text-foreground hover:underline sm:hidden"
                          to={`../reports/${id}`}
                        >
                          {compactTimestamp}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div
                        className="inline-flex flex-col items-end leading-tight"
                        data-tooltip-content={`${healthBefore}% → ${healthAfter}% (${formattedHealthDifference})`}
                        data-tooltip-id="general-tooltip"
                      >
                        <span
                          className={clsx(
                            'text-xs font-medium sm:text-sm',
                            healthDifference < 0
                              ? 'text-destructive'
                              : healthDifference > 0
                                ? 'text-success'
                                : 'text-muted-foreground',
                          )}
                        >
                          {formattedHealthDifference}
                        </span>
                        <span className="text-2xs text-muted-foreground">
                          {healthBefore}% → {healthAfter}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-2 text-right text-xs font-medium whitespace-nowrap sm:text-sm">
                      <span
                        className={
                          experienceGained > 0
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                        }
                      >
                        {experienceGained > 0
                          ? `+${formatNumber(experienceGained)}`
                          : '0'}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-right text-xs whitespace-nowrap sm:table-cell">
                      <Link
                        className="text-muted-foreground hover:text-foreground hover:underline"
                        data-tooltip-content={fullTimestamp}
                        data-tooltip-id="general-tooltip"
                        to={`../reports/${id}`}
                      >
                        {compactTimestamp}
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </OverflowContainer>
      {adventureReports.length > 10 && (
        <div className="flex w-full justify-end">
          <Pagination {...pagination} />
        </div>
      )}
    </SectionContent>
  );
};

export const HeroAdventures = () => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { formatNumber } = intl;
  const { server } = useServer();
  const { health, isHeroAlive } = useHero();
  const { developerSettings } = useDeveloperSettings();
  const { available, completed, nextAvailableAt, startAdventure } =
    useHeroAdventures();
  const { blockers } = useAdventuresActionsErrorBag();

  const canStartAdventure = blockers.length === 0;
  const isLowHealth =
    isHeroAlive && health <= LOW_HEALTH_WARNING_THRESHOLD && canStartAdventure;

  const {
    seed,
    configuration: { speed },
  } = server;

  const {
    weekDuration,
    monthDuration,
    firstPhaseDuration,
    secondPhaseDuration,
    thirdPhaseDuration,
  } = getAdventurePointTimings(speed);
  const firstWeek = formatDuration(weekDuration, intl, ageFormatOptions);
  const firstMonth = formatDuration(monthDuration, intl, ageFormatOptions);

  const adventureDuration = developerSettings.isInstantUnitTravelEnabled
    ? 0
    : getAdventureDuration(seed, completed, speed);

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Adventures')}</Text>}>
          <InformationPopover ariaLabel={t('Adventures')}>
            <Text>
              {t('Your hero is eager to explore and bring back rewards.')}
            </Text>
            <Text>
              {t(
                'Adventures cost 5% health, but protective gear can reduce this loss.',
              )}
            </Text>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>
                {t(
                  'During the first {{age}}, earn 1 adventure point every {{interval}}.',
                  {
                    age: firstWeek,
                    interval: formatDuration(
                      firstPhaseDuration,
                      intl,
                      intervalFormatOptions,
                    ),
                  },
                )}
              </li>
              <li>
                {t(
                  'From {{startAge}} to {{endAge}}, earn 1 adventure point every {{interval}}.',
                  {
                    startAge: firstWeek,
                    endAge: firstMonth,
                    interval: formatDuration(
                      secondPhaseDuration,
                      intl,
                      intervalFormatOptions,
                    ),
                  },
                )}
              </li>
              <li>
                {t(
                  'From {{age}} onward, each new interval grants 1 adventure point after {{interval}}.',
                  {
                    age: firstMonth,
                    interval: formatDuration(
                      thirdPhaseDuration,
                      intl,
                      intervalFormatOptions,
                    ),
                  },
                )}
              </li>
            </ul>
          </InformationPopover>
        </SectionHeader>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {completed === 0
              ? t('No adventures completed yet')
              : t('{{count}} completed', { count: completed })}
          </span>
          <span aria-hidden="true">·</span>
          {isHeroAlive ? (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <FaHeart
                aria-hidden="true"
                className={clsx(
                  'size-3 shrink-0',
                  health > 50
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : health > 20
                      ? 'text-amber-500'
                      : 'text-destructive',
                )}
              />
              <span>{t('Hero health')}</span>
              <span className="inline-flex h-1.5 w-10 overflow-hidden rounded-full bg-muted">
                <span
                  className={clsx(
                    'h-full rounded-full transition-all',
                    health > 50
                      ? 'bg-emerald-600'
                      : health > 20
                        ? 'bg-amber-500'
                        : 'bg-red-600',
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, health))}%` }}
                />
              </span>
              <span className="font-medium text-foreground">{health}%</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-destructive">
              <FaSkull
                aria-hidden="true"
                className="size-3 shrink-0"
              />
              <span>{t('Hero is dead')}</span>
            </span>
          )}
        </div>
      </SectionContent>

      <div className="grid grid-cols-3 gap-2">
        <div
          className={clsx(
            'flex flex-col gap-0.5 rounded-lg border px-2.5 py-2 sm:px-3 sm:py-2.5',
            available > 0
              ? 'border-primary/35 bg-primary/5'
              : 'border-border bg-muted/35',
          )}
        >
          <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('Available')}
          </span>
          <span
            className={clsx(
              'text-base font-semibold tabular-nums leading-tight sm:text-lg',
              available > 0 ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            {formatNumber(available)}
          </span>
        </div>

        <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-muted/35 px-2.5 py-2 sm:px-3 sm:py-2.5">
          <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('Next point')}
          </span>
          <Countdown
            className="text-base font-semibold leading-tight text-foreground sm:text-lg"
            endsAt={nextAvailableAt}
          />
        </div>

        <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-muted/35 px-2.5 py-2 sm:px-3 sm:py-2.5">
          <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('Est. duration')}
          </span>
          <span className="text-base font-semibold tabular-nums leading-tight text-foreground sm:text-lg">
            {formatTime(adventureDuration)}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/25 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {canStartAdventure ? (
            <>
              <div className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                <PiPathBold
                  aria-hidden="true"
                  className="size-4 shrink-0 text-primary"
                />
                <span>
                  {t('Ready for adventure #{{number}}', {
                    number: formatNumber(completed + 1),
                  })}
                </span>
              </div>
              {isLowHealth && (
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  <LuCircleAlert
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                  />
                  <span>
                    {t('Hero health is low ({{health}}%).', { health })}
                  </span>
                </div>
              )}
            </>
          ) : (
            <ul className="flex flex-col gap-1">
              {blockers.map((blocker) => (
                <li
                  key={blocker.id}
                  className={clsx(
                    'flex items-start gap-1.5 text-sm',
                    blockerClassNameBySeverity[blocker.severity],
                  )}
                >
                  {blocker.severity === 'error' ? (
                    <LuCircleAlert
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                  ) : (
                    <LuClock
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                  )}
                  <span>{blocker.message}</span>
                </li>
              ))}
            </ul>
          )}
          {canStartAdventure && (
            <AdventureSurvivalWarning duration={adventureDuration} />
          )}
        </div>
        {isLowHealth ? (
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  className="w-full shrink-0 sm:w-auto"
                  disabled={!canStartAdventure}
                >
                  {t('Start adventure')}
                </Button>
              }
            />
            <PopoverContent
              align="end"
              className="w-64 p-3"
            >
              <div className="flex flex-col gap-2.5">
                <Text className="text-sm font-medium">
                  {t('Send hero at {{health}}% health?', { health })}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {t(
                    'Your hero may die during this adventure if health drops to 0%.',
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
                        variant="destructive"
                        onClick={() => startAdventure()}
                      >
                        {t('Start anyway')}
                      </Button>
                    }
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <Button
            className="w-full shrink-0 sm:w-auto"
            disabled={!canStartAdventure}
            onClick={() => startAdventure()}
          >
            {t('Start adventure')}
          </Button>
        )}
      </div>

      <Separator orientation="horizontal" />
      <Suspense
        fallback={
          <SectionContent className="gap-3">
            <Skeleton className="h-6 w-40" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </SectionContent>
        }
      >
        <HeroAdventureLog />
      </Suspense>
    </Section>
  );
};
