import { clsx } from 'clsx';
import { use, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuCheck, LuTriangleAlert } from 'react-icons/lu';
import { getQuestRewards } from '@pillage-first/game-assets/utils/quests';
import type {
  Quest,
  QuestReward as QuestRewardType,
} from '@pillage-first/types/models/quest';
import type {
  ResourceBundle,
  Resources as VillageResources,
} from '@pillage-first/types/models/resource';
import {
  isHeroExperienceQuestReward,
  isQuestCollectable,
  isResourceQuestReward,
  wasQuestCollected,
} from '@pillage-first/utils/guards/quest';
import {
  getQuestTexts,
  groupQuestsById,
  type QuestGroup,
} from 'app/(game)/(village-slug)/(quests)/utils/quests';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useQuests } from 'app/(game)/(village-slug)/hooks/use-quests';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(village-slug)/providers/current-village-live-resources-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { useIntl } from 'app/hooks/use-intl';

type QuestStatusFilter = 'all' | 'collectable' | 'in-progress' | 'completed';

type QuestRewardProps = {
  reward: QuestRewardType;
};

const QuestReward = ({ reward }: QuestRewardProps) => {
  const { formatNumber } = useIntl();
  if (isResourceQuestReward(reward)) {
    const { amount } = reward;
    return <Resources resources={[amount, amount, amount, amount]} />;
  }

  if (isHeroExperienceQuestReward(reward)) {
    return (
      <span className="tabular-nums">{formatNumber(reward.amount)} XP</span>
    );
  }

  // TODO: Add hero items reward
  if (reward.type === 'culture-points') {
    return (
      <span className="tabular-nums">{formatNumber(reward.amount)} CP</span>
    );
  }

  return null;
};

type QuestProgressMeterProps = {
  stages: QuestProgressStage[];
  label: string;
  currentStepIndex?: number;
};

type QuestProgressStage = 'completed' | 'current' | 'upcoming';

const getQuestProgressStages = (quests: Quest[]): QuestProgressStage[] => {
  const currentQuestIndex = quests.findIndex(
    (quest) => quest.collectedAt === null,
  );

  return quests.map((quest, index) => {
    if (quest.collectedAt !== null) {
      return 'completed';
    }

    if (index === currentQuestIndex) {
      return 'current';
    }

    return 'upcoming';
  });
};

const questProgressStageStyles: Record<QuestProgressStage, string> = {
  completed: 'bg-success',
  current: 'bg-warning',
  upcoming: 'bg-muted',
};

const QuestProgressMeter = ({
  stages,
  label,
  currentStepIndex,
}: QuestProgressMeterProps) => {
  const { t } = useTranslation();
  const totalQuests = stages.length;

  if (totalQuests === 0) {
    return null;
  }

  const completedQuests = stages.filter(
    (stage) => stage === 'completed',
  ).length;

  // Each segment is one tier of the quest chain (e.g. level 1 → 2 → 3 …).
  // A tier counts as completed once its reward has been collected.
  const currentStageIndex =
    currentStepIndex !== undefined && currentStepIndex >= 0
      ? currentStepIndex
      : stages.indexOf('current');
  const stepLabel =
    currentStageIndex === -1
      ? t('All {{total}} steps done', { total: totalQuests })
      : t('Step {{current}} of {{total}}', {
          current: currentStageIndex + 1,
          total: totalQuests,
        });
  const stepTooltip = t(
    'Quest chain: {{completed}} of {{total}} steps collected. Progress above refers to the current step only.',
    { completed: completedQuests, total: totalQuests },
  );

  const segmentIds = Array.from(
    { length: totalQuests },
    (_, index) => `quest-progress-segment-${index + 1}`,
  );

  return (
    <div
      className="flex w-full items-center gap-2"
      title={stepTooltip}
    >
      <div
        aria-label={label}
        aria-valuetext={stepTooltip}
        aria-valuemax={totalQuests}
        aria-valuemin={0}
        aria-valuenow={completedQuests}
        className="grid h-2 w-full flex-1 gap-0.5 overflow-hidden rounded-full"
        role="progressbar"
        style={{
          gridTemplateColumns: `repeat(${totalQuests}, minmax(0, 1fr))`,
        }}
      >
        {stages.map((stage, index) => (
          <div
            className={clsx('flex flex-1', questProgressStageStyles[stage])}
            key={segmentIds[index]}
          />
        ))}
      </div>
      <Text className="shrink-0 text-xs tabular-nums text-muted-foreground">
        {stepLabel}
      </Text>
    </div>
  );
};

type QuestListItemProps = {
  quest: Quest;
  questGroup: QuestGroup;
  showRewards: boolean;
  isCompletedView?: boolean;
  isPending: boolean;
  currentResources: VillageResources;
  warehouseCapacity: number;
  granaryCapacity: number;
  onComplete: (questId: Quest['id']) => void;
};

const QuestListItem = ({
  quest,
  questGroup,
  showRewards,
  isCompletedView = false,
  isPending,
  currentResources,
  warehouseCapacity,
  granaryCapacity,
  onComplete,
}: QuestListItemProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const isCollectable = isQuestCollectable(quest);
  const isCollected = wasQuestCollected(quest);
  const isDone = isCollectable || isCollected || questGroup.allCollected;
  const { title, description, count: target } = getQuestTexts(quest.id, t);

  const rewards = getQuestRewards(quest.id);
  const stages = getQuestProgressStages(questGroup.quests);
  const stepIndex = questGroup.quests.findIndex(
    (groupQuest) => groupQuest.id === quest.id,
  );

  const resourceRewardAmount = useMemo(() => {
    let total = 0;
    for (const reward of rewards) {
      if (isResourceQuestReward(reward)) {
        total += reward.amount;
      }
    }
    return total;
  }, [rewards]);

  const overflowBundle: ResourceBundle = useMemo(() => {
    if (!isCollectable || resourceRewardAmount <= 0) {
      return [0, 0, 0, 0];
    }

    const { wood, clay, iron, wheat } = currentResources;
    return [
      Math.max(0, Math.floor(wood + resourceRewardAmount - warehouseCapacity)),
      Math.max(0, Math.floor(clay + resourceRewardAmount - warehouseCapacity)),
      Math.max(0, Math.floor(iron + resourceRewardAmount - warehouseCapacity)),
      Math.max(0, Math.floor(wheat + resourceRewardAmount - granaryCapacity)),
    ];
  }, [
    isCollectable,
    resourceRewardAmount,
    currentResources,
    warehouseCapacity,
    granaryCapacity,
  ]);

  const totalOverflow =
    overflowBundle[0] +
    overflowBundle[1] +
    overflowBundle[2] +
    overflowBundle[3];
  const hasStorageOverflow = totalOverflow > 0;

  return (
    <div
      className={clsx(
        'relative rounded-lg border p-3 shadow-xs transition-colors',
        isCollectable
          ? 'border-primary/40 bg-primary/5'
          : isCollected || questGroup.allCollected
            ? 'border-border bg-muted/30 opacity-80'
            : 'border-border bg-card',
      )}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-2 w-full">
          <SectionHeader
            title={
              <div className="flex items-center gap-1.5">
                <Text className="font-semibold">{title}</Text>
                {isDone && (
                  <LuCheck
                    aria-label={t('Quest completed')}
                    className="size-4 shrink-0 text-success"
                  />
                )}
              </div>
            }
          >
            <InformationPopover
              ariaLabel={t('Quest rewards')}
              contentClassName="w-80 max-w-[calc(100vw-2rem)] sm:w-96"
            >
              <ul className="mt-2 flex max-h-80 flex-col gap-2.5 overflow-y-auto">
                {questGroup.quests.map((levelQuest, index) => {
                  const stage = stages[index];

                  return (
                    <li
                      className={clsx(
                        'flex flex-col gap-1 rounded-md border p-2',
                        stage === 'current'
                          ? 'border-primary/40 bg-primary/5'
                          : stage === 'completed'
                            ? 'border-border bg-muted/40'
                            : 'border-border/60 bg-background/50 opacity-75',
                      )}
                      key={levelQuest.id}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Text className="text-sm font-medium">
                          {getQuestTexts(levelQuest.id, t).title}
                        </Text>
                        {stage === 'completed' && (
                          <Badge
                            variant="successive"
                            className="shrink-0"
                          >
                            <LuCheck className="size-3" />
                            {t('Completed')}
                          </Badge>
                        )}
                        {stage === 'current' && (
                          <Badge
                            variant="default"
                            className="shrink-0"
                          >
                            {t('Current')}
                          </Badge>
                        )}
                        {stage === 'upcoming' && (
                          <Badge
                            variant="outline"
                            className="shrink-0 text-muted-foreground"
                          >
                            {t('Upcoming')}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {getQuestRewards(levelQuest.id).map((reward) => (
                          <QuestReward
                            key={reward.type}
                            reward={reward}
                          />
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </InformationPopover>
          </SectionHeader>
          <Text className="text-sm">{description}</Text>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <Text className="text-muted-foreground text-sm">
              {!isCompletedView && stages.length > 1
                ? t('Current step progress')
                : t('Progress')}{' '}
              <span className="inline-block font-semibold tabular-nums text-foreground">
                {formatNumber(
                  isDone ? target : Math.min(quest.progress, target),
                )}
                /{formatNumber(target)}
              </span>
            </Text>
            {isCompletedView && stages.length > 1 && stepIndex !== -1 && (
              <Text className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {t('Step {{current}} of {{total}}', {
                  current: stepIndex + 1,
                  total: stages.length,
                })}
              </Text>
            )}
          </div>
          {!isCompletedView && stages.length > 1 && (
            <QuestProgressMeter
              label={t('Quest chain progress')}
              stages={stages}
              currentStepIndex={isCollectable ? stepIndex : undefined}
            />
          )}
          {showRewards && (
            <div className="inline-flex items-center gap-2 flex-wrap text-sm">
              <Text className="font-medium">{t('Reward')}:</Text>

              {rewards.map((reward) => (
                <QuestReward
                  key={reward.type}
                  reward={reward}
                />
              ))}
            </div>
          )}
          {hasStorageOverflow && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-300">
              <LuTriangleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <span>
                {t(
                  'Storage overflow warning: collecting now will exceed warehouse or granary capacity and waste {{amount}} resources.',
                  { amount: formatNumber(totalOverflow) },
                )}
              </span>
            </div>
          )}
        </div>

        {isCollectable &&
          (hasStorageOverflow ? (
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    className="self-end"
                    variant="default"
                    disabled={isPending}
                    type="button"
                    size="fit"
                  >
                    {t('Collect reward')}
                  </Button>
                }
              />
              <PopoverContent
                align="end"
                className="w-72 max-w-[calc(100vw-2rem)] p-3 text-left"
              >
                <div className="flex flex-col gap-2.5">
                  <Text className="text-sm font-semibold">
                    {t('Collect despite storage overflow?')}
                  </Text>
                  <Text className="text-xs text-muted-foreground">
                    {t(
                      'Collecting this reward now will waste {{amount}} resources that do not fit in your storage.',
                      { amount: formatNumber(totalOverflow) },
                    )}
                  </Text>
                  <div className="flex justify-end gap-2">
                    <PopoverClose
                      render={
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                        >
                          {t('Cancel')}
                        </Button>
                      }
                    />
                    <PopoverClose
                      render={
                        <Button
                          size="sm"
                          variant="default"
                          disabled={isPending}
                          type="button"
                          onClick={() => onComplete(quest.id)}
                        >
                          {t('Collect anyway')}
                        </Button>
                      }
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          ) : (
            <Button
              className="self-end"
              variant="default"
              disabled={isPending}
              onClick={() => onComplete(quest.id)}
              type="button"
              size="fit"
            >
              {t('Collect reward')}
            </Button>
          ))}
      </div>
    </div>
  );
};

type QuestListProps = {
  quests: Quest[];
};

export const QuestList = ({ quests }: QuestListProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { completeQuest, isCollectingQuest } = useQuests();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { computedWarehouseCapacityEffect, computedGranaryCapacityEffect } =
    use(CurrentVillageComputedEffectsContext);
  const [statusFilter, setStatusFilter] = useState<QuestStatusFilter>('all');

  const warehouseCapacity = computedWarehouseCapacityEffect.total;
  const granaryCapacity = computedGranaryCapacityEffect.total;

  const {
    allQuestGroupsToShow,
    collectableQuests,
    inProgressQuestGroups,
    completedQuests,
  } = useMemo(() => {
    const grouped = groupQuestsById(quests);

    const sortedGroups = grouped.toSorted((a, b) => {
      // Group with collectable quests should come first
      if (a.hasCollectible && !b.hasCollectible) {
        return -1;
      }
      if (!a.hasCollectible && b.hasCollectible) {
        return 1;
      }

      // Group with all quests collected should go last
      if (a.allCollected && !b.allCollected) {
        return 1;
      }
      if (!a.allCollected && b.allCollected) {
        return -1;
      }

      return 0;
    });

    const allGroups: { quest: Quest; questGroup: QuestGroup }[] = [];
    const collectable: { quest: Quest; questGroup: QuestGroup }[] = [];
    const inProgress: { quest: Quest; questGroup: QuestGroup }[] = [];
    const completed: { quest: Quest; questGroup: QuestGroup }[] = [];

    for (const sortedGroup of sortedGroups) {
      const firstUncollectedQuest = sortedGroup.quests.find(
        (quest) => !wasQuestCollected(quest),
      );
      const quest = firstUncollectedQuest ?? sortedGroup.quests.at(-1);

      if (quest) {
        allGroups.push({ quest, questGroup: sortedGroup });

        if (!sortedGroup.hasCollectible && !sortedGroup.allCollected) {
          inProgress.push({ quest, questGroup: sortedGroup });
        }
      }

      for (const groupQuest of sortedGroup.quests) {
        if (isQuestCollectable(groupQuest)) {
          collectable.push({ quest: groupQuest, questGroup: sortedGroup });
        } else if (wasQuestCollected(groupQuest)) {
          completed.push({ quest: groupQuest, questGroup: sortedGroup });
        }
      }
    }

    completed.sort(
      (a, b) => (b.quest.collectedAt ?? 0) - (a.quest.collectedAt ?? 0),
    );

    return {
      allQuestGroupsToShow: allGroups,
      collectableQuests: collectable,
      inProgressQuestGroups: inProgress,
      completedQuests: completed,
    };
  }, [quests]);

  const counts = {
    all: allQuestGroupsToShow.length,
    collectable: collectableQuests.length,
    inProgress: inProgressQuestGroups.length,
    completed: completedQuests.length,
  };

  const filteredQuestGroups = useMemo(() => {
    switch (statusFilter) {
      case 'all':
        return allQuestGroupsToShow;
      case 'collectable':
        return collectableQuests;
      case 'in-progress':
        return inProgressQuestGroups;
      case 'completed':
        return completedQuests;
    }
  }, [
    allQuestGroupsToShow,
    collectableQuests,
    completedQuests,
    inProgressQuestGroups,
    statusFilter,
  ]);

  const pagination = usePagination<{ quest: Quest; questGroup: QuestGroup }>(
    filteredQuestGroups,
    10,
  );

  const filterOptions: Array<{
    value: QuestStatusFilter;
    label: string;
    count: number;
  }> = [
    { value: 'all', label: t('All'), count: counts.all },
    {
      value: 'collectable',
      label: t('Collectable'),
      count: counts.collectable,
    },
    { value: 'in-progress', label: t('In progress'), count: counts.inProgress },
    { value: 'completed', label: t('Completed'), count: counts.completed },
  ];

  return (
    <div className="flex flex-col gap-3">
      <fieldset
        aria-label={t('Filter quests')}
        className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0"
      >
        {filterOptions.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={statusFilter === option.value ? 'default' : 'outline'}
            className="h-8 gap-1.5 px-2.5 text-xs"
            aria-pressed={statusFilter === option.value}
            onClick={() => {
              setStatusFilter(option.value);
              pagination.setPage(1);
            }}
          >
            <span>{option.label}</span>
            <span className="tabular-nums opacity-75">
              ({formatNumber(option.count)})
            </span>
          </Button>
        ))}
      </fieldset>

      {pagination.currentPageItems.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 py-8 text-center text-sm text-muted-foreground">
          {t('No quests match this filter.')}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {pagination.currentPageItems.map(({ quest, questGroup }) => (
            <QuestListItem
              key={quest.id}
              quest={quest}
              questGroup={questGroup}
              showRewards={!wasQuestCollected(quest)}
              isCompletedView={statusFilter === 'completed'}
              isPending={isCollectingQuest}
              currentResources={currentResources}
              warehouseCapacity={warehouseCapacity}
              granaryCapacity={granaryCapacity}
              onComplete={(questId) => completeQuest({ questId })}
            />
          ))}
        </div>
      )}

      {pagination.pageCount > 1 && (
        <div className="flex w-full justify-end">
          <Pagination {...pagination} />
        </div>
      )}
    </div>
  );
};
