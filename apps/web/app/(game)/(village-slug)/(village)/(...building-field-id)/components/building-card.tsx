import { clsx } from 'clsx';
import {
  createContext,
  Fragment,
  type PropsWithChildren,
  startTransition,
  use,
  useMemo,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import {
  type CalculatedCumulativeEffect,
  calculateBuildingEffectValues,
  getBuildingDataForLevel,
  getBuildingDefinition,
} from '@pillage-first/game-assets/utils/buildings';
import type { Building } from '@pillage-first/types/models/building';
import type { Effect } from '@pillage-first/types/models/effect';
import { formatNumber, formatPercentage } from '@pillage-first/utils/format';
import {
  type AssessedBuildingRequirement,
  assessBuildingRequirements,
} from '@pillage-first/utils/game/building-requirements';
import { VillageBuildingLink } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/village-building-link';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { useBuildingActions } from 'app/(game)/(village-slug)/(village)/hooks/use-building-actions';
import { useResourceAffordabilityEta } from 'app/(game)/(village-slug)/(village)/hooks/use-resource-affordability-eta';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useBuildingConstructionErrorBag } from 'app/(game)/(village-slug)/hooks/use-building-construction-error-bag';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(village-slug)/providers/current-village-live-resources-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { useDialog } from 'app/hooks/use-dialog';
import { useIntl } from 'app/hooks/use-intl';
import { formatFutureTimestamp, formatTime } from 'app/utils/time';

type BuildingCardContextState = {
  buildingId: Building['id'];
  building: Building;
  buildingInstanceNumber?: number;
  buildingConstructionReadinessAssessment?: ReturnType<
    typeof assessBuildingRequirements
  >;
  shouldAllowUnmetRequirementsForScheduledConstruction?: boolean;
};

const BuildingCardContext = createContext<BuildingCardContextState>(
  {} as BuildingCardContextState,
);

type BuildingCardProps = {
  buildingId: Building['id'];
  buildingInstanceNumber?: number;
  buildingConstructionReadinessAssessment?: ReturnType<
    typeof assessBuildingRequirements
  >;
  shouldAllowUnmetRequirementsForScheduledConstruction?: boolean;
};

const unfinishedBuildings = new Set<Building['id']>([
  'HORSE_DRINKING_TROUGH',
  'RALLY_POINT',
  'EMBASSY',
  'COMMAND_CENTER',
  'MARKETPLACE',
]);

export const BuildingCard = ({
  buildingId,
  buildingInstanceNumber,
  buildingConstructionReadinessAssessment,
  shouldAllowUnmetRequirementsForScheduledConstruction,
  children,
}: PropsWithChildren<BuildingCardProps>) => {
  const { t } = useTranslation();
  const building = getBuildingDefinition(buildingId);

  const value = useMemo(
    () => ({
      buildingId,
      building,
      buildingInstanceNumber,
      buildingConstructionReadinessAssessment,
      shouldAllowUnmetRequirementsForScheduledConstruction,
    }),
    [
      buildingId,
      building,
      buildingInstanceNumber,
      buildingConstructionReadinessAssessment,
      shouldAllowUnmetRequirementsForScheduledConstruction,
    ],
  );

  return (
    <BuildingCardContext value={value}>
      <article className="flex flex-col gap-2 relative">
        <InformationPopover ariaLabel={t(`BUILDINGS.${building.id}.NAME`)}>
          <Text>{t(`BUILDINGS.${building.id}.DESCRIPTION`)}</Text>
        </InformationPopover>
        {children}
      </article>
    </BuildingCardContext>
  );
};

const ORDINAL_SUFFIX_BY_CATEGORY: Record<Intl.LDMLPluralRule, string> = {
  zero: 'th',
  one: 'st',
  two: 'nd',
  few: 'rd',
  many: 'th',
  other: 'th',
};

export const formatOrdinal = (value: number): string => {
  const category = new Intl.PluralRules('en-US', { type: 'ordinal' }).select(
    value,
  );
  return `${value}${ORDINAL_SUFFIX_BY_CATEGORY[category]}`;
};

export const BuildingOverview = () => {
  const { t } = useTranslation();
  const {
    buildingId,
    buildingInstanceNumber,
    buildingConstructionReadinessAssessment,
  } = use(BuildingCardContext);
  const { actualLevel, virtualLevel, isUpgrading, isDowngrading } =
    use(BuildingFieldContext);

  const { building, isMaxLevel: isActualMaxLevel } = getBuildingDataForLevel(
    buildingId,
    actualLevel,
  );
  const buildingName = t(`BUILDINGS.${building.id}.NAME`);

  const additionalInstanceNumber =
    buildingInstanceNumber !== undefined && buildingInstanceNumber > 1
      ? buildingInstanceNumber
      : null;
  const amountRequirement =
    buildingConstructionReadinessAssessment?.assessedRequirements.find(
      (requirement) => requirement.type === 'amount',
    );
  const isAwaitingMaxLevelCopy =
    additionalInstanceNumber !== null &&
    amountRequirement !== undefined &&
    !amountRequirement.fulfilled;

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-col gap-1 pr-10 sm:pr-0 md:max-w-4/5">
        <div className="flex flex-wrap items-center gap-2">
          <Text
            as="h2"
            className="inline-flex"
          >
            {buildingName}
          </Text>
          {additionalInstanceNumber !== null && (
            <Badge variant="secondary">
              {t('{{ordinal}} copy', {
                ordinal: formatOrdinal(additionalInstanceNumber),
              })}
            </Badge>
          )}
        </div>
        {additionalInstanceNumber !== null && (
          <Text className="text-xs text-muted-foreground">
            {isAwaitingMaxLevelCopy
              ? t(
                  'Additional copy — upgrade an existing {{building}} to max level ({{maxLevel}}) to unlock.',
                  {
                    building: buildingName,
                    maxLevel: building.maxLevel,
                  },
                )
              : t(
                  'Additional copy — stacks with your existing {{building}} in this village.',
                  {
                    building: buildingName,
                  },
                )}
          </Text>
        )}
      </div>
      {(isUpgrading || isDowngrading) && (
        <span className="inline-flex text-warning">
          {t(
            isUpgrading
              ? 'Currently upgrading to level {{level}}'
              : 'Currently downgrading to level {{level}}',
            {
              level: virtualLevel,
            },
          )}
        </span>
      )}
      {isActualMaxLevel && (
        <span className="inline-flex text-green-600 dark:text-green-400">
          {t('{{building}} is fully upgraded', {
            building: t(`BUILDINGS.${building.id}.NAME`),
          })}
        </span>
      )}
    </section>
  );
};

type AffordabilityEtaTimestampProps = {
  endsAt: number;
};

const AffordabilityEtaTimestamp = ({
  endsAt,
}: AffordabilityEtaTimestampProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const { isToday, formattedDate } = formatFutureTimestamp(
    endsAt,
    Date.now(),
    intl,
  );

  return (
    <span>
      {isToday
        ? t('(at {{formattedDate}})', { formattedDate })
        : t('(on {{formattedDate}})', { formattedDate })}
    </span>
  );
};

// The construction error bag also contains an "Enough resources will be available at/on ..." message,
// which duplicates the countdown shown in the cost section, so we filter it out here.
const useErrorBagWithoutAffordabilityEta = (errorBag: string[]): string[] => {
  const { t } = useTranslation();
  const placeholder = '__FORMATTED_DATE__';

  const templates = [
    t('Enough resources will be available at {{formattedDate}}.', {
      formattedDate: placeholder,
    }),
    t('Enough resources will be available on {{formattedDate}}.', {
      formattedDate: placeholder,
    }),
  ].map((template) => template.split(placeholder));

  return errorBag.filter(
    (error) =>
      !templates.some(
        ([prefix = '', suffix = '']) =>
          error.startsWith(prefix) && error.endsWith(suffix),
      ),
  );
};

export const BuildingCost = () => {
  const { t } = useTranslation();
  const { buildingId } = use(BuildingCardContext);
  const { virtualLevel, buildingDuration } = use(BuildingFieldContext);
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);

  const { nextLevelBuildingDuration, nextLevelResourceCost, isMaxLevel } =
    getBuildingDataForLevel(buildingId, virtualLevel);
  const affordabilityEta = useResourceAffordabilityEta(nextLevelResourceCost);

  const formattedTime = formatTime(
    buildingDuration * nextLevelBuildingDuration,
  );

  if (isMaxLevel) {
    return null;
  }

  return (
    <section className="flex flex-col flex-wrap gap-2 justify-center">
      <Text as="h3">{t('Cost and duration')}</Text>
      <div className="flex gap-2 items-center flex-wrap">
        <Resources
          availableResources={currentResources}
          resources={nextLevelResourceCost}
        />
        <span className="flex gap-1 items-center">
          <Icon
            type="buildingDuration"
            className="size-5"
          />
          {formattedTime}
        </span>
      </div>
      {affordabilityEta.status === 'waiting' && (
        <Text className="text-xs text-muted-foreground">
          {t('Enough resources in')}{' '}
          <Countdown endsAt={affordabilityEta.endsAt} />{' '}
          <AffordabilityEtaTimestamp endsAt={affordabilityEta.endsAt} />
        </Text>
      )}
      {affordabilityEta.status === 'needs-warehouse' && (
        <Text className="text-xs text-destructive">
          {t('Warehouse upgrade needed')}
        </Text>
      )}
      {affordabilityEta.status === 'needs-granary' && (
        <Text className="text-xs text-destructive">
          {t('Granary upgrade needed')}
        </Text>
      )}
      {affordabilityEta.status === 'needs-both-storages' && (
        <Text className="text-xs text-destructive">
          {t('Warehouse and Granary upgrade needed')}
        </Text>
      )}
      {affordabilityEta.status === 'insufficient-production' && (
        <Text className="text-xs text-muted-foreground">
          {t('Insufficient hourly production to reach required resources')}
        </Text>
      )}
    </section>
  );
};

export const BuildingUnfinishedNotice = () => {
  const { t } = useTranslation();
  const { buildingId } = use(BuildingCardContext);

  if (!unfinishedBuildings.has(buildingId)) {
    return null;
  }

  return (
    <Alert variant="warning">
      {t(
        'Building is not fully implemented, some functionality may be missing.',
      )}
    </Alert>
  );
};

type BuildingScheduledConstructionConfirmationDialogProps = {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

const BuildingScheduledConstructionConfirmationDialog = ({
  isOpen,
  onCancel,
  onConfirm,
}: BuildingScheduledConstructionConfirmationDialogProps) => {
  const { t } = useTranslation();
  const {
    buildingConstructionReadinessAssessment,
    shouldAllowUnmetRequirementsForScheduledConstruction,
  } = use(BuildingCardContext);

  if (
    buildingConstructionReadinessAssessment?.canBuild ||
    !shouldAllowUnmetRequirementsForScheduledConstruction
  ) {
    return null;
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Confirm queued construction')}</DialogTitle>
        </DialogHeader>
        <DialogDescription>
          <Alert variant="warning">
            {t(
              'This building does not currently meet all requirements. You may still schedule it, but construction will only start if all prerequisites are met.',
            )}
          </Alert>
        </DialogDescription>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onCancel}
          >
            {t('Cancel')}
          </Button>
          <Button
            variant="confirm"
            onClick={onConfirm}
          >
            {t('Confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const increasingPercentageBuildingEffects = new Set<Effect['id']>([
  'buildingDurability',
  'merchantCapacity',
  'unitSpeedAfter20Fields',
  'woodProduction',
  'clayProduction',
  'ironProduction',
  'wheatProduction',
  'defenceBonus',
]);

type BuildingBenefitProps = {
  effect: CalculatedCumulativeEffect;
  isMaxLevel: boolean;
};

const baseProductionEffects = new Set<Effect['id']>([
  'woodProduction',
  'clayProduction',
  'ironProduction',
  'wheatProduction',
]);

const trainingDurationEffects = new Set<Effect['id']>([
  'barracksTrainingDuration',
  'greatBarracksTrainingDuration',
  'stableTrainingDuration',
  'greatStableTrainingDuration',
  'workshopTrainingDuration',
  'hospitalTrainingDuration',
  'residenceTrainingDuration',
]);

const storageCapacityEffects = new Set<Effect['id']>([
  'warehouseCapacity',
  'granaryCapacity',
  'crannyCapacity',
]);

const useBenefitLabel = (effect: CalculatedCumulativeEffect): string => {
  const { t } = useTranslation();
  const { effectId, type } = effect;

  if (baseProductionEffects.has(effectId)) {
    return type === 'base' ? t('Production') : t('Production bonus');
  }

  if (storageCapacityEffects.has(effectId)) {
    return t('Capacity');
  }

  if (trainingDurationEffects.has(effectId)) {
    return t('Training time');
  }

  if (effectId === 'buildingDuration') {
    return t('Construction time');
  }

  if (effectId === 'unitResearchDuration') {
    return t('Research time');
  }

  if (effectId === 'unitImprovementDuration') {
    return t('Improvement time');
  }

  return t(`ICONS.${effectId}`);
};

type BuildingBenefitItemProps = PropsWithChildren<{
  label: string;
}>;

const BuildingBenefitItem = ({
  label,
  children,
}: BuildingBenefitItemProps) => {
  return (
    <span className="flex flex-col gap-0.5 rounded-md border border-border px-2 py-1">
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {label}
      </span>
      <span className="flex gap-2 items-center whitespace-nowrap">
        {children}
      </span>
    </span>
  );
};

const BuildingBenefit = ({ effect, isMaxLevel }: BuildingBenefitProps) => {
  const { t } = useTranslation();
  const { serverEffectValueByEffectId } = use(BuildingFieldContext);
  const serverEffectValue = serverEffectValueByEffectId.get(effect.effectId);
  const formattingFn = effect.type === 'base' ? formatNumber : formatPercentage;
  const label = useBenefitLabel(effect);

  const isIncreasing = increasingPercentageBuildingEffects.has(effect.effectId);
  const isHourlyProduction =
    effect.type === 'base' && baseProductionEffects.has(effect.effectId);
  const hasChange =
    !isMaxLevel && effect.currentLevelValue !== effect.nextLevelValue;

  const effectModifier =
    effect.type === 'base' && serverEffectValue !== undefined
      ? serverEffectValue
      : 1;

  return (
    <BuildingBenefitItem label={label}>
      <Icon
        type={effect.effectId}
        className="size-6"
        {...(hasChange && {
          subIcon: effect.areEffectValuesRising
            ? 'positiveChange'
            : 'negativeChange',
        })}
      />
      <span>
        {hasChange && (
          <span>
            {formattingFn(
              Math.abs(effect.currentLevelValue * effectModifier),
              isIncreasing,
            )}
            <span className="mx-0.5">&rarr;</span>
          </span>
        )}
        <span>
          {formattingFn(
            Math.abs(
              isMaxLevel
                ? effect.currentLevelValue * effectModifier
                : effect.nextLevelValue * effectModifier,
            ),
            isIncreasing,
          )}
        </span>
        {isHourlyProduction && (
          <span className="text-muted-foreground">{t('/h')}</span>
        )}
      </span>
    </BuildingBenefitItem>
  );
};

export const BuildingBenefits = () => {
  const { t } = useTranslation();
  const { building, buildingId } = use(BuildingCardContext);
  const tribe = useTribe();
  const { virtualLevel, doesBuildingExist } = use(BuildingFieldContext);

  const {
    isMaxLevel,
    population,
    nextLevelPopulation,
    culturePoints,
    nextLevelCulturePoints,
  } = getBuildingDataForLevel(buildingId, virtualLevel);

  const cumulativeEffects = calculateBuildingEffectValues(
    building,
    virtualLevel,
    tribe,
  );

  // In case we have both infantry and cavalry defence, we show combined defence icon instead
  const shouldCombineEffects =
    cumulativeEffects.length > 0 &&
    cumulativeEffects.every(
      ({ effectId }) =>
        effectId === 'infantryDefence' || effectId === 'cavalryDefence',
    );

  const effectsToShow = useMemo(() => {
    if (shouldCombineEffects) {
      const staticDefenceEffect = cumulativeEffects.find(
        ({ effectId, type }) =>
          type === 'base' &&
          (effectId === 'infantryDefence' || effectId === 'cavalryDefence'),
      );
      const staticDefenceBonusEffect = cumulativeEffects.find(
        ({ effectId, type }) =>
          type === 'bonus' &&
          (effectId === 'infantryDefence' || effectId === 'cavalryDefence'),
      );

      const effects: CalculatedCumulativeEffect[] = [];

      if (staticDefenceEffect) {
        effects.push({
          ...staticDefenceEffect,
          effectId: 'defence',
        } satisfies CalculatedCumulativeEffect);
      }

      if (staticDefenceBonusEffect) {
        effects.push({
          ...staticDefenceBonusEffect,
          effectId: 'defenceBonus',
        } satisfies CalculatedCumulativeEffect);
      }

      return effects;
    }

    return cumulativeEffects;
  }, [shouldCombineEffects, cumulativeEffects]);

  return (
    <section className="flex flex-col gap-2 justify-center">
      <Text as="h3">
        {isMaxLevel
          ? t('Benefits')
          : t('Benefits at level {{level}}', {
              level: doesBuildingExist ? virtualLevel + 1 : 1,
            })}
      </Text>
      <div className="flex flex-wrap gap-3">
        <BuildingBenefitItem label={t('Population')}>
          <Icon
            type="population"
            className="size-6"
            {...(!isMaxLevel &&
              population !== nextLevelPopulation && {
                subIcon: 'positiveChange',
              })}
          />
          <span>
            <span>{population}</span>
            {!isMaxLevel && population !== nextLevelPopulation && (
              <span>
                <span className="mx-0.5">&rarr;</span>
                <span>{nextLevelPopulation}</span>
              </span>
            )}
          </span>
        </BuildingBenefitItem>
        <BuildingBenefitItem label={t('Culture points')}>
          <Icon
            type="culturePoints"
            className="size-6"
            {...(!isMaxLevel &&
              culturePoints !== nextLevelCulturePoints && {
                subIcon: 'positiveChange',
              })}
          />
          <span>
            <span>{culturePoints}</span>
            {!isMaxLevel && culturePoints !== nextLevelCulturePoints && (
              <span>
                <span className="mx-0.5">&rarr;</span>
                <span>{nextLevelCulturePoints}</span>
              </span>
            )}
          </span>
        </BuildingBenefitItem>
        {effectsToShow.map((effect) => (
          <BuildingBenefit
            key={effect.effectId}
            effect={effect}
            isMaxLevel={isMaxLevel}
          />
        ))}
      </div>
    </section>
  );
};

export const BuildingRequirements = () => {
  const { t } = useTranslation();
  const { buildingId, buildingConstructionReadinessAssessment } =
    use(BuildingCardContext);
  const { currentVillage } = useCurrentVillage();

  const { canBuild, assessedRequirements } =
    buildingConstructionReadinessAssessment!;

  if (canBuild) {
    return null;
  }

  const { maxLevel } = getBuildingDefinition(buildingId);

  const sameBuildingInstances = currentVillage.buildingFields.filter(
    ({ buildingId: id }) => id === buildingId,
  );
  const instanceAlreadyExists = sameBuildingInstances.length > 0;

  // We don't show tribal requirements
  const requirementsToDisplay = assessedRequirements.filter(({ type }) => {
    if (type === 'amount') {
      return instanceAlreadyExists;
    }

    return ['building', 'amount', 'or'].includes(type);
  });

  return (
    <section className="flex flex-col gap-2">
      <Text as="h3">{t('Requirements')}</Text>
      <ul className="flex gap-x-2 flex-wrap">
        {requirementsToDisplay.map(
          (assessedRequirement: AssessedBuildingRequirement, index) => (
            <Fragment key={assessedRequirement.id}>
              <li
                className={clsx(
                  assessedRequirement.type === 'building' &&
                    'whitespace-nowrap',
                )}
              >
                <Text>
                  {assessedRequirement.type === 'or' &&
                    assessedRequirement.requirements.map(
                      (alternative, index) => (
                        <Fragment key={alternative.id}>
                          {index > 0 && <> {t('or')} </>}
                          <span className="inline-block whitespace-nowrap">
                            <VillageBuildingLink
                              buildingId={alternative.buildingId}
                            />{' '}
                            <span
                              className={clsx(
                                !assessedRequirement.fulfilled &&
                                  'text-destructive',
                              )}
                            >
                              {t('level {{level}}', {
                                level: alternative.level,
                              })}
                            </span>
                          </span>
                        </Fragment>
                      ),
                    )}
                  {assessedRequirement.type === 'amount' &&
                    instanceAlreadyExists && (
                      <>
                        {t('Existing')}{' '}
                        <VillageBuildingLink buildingId={buildingId} />{' '}
                        <span
                          className={clsx(
                            !assessedRequirement.fulfilled &&
                              'text-destructive',
                          )}
                        >
                          {t('level {{level}} (max)', { level: maxLevel })}
                        </span>
                      </>
                    )}
                  {assessedRequirement.type === 'building' && (
                    <>
                      <VillageBuildingLink
                        buildingId={assessedRequirement.buildingId}
                      />{' '}
                      <span
                        className={clsx(
                          !assessedRequirement.fulfilled && 'text-destructive',
                        )}
                      >
                        {t('level {{level}}', {
                          level: assessedRequirement.level,
                        })}
                      </span>
                    </>
                  )}
                  {index !== requirementsToDisplay.length - 1 && ','}
                </Text>
              </li>
            </Fragment>
          ),
        )}
      </ul>
    </section>
  );
};

type BuildingCardActionsSectionProps = {
  buildingId: Building['id'];
  onBuildingConstruction: () => void;
};

const BuildingCardActionsConstruction = ({
  buildingId,
  onBuildingConstruction,
}: BuildingCardActionsSectionProps) => {
  const { t } = useTranslation();
  const { buildingFieldId } = use(BuildingFieldContext);
  const { getBuildingEventQueue } = use(CurrentVillageBuildingQueueContext);
  const { errorBag } = useBuildingConstructionErrorBag(
    buildingId,
    0,
    buildingFieldId,
  );
  const isScheduling = getBuildingEventQueue(buildingFieldId).length > 0;
  const visibleErrorBag = useErrorBagWithoutAffordabilityEta(errorBag);

  return (
    <>
      <Button
        data-testid="building-actions-construct-building-button"
        variant="default"
        size="fit"
        onClick={onBuildingConstruction}
        disabled={errorBag.length > 0}
      >
        {t(isScheduling ? 'Schedule' : 'Construct')}
      </Button>
      <ErrorBag errorBag={visibleErrorBag} />
    </>
  );
};

type BuildingCardActionsUpgradeProps = {
  onBuildingUpgrade: () => void;
  buildingLevel: number;
};

const BuildingCardActionsUpgrade = ({
  onBuildingUpgrade,
  buildingLevel,
}: BuildingCardActionsUpgradeProps) => {
  const { t } = useTranslation();
  const { buildingId } = use(BuildingCardContext);
  const { buildingFieldId } = use(BuildingFieldContext);
  const { getBuildingEventQueue } = use(CurrentVillageBuildingQueueContext);

  const { errorBag } = useBuildingConstructionErrorBag(
    buildingId,
    buildingLevel,
    buildingFieldId,
  );
  const isScheduling = getBuildingEventQueue(buildingFieldId).length > 0;
  const visibleErrorBag = useErrorBagWithoutAffordabilityEta(errorBag);

  return (
    <>
      <Button
        data-testid="building-actions-upgrade-building-button"
        variant="default"
        size="fit"
        onClick={onBuildingUpgrade}
        disabled={errorBag.length > 0}
      >
        {isScheduling
          ? t('Schedule upgrade to level {{level}}', {
              level: buildingLevel + 1,
            })
          : t('Upgrade to level {{level}}', { level: buildingLevel + 1 })}
      </Button>
      <ErrorBag errorBag={visibleErrorBag} />
    </>
  );
};

export const BuildingActions = () => {
  const {
    buildingId,
    building,
    buildingConstructionReadinessAssessment,
    shouldAllowUnmetRequirementsForScheduledConstruction,
  } = use(BuildingCardContext);
  const navigate = useNavigate();
  const tribe = useTribe();
  const {
    buildingFieldId,
    virtualLevel,
    doesBuildingExist,
    maxLevelByBuildingId,
    buildingIdsInQueue,
  } = use(BuildingFieldContext);
  const { preferences } = usePreferences();
  const {
    isOpen: isScheduledConstructionConfirmationOpen,
    openModal: openScheduledConstructionConfirmationModal,
    closeModal: closeScheduledConstructionConfirmationModal,
  } = useDialog();
  const { constructBuilding, upgradeBuilding } = useBuildingActions(
    buildingId,
    buildingFieldId,
  );
  const { isMaxLevel } = getBuildingDataForLevel(buildingId, virtualLevel);

  const navigateBack = async () => {
    await navigate('..', { relative: 'path' });
  };

  const { canBuild } =
    buildingConstructionReadinessAssessment ??
    assessBuildingRequirements({
      building,
      tribe,
      maxLevelByBuildingId,
      buildingIdsInQueue,
    });
  const shouldConfirmUnmetScheduledConstruction =
    !canBuild && shouldAllowUnmetRequirementsForScheduledConstruction;

  const queueBuildingConstruction = async () => {
    closeScheduledConstructionConfirmationModal();
    await navigateBack();
    startTransition(() => {
      constructBuilding();
    });
  };

  const onBuildingConstruction = async () => {
    if (shouldConfirmUnmetScheduledConstruction) {
      openScheduledConstructionConfirmationModal();
      return;
    }

    await queueBuildingConstruction();
  };

  const onBuildingUpgrade = async () => {
    if (preferences.isAutomaticNavigationAfterBuildingLevelChangeEnabled) {
      await navigateBack();
    }

    startTransition(() => {
      upgradeBuilding();
    });
  };

  if (!doesBuildingExist) {
    if (!canBuild && !shouldAllowUnmetRequirementsForScheduledConstruction) {
      return null;
    }

    return (
      <section className="flex flex-col gap-2">
        <BuildingCardActionsConstruction
          buildingId={buildingId}
          onBuildingConstruction={onBuildingConstruction}
        />
        <BuildingScheduledConstructionConfirmationDialog
          isOpen={isScheduledConstructionConfirmationOpen}
          onCancel={() => {
            closeScheduledConstructionConfirmationModal();
          }}
          onConfirm={queueBuildingConstruction}
        />
      </section>
    );
  }

  if (isMaxLevel) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2">
      <BuildingCardActionsUpgrade
        buildingLevel={virtualLevel}
        onBuildingUpgrade={onBuildingUpgrade}
      />
    </section>
  );
};
