import { use } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { LuLock } from 'react-icons/lu';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { useUnitResearch } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/hooks/use-unit-research';
import { useUnits } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/hooks/use-units';
import {
  troopTrainingBuildingConfigMap,
  UnitAttributes,
  UnitCard,
  UnitCost,
  UnitOverview,
  UnitOwnedTroops,
  UnitRecruitment,
} from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/components/unit-card';
import { VillageBuildingLink } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/village-building-link';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { TroopTrainingTable } from 'app/(game)/(village-slug)/components/troop-training-table';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

export const UnitTraining = () => {
  const { t } = useTranslation();
  const { getTribeUnitsByCategory } = useUnits();
  const { isUnitResearched } = useUnitResearch();
  const { buildingField } = use(BuildingFieldContext);
  const { currentVillage } = useCurrentVillage();

  const currentBuildingId = buildingField!.buildingId;
  const { category, buildingId } =
    troopTrainingBuildingConfigMap.get(currentBuildingId)!;

  const tribeUnits = getTribeUnitsByCategory(category);
  // Only researched units can be trained here; unresearched units live in the Academy.
  const units = tribeUnits.filter(({ id }) => isUnitResearched(id));
  const hiddenUnitCount = tribeUnits.length - units.length;
  const tabs = units.map((unit) => unit.id);
  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    `${currentBuildingId.toLowerCase()}-unit-training-tab`,
    tabs[0],
  );

  const hasUnmetBuildingRequirements = (
    unitId: (typeof units)[number]['id'],
  ) => {
    const { recruitmentRequirements } = getUnitDefinition(unitId);

    return recruitmentRequirements.some(
      ({ buildingId: requiredBuildingId, level }) =>
        !currentVillage.buildingFields.some(
          (field) =>
            field.buildingId === requiredBuildingId && field.level >= level,
        ),
    );
  };

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Train units')}</Text>}>
          <Bookmark tab="train" />
          <InformationPopover ariaLabel={t('Train units')}>
            <Text>
              {t(
                'Select the type and number of units to train. Once queued, units will be trained one at a time, in the order you queued them in.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <TroopTrainingTable buildingId={buildingId} />
      {units.length === 0 ? (
        <Text variant="muted">
          <Trans
            i18nKey="No units researched yet. Research units in the <academy/>."
            components={{
              academy: (
                <VillageBuildingLink
                  buildingId="ACADEMY"
                  tab="unit-research"
                />
              ),
            }}
          />
        </Text>
      ) : (
        <Tabs
          value={tabs[tabIndex] ?? tabs[0]}
          onValueChange={(value) => {
            navigateToTab(value);
          }}
        >
          <TabList>
            {units.map(({ id }) => (
              <Tab
                key={id}
                value={id}
              >
                <div className="inline-flex items-center gap-2">
                  <Icon
                    type={unitIdToUnitIconMapper(id)}
                    className="size-4"
                  />
                  <span>{t(`UNITS.${id}.NAME`)}</span>
                  {hasUnmetBuildingRequirements(id) && (
                    <LuLock
                      className="size-3 text-muted-foreground"
                      aria-label={t('Building requirements not met')}
                      data-tooltip-id="general-tooltip"
                      data-tooltip-content={t('Building requirements not met')}
                    />
                  )}
                </div>
              </Tab>
            ))}
          </TabList>
          {units.map(({ id }) => (
            <TabPanel
              key={id}
              value={id}
            >
              <UnitCard unitId={id}>
                <UnitOverview showUnitLevel />
                <UnitOwnedTroops />
                <UnitAttributes />
                <UnitCost />
                <UnitRecruitment />
              </UnitCard>
            </TabPanel>
          ))}
        </Tabs>
      )}
      {units.length > 0 && hiddenUnitCount > 0 && (
        <Text
          variant="muted"
          className="text-sm"
        >
          <Trans
            i18nKey={
              hiddenUnitCount === 1
                ? '{{count}} more unit can be researched in the <academy/>.'
                : '{{count}} more units can be researched in the <academy/>.'
            }
            values={{ count: hiddenUnitCount }}
            components={{
              academy: (
                <VillageBuildingLink
                  buildingId="ACADEMY"
                  tab="unit-research"
                />
              ),
            }}
          />
        </Text>
      )}
    </Section>
  );
};
