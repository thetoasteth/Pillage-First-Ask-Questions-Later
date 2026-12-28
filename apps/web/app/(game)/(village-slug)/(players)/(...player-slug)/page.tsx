import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft } from 'react-icons/lu';
import { Link } from 'react-router';
import type { Player } from '@pillage-first/types/models/player';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import {
  calculateDistanceBetweenPoints,
  roundToNDecimalPoints,
} from '@pillage-first/utils/math';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/(players)/(...player-slug)/+types/page';
import { usePlayer } from 'app/(game)/(village-slug)/(players)/(...player-slug)/hooks/use-player';
import { usePlayerVillages } from 'app/(game)/(village-slug)/(players)/(...player-slug)/hooks/use-player-villages';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { ReputationBadge } from 'app/(game)/(village-slug)/components/reputation-badge';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useGameNavigation } from 'app/(game)/(village-slug)/hooks/routes/use-game-navigation';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { useMe } from 'app/(game)/(village-slug)/hooks/use-me';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useReputations } from 'app/(game)/(village-slug)/hooks/use-reputations';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import {
  getOasisBonusIconType,
  getOasisBonusLabel,
} from 'app/components/icons/utils/icons';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

type PlayerDetailsProps = {
  player: Player;
};

const PlayerDetails = ({ player }: PlayerDetailsProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { player: me } = useMe();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages: ownVillages } = usePlayerVillageListing();
  const { getNewVillageUrl } = useGameNavigation();
  const { playerVillages } = usePlayerVillages(player.id);
  const { reputationsMap } = useReputations();
  const reputation = reputationsMap.get(player.faction);

  const isOwnProfile = player.id === me.id;
  const ownVillageSlugById = useMemo(
    () => new Map(ownVillages.map((village) => [village.id, village.slug])),
    [ownVillages],
  );

  const totalVillages = playerVillages.length;

  const totalOccupiedOasis = useMemo<number>(() => {
    let summedOasis = 0;

    for (const { occupiedOasis } of playerVillages) {
      summedOasis += occupiedOasis.length;
    }

    return summedOasis;
  }, [playerVillages]);

  const totalPopulation = useMemo<number>(() => {
    let summedPopulation = 0;

    for (const { population } of playerVillages) {
      summedPopulation += population;
    }

    return summedPopulation;
  }, [playerVillages]);

  return (
    <>
      <SectionHeader
        title={
          <div className="flex flex-col gap-2">
            <Link
              className={buttonVariants({
                variant: 'outline',
                size: 'sm',
                className: 'w-fit',
              })}
              to="../statistics"
            >
              <LuArrowLeft className="size-4" />
              {t('Back to Statistics')}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <Text as="h1">{player.name}</Text>
              {isOwnProfile && <Badge variant="secondary">{t('You')}</Badge>}
            </div>
          </div>
        }
      >
        <InformationPopover
          ariaLabel={t('{{playerName}}', { playerName: player.name })}
        >
          <Text>
            {t(
              "Review the player's tribe, faction, population and villages. Reputation shows how their faction views you.",
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>

      <OverflowContainer>
        <Table>
          <TableBody>
            <TableRow>
              <TableHeaderCell className="text-left text-muted-foreground">
                {t('Tribe')}
              </TableHeaderCell>
              <TableCell className="text-right font-medium">
                {t(`TRIBES.${player.tribe.toUpperCase()}`)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableHeaderCell className="text-left text-muted-foreground">
                {t('Faction')}
              </TableHeaderCell>
              <TableCell className="text-right font-medium">
                {t(`FACTIONS.${player.faction.toUpperCase()}`)}
              </TableCell>
            </TableRow>
            {reputation && (
              <TableRow>
                <TableHeaderCell className="text-left text-muted-foreground">
                  {t('Reputation')}
                </TableHeaderCell>
                <TableCell className="text-right font-medium">
                  <ReputationBadge
                    reputationLevel={reputation.reputationLevel}
                  />
                </TableCell>
              </TableRow>
            )}
            <TableRow>
              <TableHeaderCell className="text-left text-muted-foreground">
                {t('Villages')}
              </TableHeaderCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatNumber(totalVillages)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableHeaderCell className="text-left text-muted-foreground">
                {t('Occupied oasis')}
              </TableHeaderCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatNumber(totalOccupiedOasis)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableHeaderCell className="text-left text-muted-foreground">
                {t('Total population')}
              </TableHeaderCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatNumber(totalPopulation)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </OverflowContainer>

      <div className="flex flex-col justify-center gap-2">
        <Text as="h2">{t('Villages')}</Text>
        <OverflowContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="text-left">
                  {t('Village')}
                </TableHeaderCell>
                <TableHeaderCell className="text-right whitespace-nowrap">
                  {t('Population')}
                </TableHeaderCell>
                <TableHeaderCell className="hidden text-right whitespace-nowrap sm:table-cell">
                  {t('Coordinates')}
                </TableHeaderCell>
                <TableHeaderCell className="hidden text-right whitespace-nowrap sm:table-cell">
                  {t('Distance')}
                </TableHeaderCell>
                <TableHeaderCell>{t('Resources')}</TableHeaderCell>
                <TableHeaderCell className="text-left">
                  {t('Occupied oasis')}
                </TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {playerVillages.map(
                ({
                  id,
                  name,
                  coordinates,
                  occupiedOasis,
                  population,
                  resourceFieldComposition,
                }) => {
                  const mapUrl = `../map?x=${coordinates.x}&y=${coordinates.y}`;
                  const ownVillageSlug = isOwnProfile
                    ? ownVillageSlugById.get(id)
                    : undefined;
                  const isCurrentVillage = id === currentVillage.id;
                  const distance = roundToNDecimalPoints(
                    calculateDistanceBetweenPoints(
                      currentVillage.coordinates,
                      coordinates,
                    ),
                    1,
                  );

                  return (
                    <TableRow key={id}>
                      <TableCell className="text-left">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              className="font-medium text-link hover:underline"
                              to={
                                ownVillageSlug
                                  ? getNewVillageUrl(ownVillageSlug)
                                  : mapUrl
                              }
                            >
                              {name}
                            </Link>
                            {isCurrentVillage && (
                              <Badge
                                variant="outline"
                                className="text-2xs"
                              >
                                {t('Current')}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-2xs text-muted-foreground tabular-nums sm:hidden">
                            <Link
                              className="text-link hover:underline"
                              to={mapUrl}
                            >
                              ({coordinates.x} | {coordinates.y})
                            </Link>
                            <span>·</span>
                            <span>
                              {t('{{distance}} fields', { distance })}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                        {formatNumber(population)}
                      </TableCell>
                      <TableCell className="hidden text-right whitespace-nowrap sm:table-cell">
                        <Link
                          className="text-link hover:underline"
                          to={mapUrl}
                        >
                          ({coordinates.x} | {coordinates.y})
                        </Link>
                      </TableCell>
                      <TableCell className="hidden text-right text-muted-foreground whitespace-nowrap tabular-nums sm:table-cell">
                        {distance}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className="inline-flex gap-2">
                          <Resources
                            className="justify-center"
                            iconClassName="size-4"
                            resources={parseResourcesFromRFC(
                              resourceFieldComposition,
                            )}
                          />
                        </span>
                      </TableCell>
                      <TableCell className="text-left">
                        <div className="flex flex-wrap gap-1.5">
                          {occupiedOasis.length === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            occupiedOasis.map((oasis) => (
                              <span
                                className="inline-flex items-center gap-1 whitespace-nowrap"
                                key={oasis.id}
                              >
                                <Icon
                                  type={getOasisBonusIconType(
                                    oasis.resource,
                                    oasis.bonusType,
                                  )}
                                  className="flex size-4"
                                />
                                {getOasisBonusLabel(oasis.bonusType)}
                              </span>
                            ))
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                },
              )}
            </TableBody>
          </Table>
        </OverflowContainer>
      </div>
    </>
  );
};

const PlayerPage = ({ params }: Route.ComponentProps) => {
  const pageTitleSuffix = useGamePageTitleSuffix();
  const { playerSlug } = params;

  const { t } = useTranslation();
  const { player } = usePlayer(playerSlug);

  const title = player
    ? `${t('{{playerName}}', { playerName: player.name })} | ${pageTitleSuffix}`
    : `${t('Player not found')} | ${pageTitleSuffix}`;

  if (!player) {
    return (
      <PageContents>
        <title>{title}</title>
        <div className="flex flex-col gap-2">
          <Text as="h1">{t('Player not found')}</Text>
          <Text>{t('This player could not be found.')}</Text>
          <Link
            className={buttonVariants({
              variant: 'outline',
              size: 'sm',
              className: 'mt-2 w-fit',
            })}
            to="../statistics"
          >
            <LuArrowLeft className="size-4" />
            {t('Back to Statistics')}
          </Link>
        </div>
      </PageContents>
    );
  }

  return (
    <PageContents>
      <title>{title}</title>
      <PlayerDetails player={player} />
    </PageContents>
  );
};

export default PlayerPage;
