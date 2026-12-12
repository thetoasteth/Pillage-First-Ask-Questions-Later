import { clsx } from 'clsx';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { prngMulberry32 } from 'ts-seedrandom';
import { getAdventurePointTimings } from '@pillage-first/game-assets/utils/adventures';
import { getItemDefinition } from '@pillage-first/game-assets/utils/items';
import { formatNumber } from '@pillage-first/utils/format';
import { seededRandomIntFromInterval } from '@pillage-first/utils/random';
import { useAdventuresActionsErrorBag } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-adventures-actions-error-bag';
import { useHeroAdventureReports } from 'app/(game)/(village-slug)/(hero)/components/hooks/use-hero-adventure-reports';
import { ItemTooltip } from 'app/(game)/(village-slug)/(hero)/components/item-tooltip';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { useHeroAdventures } from 'app/(game)/(village-slug)/hooks/use-hero-adventures';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';
import { Separator } from 'app/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';
import {
  type FormatDurationOptions,
  formatDuration,
  formatTime,
} from 'app/utils/time';

const ageFormatOptions: FormatDurationOptions = {
  omitZeroSeconds: true,
  spellOutDays: true,
};
const intervalFormatOptions: FormatDurationOptions = {
  largestUnit: 'hours',
  omitZeroSeconds: true,
};

const HeroAdventureLog = () => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { adventureReports } = useHeroAdventureReports();
  const pagination = usePagination(adventureReports, 10);

  return (
    <SectionContent>
      <Text as="h3">{t('Past adventures')}</Text>
      <OverflowContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="text-left">
                {t('Adventure')}
              </TableHeaderCell>
              <TableHeaderCell className="text-left">
                {t('Outcome')}
              </TableHeaderCell>
              <TableHeaderCell className="text-left">
                {t('Health')}
              </TableHeaderCell>
              <TableHeaderCell className="text-left">
                {t('Experience')}
              </TableHeaderCell>
              <TableHeaderCell className="text-left">
                {t('Date')}
              </TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.currentPageItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-left text-muted-foreground"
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
                const item =
                  itemId !== null ? getItemDefinition(itemId) : null;

                return (
                  <TableRow key={id}>
                    <TableCell className="text-left tabular-nums">
                      <Link
                        className={clsx(
                          'inline-flex items-center gap-1.5 hover:underline',
                          isRead
                            ? 'text-foreground font-normal'
                            : 'text-link font-medium',
                        )}
                        to={`../reports/${id}`}
                      >
                        <Icon
                          type={outcome}
                          className="size-4 shrink-0"
                        />
                        <span>#{formatNumber(adventureId)}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-left">
                      {hasHeroDied ? (
                        <span className="text-red-500">{t('Hero died.')}</span>
                      ) : item !== null && itemAmount !== null ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="tabular-nums">
                            {formatNumber(itemAmount)}x
                          </span>
                          <ItemTooltip item={item}>
                            {t(`ITEMS.${item.name}.NAME`)}
                          </ItemTooltip>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t('Hero found nothing.')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-left tabular-nums whitespace-nowrap">
                      {healthBefore}% → {healthAfter}% (
                      {formattedHealthDifference})
                    </TableCell>
                    <TableCell className="text-left tabular-nums whitespace-nowrap">
                      +{formatNumber(experienceGained)}
                    </TableCell>
                    <TableCell className="text-left tabular-nums whitespace-nowrap">
                      <Link
                        className="text-muted-foreground hover:text-foreground hover:underline"
                        to={`../reports/${id}`}
                      >
                        {intl.dateTime.format(new Date(timestamp))}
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
  const { server } = useServer();
  const { available, completed, nextAvailableAt, startAdventure } =
    useHeroAdventures();
  const { errorBag } = useAdventuresActionsErrorBag();

  const canStartAdventure = errorBag.length === 0;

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

  const adventurePrng = prngMulberry32(`${seed}${completed}`);

  const adventureDuration = Math.round(
    (seededRandomIntFromInterval(adventurePrng, 8 * 60, 12 * 60) * 1000) /
      speed,
  );

  return (
    <Section>
      <SectionContent>
        <InformationPopover
          ariaLabel={t('Adventures')}
          className="right-0"
        >
          <Text>
            {t(
              'Your hero is always keen to explore, and will be happy to share his findings with you if you give him the order to go on an adventure.',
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
        <Text as="h2">{t('Adventures')}</Text>
        <Text>
          {completed === 0
            ? t('Your hero has not completed any adventures yet.')
            : t('Your hero has already completed {{count}} adventures.', {
                count: completed,
              })}
        </Text>
      </SectionContent>
      <SectionContent>
        <Text className="font-medium">
          {t(
            'You have enough adventure points for {{count}} adventures. You will receive your next adventure point in ',
            { count: available },
          )}
          <Countdown endsAt={nextAvailableAt} />.
        </Text>
        <Text className="font-medium">
          {t('You estimate next adventure will take {{duration}}.', {
            duration: formatTime(adventureDuration),
          })}
        </Text>
      </SectionContent>
      <SectionContent>
        <Button
          disabled={!canStartAdventure}
          onClick={() => startAdventure()}
          size="fit"
        >
          {t('Start adventure')}
        </Button>
        <ErrorBag errorBag={errorBag} />
      </SectionContent>
      <Separator orientation="horizontal" />
      <Suspense fallback={null}>
        <HeroAdventureLog />
      </Suspense>
    </Section>
  );
};
