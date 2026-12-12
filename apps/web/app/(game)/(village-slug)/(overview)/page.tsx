import { Fragment, type ReactNode, use, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { BuildingId } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import { formatNumber } from '@pillage-first/utils/format';
import {
  type OverviewTrainingBuildingId,
  TroopTrainingQueue,
} from 'app/(game)/(village-slug)/(overview)/components/troop-training-queue';
import { AcademyResearchTable } from 'app/(game)/(village-slug)/components/academy-research-table';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { CageProductionTable } from 'app/(game)/(village-slug)/components/cage-production-table';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { GatherersHutGatheringExpeditionTable } from 'app/(game)/(village-slug)/components/gatherers-hut-gathering-expedition-table';
import { HuntersLodgeHuntingPartyTable } from 'app/(game)/(village-slug)/components/hunters-lodge-hunting-party-table';
import { MainBuildingDemolitionTable } from 'app/(game)/(village-slug)/components/main-building-demolition-table';
import { MerchantMovementTable } from 'app/(game)/(village-slug)/components/merchant-movement-table';
import { SmithyImprovementTable } from 'app/(game)/(village-slug)/components/smithy-improvement-table';
import { TownHallCelebrationTable } from 'app/(game)/(village-slug)/components/town-hall-celebration-table';
import { TroopTrainingTable } from 'app/(game)/(village-slug)/components/troop-training-table';
import { VillageConstructionTable } from 'app/(game)/(village-slug)/components/village-construction-table';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useActiveCelebration } from 'app/(game)/(village-slug)/hooks/use-active-celebration';
import { useCageProductionQueue } from 'app/(game)/(village-slug)/hooks/use-cage-production-queue';
import { useCulturePointsProgress } from 'app/(game)/(village-slug)/hooks/use-culture-points-progress';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Progress } from 'app/components/ui/progress';
import { Separator } from 'app/components/ui/separator';

const BuildingHeading = ({
  as = 'h2',
  field,
  name,
}: {
  as?: 'h2' | 'h3';
  field?: BuildingField;
  name: string;
}) => {
  const { t } = useTranslation();

  if (!field) {
    return <Text as={as}>{name}</Text>;
  }

  return (
    <Text as={as}>
      <Link
        className="text-link hover:underline"
        to={`../village/${field.id}`}
      >
        {name}{' '}
        <span className="text-sm font-normal text-muted-foreground tabular-nums">
          ({t('Lv. {{level}}', { level: field.level })})
        </span>
      </Link>
    </Text>
  );
};

type UnbuiltStructure = {
  id: string;
  name: string;
  unlocks: string;
};

const OverviewPage = () => {
  const pageTitleSuffix = useGamePageTitleSuffix();

  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const {
    culturePoints,
    dailyProduction,
    availableCulturePoints,
    availableVillageCount,
    nextRequirement,
    nextRequirementAt,
    progress,
  } = useCulturePointsProgress();
  const tribe = useTribe();
  const { buildingUpgradeEvents, buildingDowngradeEvents } = use(
    CurrentVillageBuildingQueueContext,
  );
  const { eventsByType: trainingEvents } = useEventsByType('troopTraining');
  const { eventsByType: researchEvents } = useEventsByType('unitResearch');
  const { eventsByType: unitImprovementEvents } =
    useEventsByType('unitImprovement');
  const { eventsByType: resourceTransferEvents } =
    useEventsByType('resourceTransfer');
  const { eventsByType: huntingPartyEvents } =
    useEventsByType('huntersLodgeHunt');
  const { eventsByType: gatheringExpeditionEvents } = useEventsByType(
    'gatherersHutGatheringTrip',
  );
  const activeCelebration = useActiveCelebration();
  const { batches: animalCageBatches } = useCageProductionQueue(
    'animalCageProduction',
  );
  const { batches: trapperCageBatches } = useCageProductionQueue(
    'trapperCageProduction',
  );

  const [showActiveOnly, setShowActiveOnly] = useState(true);

  const buildingFieldsByBuildingId = useMemo(() => {
    const map = new Map<BuildingId, BuildingField>();

    for (const field of currentVillage.buildingFields) {
      if (!map.has(field.buildingId)) {
        map.set(field.buildingId, field);
      }
    }

    return map;
  }, [currentVillage.buildingFields]);

  const mainBuildingField = buildingFieldsByBuildingId.get('MAIN_BUILDING');
  const academyField = buildingFieldsByBuildingId.get('ACADEMY');
  const smithyField = buildingFieldsByBuildingId.get('SMITHY');
  const marketplaceField = buildingFieldsByBuildingId.get('MARKETPLACE');
  const breweryField = buildingFieldsByBuildingId.get('BREWERY');
  const huntersLodgeField = buildingFieldsByBuildingId.get('HUNTERS_LODGE');
  const gatherersHutField = buildingFieldsByBuildingId.get('GATHERERS_HUT');
  const townHallField = buildingFieldsByBuildingId.get('TOWN_HALL');
  const trapperField = buildingFieldsByBuildingId.get('TRAPPER');
  const isMainBuildingAboveLevel10 = (mainBuildingField?.level ?? 0) >= 10;

  const trainingBuildingOrder: OverviewTrainingBuildingId[] = useMemo(() => {
    const adminBuilding: OverviewTrainingBuildingId =
      tribe === 'huns' || buildingFieldsByBuildingId.has('COMMAND_CENTER')
        ? 'COMMAND_CENTER'
        : 'RESIDENCE';

    return [
      'BARRACKS',
      'GREAT_BARRACKS',
      'STABLE',
      'GREAT_STABLE',
      'WORKSHOP',
      adminBuilding,
    ];
  }, [tribe, buildingFieldsByBuildingId]);

  const activeTrainingBuildingIds = useMemo(() => {
    return trainingBuildingOrder.filter((buildingId) => {
      const eventBuildingId =
        buildingId === 'COMMAND_CENTER' ? 'RESIDENCE' : buildingId;
      return trainingEvents.some(
        (event) => event.buildingId === eventBuildingId,
      );
    });
  }, [trainingBuildingOrder, trainingEvents]);

  const activeHealingBuildings = (['HOSPITAL', 'ASCLEPEION'] as const).filter(
    (buildingId) =>
      trainingEvents.some((event) => event.buildingId === buildingId),
  );

  const hasActiveConstruction = buildingUpgradeEvents.length > 0;
  const hasActiveDemolition = buildingDowngradeEvents.length > 0;
  const hasActiveResearch = researchEvents.length > 0;
  const hasActiveImprovements = unitImprovementEvents.some(
    ({ villageId }) => villageId === currentVillage.id,
  );
  const hasActiveMerchants = resourceTransferEvents.some(
    (event) =>
      event.villageId === currentVillage.id ||
      event.targetVillageId === currentVillage.id,
  );
  const hasActiveHuntersLodge =
    huntingPartyEvents.length > 0 || animalCageBatches.length > 0;
  const hasActiveGatherersHut = gatheringExpeditionEvents.length > 0;
  const hasActiveCelebration = activeCelebration !== null;

  const mainBuildingName = t('BUILDINGS.MAIN_BUILDING.NAME');
  const academyName = t('BUILDINGS.ACADEMY.NAME');
  const smithyName = t('BUILDINGS.SMITHY.NAME');
  const marketplaceName = t('BUILDINGS.MARKETPLACE.NAME');
  const breweryName = t('BUILDINGS.BREWERY.NAME');
  const huntersLodgeName = t('BUILDINGS.HUNTERS_LODGE.NAME');
  const gatherersHutName = t('BUILDINGS.GATHERERS_HUT.NAME');
  const townHallName = t('BUILDINGS.TOWN_HALL.NAME');

  const freeExpansionSlots = Math.max(
    0,
    availableVillageCount - playerVillages.length,
  );

  const visibleTrainingBuildings = showActiveOnly
    ? activeTrainingBuildingIds
    : trainingBuildingOrder;

  const queueSections: Array<{ id: string; content: ReactNode }> = [];
  // In "Show all" mode, structures that aren't built yet (and have nothing
  // queued) are collected here and rendered as a compact, dimmed list instead
  // of a full empty-state block each.
  const unbuiltStructures: UnbuiltStructure[] = [];

  const builtVisibleTrainingBuildings = visibleTrainingBuildings.filter(
    (buildingId) => buildingFieldsByBuildingId.has(buildingId),
  );

  if (!showActiveOnly) {
    for (const buildingId of visibleTrainingBuildings) {
      if (!buildingFieldsByBuildingId.has(buildingId)) {
        unbuiltStructures.push({
          id: buildingId,
          name: t(`BUILDINGS.${buildingId}.NAME`),
          unlocks: t('Troop training'),
        });
      }
    }
  }

  if (!showActiveOnly || hasActiveConstruction) {
    queueSections.push({
      id: 'construction',
      content: (
        <SectionContent>
          <Text as="h2">{t('Construction')}</Text>
          <VillageConstructionTable />
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly || hasActiveDemolition) {
    queueSections.push({
      id: 'demolition',
      content: (
        <SectionContent>
          <BuildingHeading
            field={mainBuildingField}
            name={t('Demolition')}
          />
          {!isMainBuildingAboveLevel10 && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to upgrade the {{buildingName}} to level 10 before you can start demolishing buildings.',
                { buildingName: mainBuildingName },
              )}
            </Text>
          )}
          {isMainBuildingAboveLevel10 && <MainBuildingDemolitionTable />}
        </SectionContent>
      ),
    });
  }

  if (builtVisibleTrainingBuildings.length > 0) {
    queueSections.push({
      id: 'troop-training',
      content: (
        <SectionContent>
          <Text as="h2">{t('Troop training')}</Text>
          {builtVisibleTrainingBuildings.map((buildingId, index) => (
            <Fragment key={buildingId}>
              {index > 0 && <Separator orientation="horizontal" />}
              <TroopTrainingQueue buildingId={buildingId} />
            </Fragment>
          ))}
        </SectionContent>
      ),
    });
  }

  if (activeHealingBuildings.length > 0) {
    queueSections.push({
      id: 'healing',
      content: (
        <SectionContent>
          <Text as="h2">{t('Heal wounded troops')}</Text>
          {activeHealingBuildings.map((buildingId) => (
            <SectionContent key={buildingId}>
              <BuildingHeading
                as="h3"
                field={buildingFieldsByBuildingId.get(buildingId)}
                name={t(`BUILDINGS.${buildingId}.NAME`)}
              />
              <TroopTrainingTable buildingId={buildingId} />
            </SectionContent>
          ))}
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly && !huntersLodgeField && !hasActiveHuntersLodge) {
    unbuiltStructures.push({
      id: 'hunters-lodge',
      name: huntersLodgeName,
      unlocks: t('Hunting parties'),
    });
  } else if (!showActiveOnly || hasActiveHuntersLodge) {
    queueSections.push({
      id: 'hunters-lodge',
      content: (
        <SectionContent>
          <BuildingHeading
            field={huntersLodgeField}
            name={huntersLodgeName}
          />
          {!huntersLodgeField && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to build the {{buildingName}} before you can start hunting parties.',
                { buildingName: huntersLodgeName },
              )}
            </Text>
          )}
          {huntersLodgeField && <HuntersLodgeHuntingPartyTable />}
          {animalCageBatches.length > 0 && (
            <SectionContent>
              <Text as="h3">{t('Animal cages')}</Text>
              <CageProductionTable
                type="animalCageProduction"
                batches={animalCageBatches}
              />
            </SectionContent>
          )}
        </SectionContent>
      ),
    });
  }

  if (trapperCageBatches.length > 0) {
    queueSections.push({
      id: 'trapper-cages',
      content: (
        <SectionContent>
          <BuildingHeading
            field={trapperField}
            name={t('Trapper cages')}
          />
          <CageProductionTable
            type="trapperCageProduction"
            batches={trapperCageBatches}
          />
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly && !gatherersHutField && !hasActiveGatherersHut) {
    unbuiltStructures.push({
      id: 'gatherers-hut',
      name: gatherersHutName,
      unlocks: t('Gathering expeditions'),
    });
  } else if (!showActiveOnly || hasActiveGatherersHut) {
    queueSections.push({
      id: 'gatherers-hut',
      content: (
        <SectionContent>
          <BuildingHeading
            field={gatherersHutField}
            name={gatherersHutName}
          />
          {!gatherersHutField && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to build the {{buildingName}} before you can start gathering expeditions.',
                { buildingName: gatherersHutName },
              )}
            </Text>
          )}
          {gatherersHutField && <GatherersHutGatheringExpeditionTable />}
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly && !academyField && !hasActiveResearch) {
    unbuiltStructures.push({
      id: 'academy',
      name: academyName,
      unlocks: t('Research'),
    });
  } else if (!showActiveOnly || hasActiveResearch) {
    queueSections.push({
      id: 'academy',
      content: (
        <SectionContent>
          <BuildingHeading
            field={academyField}
            name={academyName}
          />
          {!academyField && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to build the {{buildingName}} before you can start research.',
                { buildingName: academyName },
              )}
            </Text>
          )}
          {academyField && <AcademyResearchTable />}
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly && !smithyField && !hasActiveImprovements) {
    unbuiltStructures.push({
      id: 'smithy',
      name: smithyName,
      unlocks: t('Troop improvements'),
    });
  } else if (!showActiveOnly || hasActiveImprovements) {
    queueSections.push({
      id: 'smithy',
      content: (
        <SectionContent>
          <BuildingHeading
            field={smithyField}
            name={smithyName}
          />
          {!smithyField && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to build the {{buildingName}} before you can improve troops.',
                { buildingName: smithyName },
              )}
            </Text>
          )}
          {smithyField && <SmithyImprovementTable />}
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly && !marketplaceField && !hasActiveMerchants) {
    unbuiltStructures.push({
      id: 'marketplace',
      name: marketplaceName,
      unlocks: t('Merchants'),
    });
  } else if (!showActiveOnly || hasActiveMerchants) {
    queueSections.push({
      id: 'marketplace',
      content: (
        <SectionContent>
          <BuildingHeading
            field={marketplaceField}
            name={marketplaceName}
          />
          {!marketplaceField && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to build the {{buildingName}} before you can dispatch merchants.',
                { buildingName: marketplaceName },
              )}
            </Text>
          )}
          {marketplaceField && <MerchantMovementTable />}
        </SectionContent>
      ),
    });
  }

  if (!showActiveOnly && !townHallField && !hasActiveCelebration) {
    unbuiltStructures.push({
      id: 'town-hall',
      name: townHallName,
      unlocks: t('Celebrations'),
    });
  } else if (!showActiveOnly || hasActiveCelebration) {
    queueSections.push({
      id: 'town-hall',
      content: (
        <SectionContent>
          <BuildingHeading
            field={townHallField}
            name={townHallName}
          />
          {!townHallField && (
            <Text className="text-sm text-muted-foreground">
              {t(
                'You need to build the {{buildingName}} before you can organize celebrations.',
                { buildingName: townHallName },
              )}
            </Text>
          )}
          {townHallField && <TownHallCelebrationTable />}
        </SectionContent>
      ),
    });
  }

  if (tribe === 'teutons' && !showActiveOnly && !breweryField) {
    unbuiltStructures.push({
      id: 'brewery',
      name: breweryName,
      unlocks: t('Celebrations'),
    });
  } else if (tribe === 'teutons' && !showActiveOnly) {
    queueSections.push({
      id: 'brewery',
      content: (
        <SectionContent>
          <BuildingHeading
            field={breweryField}
            name={breweryName}
          />
          <Alert variant="warning">
            {t('This section is still under development')}
          </Alert>
        </SectionContent>
      ),
    });
  }

  if (unbuiltStructures.length > 0) {
    queueSections.push({
      id: 'unbuilt-structures',
      content: (
        <SectionContent>
          <Text
            as="h2"
            variant="muted"
          >
            {t('Not built yet')}
          </Text>
          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {unbuiltStructures.map((structure) => (
              <li
                key={structure.id}
                className="flex items-baseline justify-between gap-2 rounded-md border border-dashed border-border bg-muted/20 px-2 py-1 text-xs text-muted-foreground opacity-75"
                title={t('Build the {{buildingName}} to unlock: {{feature}}', {
                  buildingName: structure.name,
                  feature: structure.unlocks,
                })}
              >
                <span className="truncate font-medium">{structure.name}</span>
                <span className="shrink-0">{structure.unlocks}</span>
              </li>
            ))}
          </ul>
        </SectionContent>
      ),
    });
  }

  const title = `${t('Overview')} | ${pageTitleSuffix}`;

  return (
    <PageContents>
      <title>{title}</title>
      <InformationPopover
        ariaLabel={t('Village overview')}
        className="top-2 right-2"
      >
        <Text>
          {t(
            'Village overview allows you to track construction queue, active troop training, smithy and academy queues, monitor merchant availability and movements, hunting parties, gathering expeditions and ongoing celebrations.',
          )}
        </Text>
      </InformationPopover>
      <div className="flex flex-wrap items-center justify-between gap-2 pr-12">
        <Text as="h1">{t('Village overview')}</Text>
        <div
          role="group"
          aria-label={t('Filter overview sections')}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 p-0.5"
        >
          <Button
            type="button"
            size="sm"
            variant={showActiveOnly ? 'default' : 'ghost'}
            className="h-7 px-2.5 text-xs"
            aria-pressed={showActiveOnly}
            onClick={() => setShowActiveOnly(true)}
          >
            {t('Active only')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={!showActiveOnly ? 'default' : 'ghost'}
            className="h-7 px-2.5 text-xs"
            aria-pressed={!showActiveOnly}
            onClick={() => setShowActiveOnly(false)}
          >
            {t('Show all')}
          </Button>
        </div>
      </div>

      <Section>
        <SectionContent className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text as="h2">{t('Culture points')}</Text>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={freeExpansionSlots > 0 ? 'successive' : 'secondary'}
                className="tabular-nums"
              >
                {t('{{used}} / {{available}} village slots', {
                  used: formatNumber(playerVillages.length),
                  available: formatNumber(availableVillageCount),
                })}
              </Badge>
              {freeExpansionSlots > 0 && (
                <Badge
                  variant="outline"
                  className="tabular-nums"
                >
                  {t('{{count}} available', { count: freeExpansionSlots })}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/35 p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm tabular-nums">
              <span className="font-semibold">
                {formatNumber(Math.floor(availableCulturePoints))} /{' '}
                {formatNumber(nextRequirement)}
              </span>
              <span className="text-xs text-muted-foreground">
                +{formatNumber(dailyProduction)} / {t('day')} (
                {t('this village: +{{amount}}', {
                  amount: formatNumber(
                    culturePoints.currentVillageCulturePointsProduction,
                  ),
                })}
                )
              </span>
            </div>
            <Progress
              value={progress}
              className="h-2"
            />
            {nextRequirementAt !== null && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {t('Next village slot (#{{slot}})', {
                    slot: availableVillageCount + 1,
                  })}
                </span>
                <Countdown
                  className="font-medium text-foreground"
                  endsAt={nextRequirementAt}
                />
              </div>
            )}
          </div>
        </SectionContent>

        {queueSections.length === 0 ? (
          <>
            <Separator orientation="horizontal" />
            <SectionContent>
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 py-8 text-center">
                <Text className="text-sm text-muted-foreground">
                  {t('All queues in this village are currently idle.')}
                </Text>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowActiveOnly(false)}
                >
                  {t('Show all sections')}
                </Button>
              </div>
            </SectionContent>
          </>
        ) : (
          queueSections.map((section) => (
            <Fragment key={section.id}>
              <Separator orientation="horizontal" />
              {section.content}
            </Fragment>
          ))
        )}
      </Section>
    </PageContents>
  );
};

export default OverviewPage;
