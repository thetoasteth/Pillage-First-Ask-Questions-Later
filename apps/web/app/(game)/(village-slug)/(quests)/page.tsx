import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LuCheck, LuDices, LuLock, LuSparkles } from 'react-icons/lu';
import { partition } from '@pillage-first/utils/array';
import { isQuestCollectable } from '@pillage-first/utils/guards/quest';
import { QuestList } from 'app/(game)/(village-slug)/(quests)/components/quest-list';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import {
  getUnseenUnlockedAchievements,
  isTavernGameUnlocked,
  TAVERN_ACHIEVEMENT_BY_ID,
  TAVERN_GAMES,
} from 'app/(game)/(village-slug)/components/tavern/tavern-achievements';
import { TavernAchievementsList } from 'app/(game)/(village-slug)/components/tavern/tavern-achievements-list';
import {
  markAllTavernAchievementsSeen,
  openVillageTavern,
  useTavernState,
} from 'app/(game)/(village-slug)/components/tavern/tavern-storage';
import { useTavernProgressSnapshot } from 'app/(game)/(village-slug)/components/tavern/use-tavern-progress';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { useQuests } from 'app/(game)/(village-slug)/hooks/use-quests';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Progress } from 'app/components/ui/progress';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { useIntl } from 'app/hooks/use-intl';

const tabs = ['default', 'global', 'tavern'];

const TavernQuestsSection = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const progressSnapshot = useTavernProgressSnapshot();

  useEffect(() => {
    markAllTavernAchievementsSeen();
  }, []);

  return (
    <Section>
      <SectionContent>
        <SectionHeader
          title={<Text as="h2">{t('Tavern & Achievements')}</Text>}
        >
          <InformationPopover ariaLabel={t('Tavern')}>
            <Text>
              {t(
                'Optional milestones shared across worlds on this browser. Reach milestones to unlock Tavern mini-games you can play while waiting on builds.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent className="space-y-4">
        <div className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('Unlockable mini-games')}
          </h3>
          <ul className="space-y-2.5">
            {TAVERN_GAMES.map((game) => {
              const unlocked = isTavernGameUnlocked(tavernState, game.id);
              const unlockAchievement = TAVERN_ACHIEVEMENT_BY_ID.get(
                game.unlockAchievementId,
              );
              const evaluation = unlockAchievement?.evaluate(progressSnapshot);
              const illustrationSrc = getBuildingIllustrationSrc(
                game.illustrationBuildingId,
              );

              return (
                <li
                  key={game.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="relative flex size-14 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/50 p-1.5">
                      {illustrationSrc && (
                        <img
                          src={illustrationSrc}
                          alt={t(game.name)}
                          className={
                            unlocked
                              ? 'h-full w-full object-contain'
                              : 'h-full w-full object-contain opacity-65 grayscale'
                          }
                        />
                      )}
                      {!unlocked && (
                        <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-border bg-background shadow-xs">
                          <LuLock className="size-3 text-muted-foreground" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {t(game.name)}
                        </span>
                        {unlocked ? (
                          <Badge
                            variant="successive"
                            className="text-[10px] px-1.5 py-0"
                          >
                            <LuCheck className="size-3" />
                            {t('Unlocked')}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 text-muted-foreground"
                          >
                            <LuSparkles className="size-3" />
                            {t('Unlockable')}
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground leading-snug">
                        {t(game.description)}
                      </p>

                      {unlocked ? (
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {game.id === 'tavern-dice'
                            ? t('Wins: {{wins}} · Best turn: {{best}}', {
                                wins: formatNumber(
                                  tavernState.tavernDice.gamesWon,
                                ),
                                best: formatNumber(
                                  tavernState.tavernDice.bestTurn,
                                ),
                              })
                            : game.id === 'crack-vault'
                              ? t(
                                  'Cracked: {{wins}} · Best streak: {{streak}}',
                                  {
                                    wins: formatNumber(
                                      tavernState.crackVault.gamesWon,
                                    ),
                                    streak: formatNumber(
                                      tavernState.crackVault.bestStreak,
                                    ),
                                  },
                                )
                              : t(
                                  'Best score: {{score}} · Highest tile: {{tile}}',
                                  {
                                    score: formatNumber(
                                      tavernState.villageMerge.bestScore,
                                    ),
                                    tile:
                                      tavernState.villageMerge.highestTile || 0,
                                  },
                                )}
                        </p>
                      ) : (
                        unlockAchievement &&
                        evaluation && (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium text-foreground/90">
                                {t('Unlock via {{title}}:', {
                                  title: t(unlockAchievement.title),
                                })}{' '}
                                <span className="font-normal text-muted-foreground">
                                  {t(unlockAchievement.description)}
                                </span>
                              </span>
                            </div>
                            <Progress
                              value={evaluation.progressPercent}
                              className="h-1.5"
                            />
                            <span className="block text-[11px] text-muted-foreground tabular-nums">
                              {evaluation.progressLabel}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {unlocked && (
                    <Button
                      variant="confirm"
                      size="sm"
                      className="shrink-0 self-start sm:self-center"
                      onClick={() =>
                        openVillageTavern({ tab: 'games', gameId: game.id })
                      }
                    >
                      <LuDices className="size-4" />
                      <span>{t('Play')}</span>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <TavernAchievementsList
          tavernState={tavernState}
          progressSnapshot={progressSnapshot}
          onPlayGame={(gameId) => openVillageTavern({ tab: 'games', gameId })}
        />
      </SectionContent>
    </Section>
  );
};

const QuestsPage = () => {
  const { formatNumber } = useIntl();
  const pageTitleSuffix = useGamePageTitleSuffix();

  const { currentVillage } = useCurrentVillage();
  const { t } = useTranslation();
  const { quests } = useQuests();
  const tavernState = useTavernState();

  const { tabIndex, navigateToTab } = useTabParam(tabs);

  const [villageQuests, globalQuests] = useMemo(() => {
    return partition(quests, (quest) => quest.scope === 'village');
  }, [quests]);

  const collectableVillageQuestCount = useMemo(
    () => villageQuests.filter(isQuestCollectable).length,
    [villageQuests],
  );
  const collectableGlobalQuestCount = useMemo(
    () => globalQuests.filter(isQuestCollectable).length,
    [globalQuests],
  );
  const unseenTavernCount = getUnseenUnlockedAchievements(tavernState).length;

  const title = `${t('Quests')} | ${pageTitleSuffix}`;

  return (
    <PageContents>
      <title>{title}</title>
      <SectionHeader title={<Text as="h1">{t('Quests')}</Text>}>
        <InformationPopover ariaLabel={t('Quests')}>
          <Text>
            {t(
              'This is a categorized overview of available quests. Quests are divided into village-specific and global tasks, each with multiple levels to complete. Rewards vary from resources, hero experience, troops and hero items. Reward is added immediately on collection.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <Tabs
        value={tabs[tabIndex] ?? tabs[0]}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          <Tab value="default">
            <span>{t('Village')}</span>
            {collectableVillageQuestCount > 0 && (
              <Badge
                variant="default"
                className="ml-1.5 tabular-nums"
              >
                {formatNumber(collectableVillageQuestCount)}
              </Badge>
            )}
          </Tab>
          <Tab value="global">
            <span>{t('Global')}</span>
            {collectableGlobalQuestCount > 0 && (
              <Badge
                variant="default"
                className="ml-1.5 tabular-nums"
              >
                {formatNumber(collectableGlobalQuestCount)}
              </Badge>
            )}
          </Tab>
          <Tab value="tavern">
            <span>{t('Tavern')}</span>
            {unseenTavernCount > 0 && (
              <Badge
                variant="successive"
                className="ml-1.5 tabular-nums"
              >
                {formatNumber(unseenTavernCount)}
              </Badge>
            )}
          </Tab>
        </TabList>
        <TabPanel value="default">
          <Section>
            <SectionContent>
              <SectionHeader
                title={
                  <Text as="h2">
                    {t('Quests for village "{{villageName}}"', {
                      villageName: currentVillage.name,
                    })}
                  </Text>
                }
              >
                <InformationPopover
                  ariaLabel={t('Quests for village "{{villageName}}"', {
                    villageName: currentVillage.name,
                  })}
                >
                  <Text>
                    {t(
                      'These quests are tied to the current village and can only be progressed in current village.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </SectionContent>
            <SectionContent>
              <QuestList quests={villageQuests} />
            </SectionContent>
          </Section>
        </TabPanel>
        <TabPanel value="global">
          <Section>
            <SectionContent>
              <SectionHeader title={<Text as="h2">{t('Global quests')}</Text>}>
                <InformationPopover ariaLabel={t('Global quests')}>
                  <Text>
                    {t(
                      'These quests are not tied to any village and are progressed in all villages.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </SectionContent>
            <SectionContent>
              <QuestList quests={globalQuests} />
            </SectionContent>
          </Section>
        </TabPanel>
        <TabPanel value="tavern">
          <TavernQuestsSection />
        </TabPanel>
      </Tabs>
    </PageContents>
  );
};

export default QuestsPage;
