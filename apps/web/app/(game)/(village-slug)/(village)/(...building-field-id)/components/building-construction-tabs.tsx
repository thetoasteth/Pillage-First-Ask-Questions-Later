import { use, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuSearch } from 'react-icons/lu';
import { Link } from 'react-router';
import { buildings } from '@pillage-first/game-assets/buildings';
import { getBuildingDataForLevel } from '@pillage-first/game-assets/utils/buildings';
import type { Building } from '@pillage-first/types/models/building';
import type { Resources } from '@pillage-first/types/models/resource';
import { partition } from '@pillage-first/utils/array';
import { assessBuildingRequirements } from '@pillage-first/utils/game/building-requirements';
import {
  BuildingActions,
  BuildingBenefits,
  BuildingCard,
  BuildingCost,
  BuildingOverview,
  BuildingRequirements,
  BuildingUnfinishedNotice,
} from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-card';
import { BuildingIllustrationPreview } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-illustration-preview';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { isWallBuilding } from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { getHasEnoughResources } from 'app/(game)/(village-slug)/hooks/current-village/use-has-enough-resources';
import {
  getHasEnoughGranaryCapacity,
  getHasEnoughWarehouseCapacity,
} from 'app/(game)/(village-slug)/hooks/current-village/use-has-enough-storage-capacity';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { useDeveloperSettings } from 'app/(game)/(village-slug)/hooks/use-developer-settings';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(village-slug)/providers/current-village-live-resources-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Input } from 'app/components/ui/input';
import { Label } from 'app/components/ui/label';
import { Switch } from 'app/components/ui/switch';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = ['infrastructure', 'military', 'resources'];

type IsBuildingBuildableNowArgs = {
  canBuild: boolean;
  requireAvailableResources: boolean;
  nextLevelResourceCost: number[];
  currentResources: Resources;
  warehouseCapacity: number;
  granaryCapacity: number;
  isFreeBuildingConstructionEnabled: boolean;
};

export const isBuildingBuildableNow = ({
  canBuild,
  requireAvailableResources,
  nextLevelResourceCost,
  currentResources,
  warehouseCapacity,
  granaryCapacity,
  isFreeBuildingConstructionEnabled,
}: IsBuildingBuildableNowArgs): boolean => {
  if (!canBuild) {
    return false;
  }

  if (!requireAvailableResources || isFreeBuildingConstructionEnabled) {
    return true;
  }

  return (
    getHasEnoughResources(nextLevelResourceCost, currentResources) &&
    getHasEnoughWarehouseCapacity(warehouseCapacity, nextLevelResourceCost) &&
    getHasEnoughGranaryCapacity(granaryCapacity, nextLevelResourceCost[3])
  );
};

type BuildingCategoryPanelProps = {
  buildingCategory: Building['category'];
  searchQuery: string;
  onlyBuildableNow: boolean;
  requireAvailableResources: boolean;
};

const BuildingConstructionList = ({
  buildingCategory,
  searchQuery,
  onlyBuildableNow,
  requireAvailableResources,
}: BuildingCategoryPanelProps) => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const {
    buildingFieldId,
    maxLevelByBuildingId,
    buildingIdsInQueue,
    nextInstanceNumberByBuildingId,
  } = use(BuildingFieldContext);
  const { getBuildingEventQueue } = use(CurrentVillageBuildingQueueContext);
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { computedWarehouseCapacityEffect, computedGranaryCapacityEffect } =
    use(CurrentVillageComputedEffectsContext);
  const {
    developerSettings: { isFreeBuildingConstructionEnabled },
  } = useDeveloperSettings();

  const shouldAllowUnmetRequirementsForScheduledConstruction =
    getBuildingEventQueue(buildingFieldId).length > 0;

  const buildingsByCategory = useMemo(
    () => buildings.filter(({ category }) => category === buildingCategory),
    [buildingCategory],
  );

  const assessments = useMemo(() => {
    return new Map<
      Building['id'],
      ReturnType<typeof assessBuildingRequirements>
    >(
      buildingsByCategory.map((building) => [
        building.id,
        assessBuildingRequirements({
          building,
          tribe,
          maxLevelByBuildingId,
          buildingIdsInQueue,
        }),
      ]),
    );
  }, [buildingsByCategory, tribe, maxLevelByBuildingId, buildingIdsInQueue]);

  const availableBuildings = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return buildingsByCategory.filter((building) => {
      if (buildingFieldId === 38) {
        if (building.id !== 'MAIN_BUILDING') {
          return false;
        }
      } else if (buildingFieldId === 39) {
        if (building.id !== 'RALLY_POINT') {
          return false;
        }
      } else if (buildingFieldId === 40) {
        if (!isWallBuilding(building.id)) {
          return false;
        }
      } else if (
        building.id === 'MAIN_BUILDING' ||
        building.id === 'RALLY_POINT' ||
        isWallBuilding(building.id)
      ) {
        return false;
      }

      const buildingConstructionReadinessAssessment = assessments.get(
        building.id,
      )!;

      if (onlyBuildableNow) {
        const { nextLevelResourceCost } = getBuildingDataForLevel(
          building.id,
          0,
        );
        const buildableNow = isBuildingBuildableNow({
          canBuild: buildingConstructionReadinessAssessment.canBuild,
          requireAvailableResources,
          nextLevelResourceCost,
          currentResources,
          warehouseCapacity: computedWarehouseCapacityEffect.total,
          granaryCapacity: computedGranaryCapacityEffect.total,
          isFreeBuildingConstructionEnabled,
        });

        if (!buildableNow) {
          return false;
        }
      }

      if (normalizedQuery.length > 0) {
        const translatedName = t(`BUILDINGS.${building.id}.NAME`).toLowerCase();
        if (!translatedName.includes(normalizedQuery)) {
          return false;
        }
      }

      if (buildingConstructionReadinessAssessment.canBuild) {
        return true;
      }

      for (const assessment of buildingConstructionReadinessAssessment.assessedRequirements) {
        if (
          (assessment.type === 'tribe' && assessment.tribe !== tribe) ||
          (assessment.type === 'amount' &&
            assessment.amount === 1 &&
            !assessment.fulfilled)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    buildingsByCategory,
    buildingFieldId,
    assessments,
    tribe,
    onlyBuildableNow,
    requireAvailableResources,
    currentResources,
    computedWarehouseCapacityEffect.total,
    computedGranaryCapacityEffect.total,
    isFreeBuildingConstructionEnabled,
    searchQuery,
    t,
  ]);

  const sortedAvailableBuildings = useMemo(() => {
    const [buildableBuildings, nonBuildableBuildings] = partition(
      availableBuildings,
      (building) => assessments.get(building.id)!.canBuild,
    );

    return [...buildableBuildings, ...nonBuildableBuildings];
  }, [availableBuildings, assessments]);

  const hasNoAvailableBuildings = availableBuildings.length === 0;

  return (
    <SectionContent>
      {hasNoAvailableBuildings && (
        <Text className="text-muted-foreground">
          {searchQuery.trim().length > 0 || onlyBuildableNow
            ? t('No buildings match the current filters.')
            : t('No buildings available')}
        </Text>
      )}
      {!hasNoAvailableBuildings && (
        <section className="flex flex-col gap-3">
          {sortedAvailableBuildings.map((building: Building) => (
            <div
              key={building.id}
              className="rounded-lg border border-border bg-card p-3"
            >
              <BuildingCard
                buildingId={building.id}
                buildingInstanceNumber={nextInstanceNumberByBuildingId.get(
                  building.id,
                )}
                buildingConstructionReadinessAssessment={assessments.get(
                  building.id,
                )}
                shouldAllowUnmetRequirementsForScheduledConstruction={
                  shouldAllowUnmetRequirementsForScheduledConstruction
                }
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch sm:justify-between sm:gap-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <BuildingOverview />
                    <BuildingUnfinishedNotice />
                    <BuildingBenefits />
                    <BuildingCost />
                    <BuildingRequirements />
                    <BuildingActions />
                  </div>
                  <div className="flex shrink-0 items-center justify-center sm:pt-11 sm:pr-1">
                    <BuildingIllustrationPreview
                      buildingId={building.id}
                      level={1}
                      showLevelInTitle={false}
                    />
                  </div>
                </div>
              </BuildingCard>
            </div>
          ))}
        </section>
      )}
    </SectionContent>
  );
};

export const BuildingConstructionTabs = () => {
  const { t } = useTranslation();
  const { buildingFieldId } = use(BuildingFieldContext);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyBuildableNow, setOnlyBuildableNow] = useState(false);
  const [requireAvailableResources, setRequireAvailableResources] =
    useState(true);
  const buildableSwitchId = useId();
  const requireResourcesSwitchId = useId();

  const isMilitaryOnlySlot = buildingFieldId === 39 || buildingFieldId === 40;
  const defaultTab = isMilitaryOnlySlot ? 'military' : tabs[0];

  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    isMilitaryOnlySlot
      ? `building-construction-tab-slot-${buildingFieldId}`
      : 'building-construction-tab',
    defaultTab,
  );

  return (
    <>
      <SectionHeader
        title={
          <div className="flex flex-col gap-1">
            <Link
              to=".."
              relative="path"
              className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            >
              <LuArrowLeft className="size-3.5" />
              {buildingFieldId <= 18
                ? t('Back to Resources')
                : t('Back to Village')}
            </Link>
            <Text as="h1">{t('Construct new building')}</Text>
          </div>
        }
      >
        <InformationPopover ariaLabel={t('Construct new building')}>
          <Text>
            {t(
              'Choose an infrastructure, military or resource building to construct on this empty building field.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <LuSearch className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t('Search buildings...')}
            aria-label={t('Search buildings')}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <Switch
              id={buildableSwitchId}
              checked={onlyBuildableNow}
              onCheckedChange={setOnlyBuildableNow}
            />
            <Label
              htmlFor={buildableSwitchId}
              className="cursor-pointer text-sm"
            >
              {t('Buildable now')}
            </Label>
          </div>
          {onlyBuildableNow && (
            <div className="flex items-center gap-2">
              <Switch
                id={requireResourcesSwitchId}
                checked={requireAvailableResources}
                onCheckedChange={setRequireAvailableResources}
              />
              <Label
                htmlFor={requireResourcesSwitchId}
                className="cursor-pointer text-sm text-muted-foreground"
              >
                {t('Require enough resources')}
              </Label>
            </div>
          )}
        </div>
      </div>
      <Tabs
        value={tabs[tabIndex] ?? defaultTab}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          <Tab value="infrastructure">{t('Infrastructure')}</Tab>
          <Tab value="military">{t('Military')}</Tab>
          <Tab value="resources">{t('Resources')}</Tab>
        </TabList>
        <TabPanel value="infrastructure">
          <Section>
            <SectionContent>
              <SectionHeader
                title={<Text as="h2">{t('Infrastructure buildings')}</Text>}
              >
                <InformationPopover ariaLabel={t('Infrastructure buildings')}>
                  <Text>
                    {t(
                      'Buildings focused on providing village services, growth and utility. They generally support administration and logistics rather than producing raw resources.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </SectionContent>
            <SectionContent>
              <BuildingConstructionList
                buildingCategory="infrastructure"
                searchQuery={searchQuery}
                onlyBuildableNow={onlyBuildableNow}
                requireAvailableResources={requireAvailableResources}
              />
            </SectionContent>
          </Section>
        </TabPanel>
        <TabPanel value="military">
          <Section>
            <SectionContent>
              <SectionHeader
                title={<Text as="h2">{t('Military buildings')}</Text>}
              >
                <InformationPopover ariaLabel={t('Military buildings')}>
                  <Text>
                    {t(
                      'Buildings focused on raising, upgrading and supporting armed forces and village defense. This category covers training, unit production, upgrades and defensive capabilities that increase a village’s combat effectiveness.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </SectionContent>
            <SectionContent>
              <BuildingConstructionList
                buildingCategory="military"
                searchQuery={searchQuery}
                onlyBuildableNow={onlyBuildableNow}
                requireAvailableResources={requireAvailableResources}
              />
            </SectionContent>
          </Section>
        </TabPanel>
        <TabPanel value="resources">
          <Section>
            <SectionContent>
              <SectionHeader
                title={<Text as="h2">{t('Resource buildings')}</Text>}
              >
                <InformationPopover ariaLabel={t('Resource buildings')}>
                  <Text>
                    {t('Buildings focused on improving village economy.')}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </SectionContent>
            <SectionContent>
              <BuildingConstructionList
                buildingCategory="resource-booster"
                searchQuery={searchQuery}
                onlyBuildableNow={onlyBuildableNow}
                requireAvailableResources={requireAvailableResources}
              />
            </SectionContent>
          </Section>
        </TabPanel>
      </Tabs>
    </>
  );
};
