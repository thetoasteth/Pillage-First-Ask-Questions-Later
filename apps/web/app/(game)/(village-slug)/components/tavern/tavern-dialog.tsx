import { clsx } from 'clsx';
import { Suspense, use, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImHammer } from 'react-icons/im';
import { LuDices, LuLock, LuTrophy } from 'react-icons/lu';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { Progress } from 'app/components/ui/progress';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { CrackVaultGame } from './crack-vault-game';
import {
  isAchievementUnlocked,
  isTavernGameUnlocked,
  TAVERN_ACHIEVEMENT_BY_ID,
  TAVERN_ACHIEVEMENTS,
  TAVERN_GAMES,
} from './tavern-achievements';
import { TavernAchievementsList } from './tavern-achievements-list';
import { TavernDiceGame } from './tavern-dice-game';
import {
  markAllTavernAchievementsSeen,
  useTavernState,
} from './tavern-storage';
import type { TavernGameId } from './tavern-types';
import { useTavernProgressSnapshot } from './use-tavern-progress';
import { VillageMergeGame } from './village-merge-game';

const ActiveBuildStatusBanner = () => {
  const { t } = useTranslation();
  const queueContext = use(CurrentVillageBuildingQueueContext);
  const buildingEvents = queueContext?.buildingEvents ?? [];
  const totalQueuedCount = queueContext?.buildingUpgradeEvents?.length ?? 0;

  const nextActiveBuild = useMemo(() => {
    let earliest: (typeof buildingEvents)[number] | null = null;
    for (const event of buildingEvents) {
      if (
        event.type !== 'buildingLevelChange' ||
        event.level <= event.previousLevel
      ) {
        continue;
      }
      if (
        !earliest ||
        event.startsAt + event.duration < earliest.startsAt + earliest.duration
      ) {
        earliest = event;
      }
    }
    return earliest;
  }, [buildingEvents]);

  if (!nextActiveBuild) {
    return null;
  }

  const illustrationSrc = getBuildingIllustrationSrc(
    nextActiveBuild.buildingId,
    { level: nextActiveBuild.level },
  );
  const additionalCount = Math.max(0, totalQueuedCount - 1);

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs dark:border-[#3C3C3A] dark:bg-[#262625]">
      <div className="flex min-w-0 items-center gap-2">
        {illustrationSrc ? (
          <img
            src={illustrationSrc}
            alt=""
            aria-hidden="true"
            className="size-6 shrink-0 object-contain"
          />
        ) : (
          <ImHammer className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="truncate font-medium text-foreground">
          {t(`BUILDINGS.${nextActiveBuild.buildingId}.NAME`)}{' '}
          <span className="text-muted-foreground">
            {t('Lv. {{level}}', { level: nextActiveBuild.level })}
          </span>
        </span>
        {additionalCount > 0 && (
          <span className="hidden sm:inline shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            +{additionalCount}
          </span>
        )}
      </div>
      <Countdown
        endsAt={nextActiveBuild.startsAt + nextActiveBuild.duration}
        className="shrink-0 font-semibold text-foreground"
      />
    </div>
  );
};

type TavernDialogBodyProps = {
  isOpen: boolean;
  initialTab: 'games' | 'achievements';
  initialGameId: TavernGameId;
};

const TavernDialogBody = ({
  isOpen,
  initialTab,
  initialGameId,
}: TavernDialogBodyProps) => {
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const progressSnapshot = useTavernProgressSnapshot();

  const [activeTab, setActiveTab] = useState<'games' | 'achievements'>(
    initialTab,
  );
  const [selectedGameId, setSelectedGameId] =
    useState<TavernGameId>(initialGameId);

  const unlockedCount = useMemo(
    () =>
      TAVERN_ACHIEVEMENTS.filter((achievement) =>
        isAchievementUnlocked(tavernState, achievement.id),
      ).length,
    [tavernState],
  );

  const selectedGame =
    TAVERN_GAMES.find((game) => game.id === selectedGameId) ?? TAVERN_GAMES[0]!;
  const isSelectedGameUnlocked = isTavernGameUnlocked(
    tavernState,
    selectedGame.id,
  );
  const unlockAchievement = TAVERN_ACHIEVEMENT_BY_ID.get(
    selectedGame.unlockAchievementId,
  );
  const unlockEvaluation = unlockAchievement?.evaluate(progressSnapshot);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      <ActiveBuildStatusBanner />

      <Tabs
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        value={activeTab}
        onValueChange={(value) =>
          setActiveTab(value === 'achievements' ? 'achievements' : 'games')
        }
      >
        <TabList className="w-full shrink-0 justify-start">
          <Tab
            value="games"
            className="flex-1 gap-1.5"
          >
            <LuDices className="size-4" />
            <span>{t('Games')}</span>
          </Tab>
          <Tab
            value="achievements"
            className="flex-1 gap-1.5"
          >
            <LuTrophy className="size-4" />
            <span>
              {t('Achievements')} ({unlockedCount}/{TAVERN_ACHIEVEMENTS.length})
            </span>
          </Tab>
        </TabList>

        <TabPanel
          value="games"
          className="mt-0 min-h-0 min-w-0 flex-1 overflow-y-auto border-none p-0 pt-2"
        >
          {TAVERN_GAMES.length > 1 && (
            <div className="mb-2 grid grid-cols-3 gap-1">
              {TAVERN_GAMES.map((game) => {
                const unlocked = isTavernGameUnlocked(tavernState, game.id);
                const selected = game.id === selectedGame.id;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => setSelectedGameId(game.id)}
                    className={clsx(
                      'inline-flex min-w-0 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-primary bg-primary/15 text-foreground shadow-2xs dark:border-[#7E7C76] dark:bg-[#32322F]'
                        : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground dark:border-[#3C3C3A] dark:bg-[#262625] dark:hover:bg-[#2F2F2D]',
                    )}
                  >
                    {!unlocked && <LuLock className="size-3 shrink-0" />}
                    <span className="truncate">{t(game.name)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isSelectedGameUnlocked ? (
            selectedGame.id === 'village-merge' ? (
              <VillageMergeGame isActive={isOpen && activeTab === 'games'} />
            ) : selectedGame.id === 'tavern-dice' ? (
              <TavernDiceGame isActive={isOpen && activeTab === 'games'} />
            ) : selectedGame.id === 'crack-vault' ? (
              <CrackVaultGame isActive={isOpen && activeTab === 'games'} />
            ) : null
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-muted/35 p-6 text-center">
              <div className="relative flex size-20 items-center justify-center rounded-2xl border border-border bg-card p-3 shadow-xs">
                <img
                  src={
                    getBuildingIllustrationSrc(
                      selectedGame.illustrationBuildingId,
                    ) ?? ''
                  }
                  alt={t(selectedGame.name)}
                  className="h-full w-full object-contain opacity-65 grayscale"
                />
                <span className="absolute -right-1.5 -bottom-1.5 flex size-7 items-center justify-center rounded-full border border-border bg-background shadow-xs">
                  <LuLock className="size-3.5 text-muted-foreground" />
                </span>
              </div>

              <div className="max-w-sm space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  {t(selectedGame.name)}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t(selectedGame.description)}
                </p>
              </div>

              {unlockAchievement && unlockEvaluation && (
                <div className="w-full max-w-xs space-y-1.5 rounded-lg border border-border bg-card p-3 text-left">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {t('Unlock: {{title}}', {
                        title: t(unlockAchievement.title),
                      })}
                    </span>
                    <span className="font-medium text-muted-foreground tabular-nums">
                      {unlockEvaluation.progressPercent}%
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t(unlockAchievement.description)}
                  </p>
                  <Progress
                    value={unlockEvaluation.progressPercent}
                    className="h-2"
                  />
                  <span className="block text-[11px] text-muted-foreground tabular-nums">
                    {unlockEvaluation.progressLabel}
                  </span>
                </div>
              )}
            </div>
          )}
        </TabPanel>

        <TabPanel
          value="achievements"
          className="mt-0 min-h-0 min-w-0 flex-1 overflow-y-auto border-none p-0 pt-2"
        >
          <TavernAchievementsList
            tavernState={tavernState}
            progressSnapshot={progressSnapshot}
            onPlayGame={(gameId) => {
              setSelectedGameId(gameId);
              setActiveTab('games');
            }}
          />
        </TabPanel>
      </Tabs>
    </div>
  );
};

type TavernDialogProps = {
  isOpen: boolean;
  initialTab?: 'games' | 'achievements';
  initialGameId?: TavernGameId;
  onOpenChange: (open: boolean) => void;
};

export const TavernDialog = ({
  isOpen,
  initialTab = 'games',
  initialGameId = 'village-merge',
  onOpenChange,
}: TavernDialogProps) => {
  const { t } = useTranslation();

  useEffect(() => {
    if (isOpen) {
      markAllTavernAchievementsSeen();
    }
  }, [isOpen]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        position="top"
        overlayClassName="backdrop-blur-xs"
        className="tavern-graphite flex! max-h-[calc(100dvh-2rem)]! w-[min(28rem,calc(100vw-1rem))] flex-col gap-2.5 overflow-hidden! p-3.5 sm:max-h-[calc(100dvh-5rem)]! sm:max-w-md! sm:p-4 dark:border-[#333331] dark:bg-[#1C1C1B]"
      >
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="inline-flex items-center gap-1.5 text-base">
            <span>{t('Tavern')}</span>
            <span aria-hidden="true">🍻</span>
          </DialogTitle>
        </DialogHeader>

        {isOpen && (
          <Suspense fallback={null}>
            <TavernDialogBody
              key={`${initialTab}-${initialGameId}`}
              isOpen={isOpen}
              initialTab={initialTab}
              initialGameId={initialGameId}
            />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  );
};
