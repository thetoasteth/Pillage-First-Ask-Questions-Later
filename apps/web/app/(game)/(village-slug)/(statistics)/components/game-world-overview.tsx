import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { factionSchema } from '@pillage-first/types/models/faction';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { formatPercentage } from '@pillage-first/utils/format';
import { useGameWorldOverview } from 'app/(game)/(village-slug)/(statistics)/components/hooks/use-game-world-overview';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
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
import { GameWorldAge } from './game-world-age';

const overviewTribes = tribeSchema.exclude(['nature', 'spartans']).options;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const StatisticBarCell = ({
  value,
  total,
}: {
  value: number;
  total: number;
}) => {
  const { formatNumber } = useIntl();
  const ratio = total === 0 ? 0 : value / total;
  const percentWidth = Math.min(100, Math.max(0, ratio * 100));

  return (
    <div className="inline-flex items-center justify-end gap-2 tabular-nums">
      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:inline-flex">
        <span
          className="h-full rounded-full bg-primary/70"
          style={{ width: `${percentWidth}%` }}
        />
      </span>
      <span>
        {formatNumber(value)} ({formatPercentage(ratio, false)})
      </span>
    </div>
  );
};

export const GameWorldOverview = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { locale } = use(CookieContext);
  const { server } = useServer();
  const { gameWorldOverviewStatistics } = useGameWorldOverview();

  const { serverStartDate, worldAgeDays } = useMemo(() => {
    const startDate = new Date(server.createdAt).toLocaleDateString(locale, {
      dateStyle: 'medium',
    });
    const ageDays = Math.max(
      1,
      Math.floor((Date.now() - server.createdAt) / DAY_IN_MS) + 1,
    );

    return {
      serverStartDate: startDate,
      worldAgeDays: ageDays,
    };
  }, [server.createdAt, locale]);

  return (
    <Section>
      <SectionHeader title={<Text as="h2">{t('Server overview')}</Text>}>
        <InformationPopover ariaLabel={t('Server overview')}>
          <Text>{t('General statistics for this game world.')}</Text>
        </InformationPopover>
      </SectionHeader>

      <SectionContent>
        <OverflowContainer>
          <Table>
            <TableBody>
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Name')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium">
                  {server.name}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Seed')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium">
                  {server.seed}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Start date')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {serverStartDate}{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({t('Day {{day}}', { day: formatNumber(worldAgeDays) })})
                  </span>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Age')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium tabular-nums">
                  <GameWorldAge createdAt={server.createdAt} />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Speed')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {server.configuration.speed}x
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Map size')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {server.configuration.mapSize} ×{' '}
                  {server.configuration.mapSize}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </OverflowContainer>
      </SectionContent>

      <SectionContent>
        <Text as="h3">{t('Faction')}</Text>
        <OverflowContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="text-left">
                  {t('Faction')}
                </TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t('Players')}
                </TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t('Villages')}
                </TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {factionSchema.options.map((faction) => (
                <TableRow key={faction}>
                  <TableHeaderCell className="text-left">
                    {t(`FACTIONS.${faction.toUpperCase()}`)}
                  </TableHeaderCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <StatisticBarCell
                      value={
                        gameWorldOverviewStatistics.playersByFaction[faction]
                      }
                      total={gameWorldOverviewStatistics.playerCount}
                    />
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <StatisticBarCell
                      value={
                        gameWorldOverviewStatistics.villagesByFaction[faction]
                      }
                      total={gameWorldOverviewStatistics.villageCount}
                    />
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/30 font-medium">
                <TableHeaderCell className="text-left">
                  {t('Total')}
                </TableHeaderCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {formatNumber(gameWorldOverviewStatistics.playerCount)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {formatNumber(gameWorldOverviewStatistics.villageCount)}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </OverflowContainer>

        <Text as="h3">{t('Tribe')}</Text>
        <OverflowContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="text-left">
                  {t('Tribe')}
                </TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t('Players')}
                </TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t('Villages')}
                </TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overviewTribes.map((tribe) => (
                <TableRow key={tribe}>
                  <TableHeaderCell className="text-left">
                    {t(`TRIBES.${tribe.toUpperCase()}`)}
                  </TableHeaderCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <StatisticBarCell
                      value={gameWorldOverviewStatistics.playersByTribe[tribe]}
                      total={gameWorldOverviewStatistics.playerCount}
                    />
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <StatisticBarCell
                      value={gameWorldOverviewStatistics.villagesByTribe[tribe]}
                      total={gameWorldOverviewStatistics.villageCount}
                    />
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/30 font-medium">
                <TableHeaderCell className="text-left">
                  {t('Total')}
                </TableHeaderCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {formatNumber(gameWorldOverviewStatistics.playerCount)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {formatNumber(gameWorldOverviewStatistics.villageCount)}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </OverflowContainer>
      </SectionContent>
    </Section>
  );
};
