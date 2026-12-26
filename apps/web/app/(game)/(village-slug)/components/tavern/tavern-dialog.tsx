import { clsx } from 'clsx';
import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImHammer } from 'react-icons/im';
import { LuLock, LuTrophy } from 'react-icons/lu';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from 'app/components/ui/dialog';
import { Progress } from 'app/components/ui/progress';
import { resolveCachedAssetUrl } from 'app/utils/pocket-asset-preloader';
import { CrackVaultGame } from './crack-vault-game';
import {
  getUnseenUnlockedAchievements,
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

const TAVERN_HEADER_ILLUSTRATION_PATH = '/illustrations/tavern-header.jpg';

const TavernTankardIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M10 13C10 10 13 8 18 8C23 8 27 10 27 13"
      fill="#FFFBEB"
      stroke="#D6C7A9"
      strokeWidth="1.5"
    />
    <circle
      cx="13"
      cy="11"
      r="3.5"
      fill="#FFFDF7"
    />
    <circle
      cx="19"
      cy="9.5"
      r="4"
      fill="#FFFDF7"
    />
    <circle
      cx="24.5"
      cy="11.5"
      r="3.2"
      fill="#FFFDF7"
    />
    <path
      d="M27 17H31.5C33.5 17 35 18.5 35 20.5V26.5C35 28.5 33.5 30 31.5 30H27"
      stroke="#926239"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <rect
      x="9"
      y="13"
      width="19"
      height="21"
      rx="3.5"
      fill="#9A5B2C"
      stroke="#4A2B13"
      strokeWidth="1.8"
    />
    <path
      d="M14 14V33M19 14V33M23.5 14V33"
      stroke="#75411B"
      strokeWidth="1.4"
      opacity="0.7"
    />
    <rect
      x="8.5"
      y="17"
      width="20"
      height="3"
      rx="1"
      fill="#52525B"
      stroke="#27272A"
      strokeWidth="1"
    />
    <rect
      x="8.5"
      y="28"
      width="20"
      height="3"
      rx="1"
      fill="#52525B"
      stroke="#27272A"
      strokeWidth="1"
    />
    <path
      d="M14 13.5C14 16 12.5 17 12.5 19"
      stroke="#FFFDF7"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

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
    <div className="shrink-0 px-4 pb-2">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs dark:border-[#34312B] dark:bg-[#22201D]">
        <div className="flex min-w-0 items-center gap-2">
          {illustrationSrc ? (
            <img
              src={illustrationSrc}
              alt=""
              aria-hidden="true"
              className="size-5 shrink-0 object-contain"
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
    </div>
  );
};

type TavernDialogBodyProps = {
  isOpen: boolean;
  activeView: 'games' | 'achievements';
  selectedGameId: TavernGameId;
  onSelectGame: (gameId: TavernGameId) => void;
};

const TavernDialogBody = ({
  isOpen,
  activeView,
  selectedGameId,
  onSelectGame,
}: TavernDialogBodyProps) => {
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const progressSnapshot = useTavernProgressSnapshot();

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

  if (activeView === 'achievements') {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-[1_0_auto] flex-col px-4 py-3.5">
          <TavernAchievementsList
            tavernState={tavernState}
            progressSnapshot={progressSnapshot}
            onPlayGame={onSelectGame}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-[1_0_auto] flex-col px-4 py-3.5">
        {isSelectedGameUnlocked ? (
          selectedGame.id === 'village-merge' ? (
            <VillageMergeGame isActive={isOpen && activeView === 'games'} />
          ) : selectedGame.id === 'tavern-dice' ? (
            <TavernDiceGame isActive={isOpen && activeView === 'games'} />
          ) : selectedGame.id === 'crack-vault' ? (
            <CrackVaultGame isActive={isOpen && activeView === 'games'} />
          ) : null
        ) : (
          <div className="mx-auto flex w-full max-w-[352px] min-w-0 flex-[1_0_auto] flex-col justify-center">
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
          </div>
        )}
      </div>
    </div>
  );
};

type TavernDialogContentInnerProps = {
  isOpen: boolean;
  initialTab: 'games' | 'achievements';
  initialGameId: TavernGameId;
};

const TavernDialogContentInner = ({
  isOpen,
  initialTab,
  initialGameId,
}: TavernDialogContentInnerProps) => {
  const { t } = useTranslation();
  const tavernState = useTavernState();
  const [activeView, setActiveView] = useState<'games' | 'achievements'>(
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
  const unseenCount = getUnseenUnlockedAchievements(tavernState).length;
  const headerBannerSrc = resolveCachedAssetUrl(
    TAVERN_HEADER_ILLUSTRATION_PATH,
  );

  const handleSelectGame = (gameId: TavernGameId) => {
    setSelectedGameId(gameId);
    setActiveView('games');
  };

  return (
    <>
      {/* Atmospheric Illustrated Header */}
      <div className="relative shrink-0 overflow-hidden px-4 pt-3.5 pb-3">
        <img
          src={headerBannerSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_62%] opacity-20 dark:opacity-90 select-none"
        />
        {/* Soft vignette for crisp text readability on left & right edges */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-r from-background via-background/60 to-background/95 dark:from-[#181715] dark:via-[#181715]/25 dark:to-[#181715]/88"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-transparent to-background dark:to-[#181715]"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <DialogTitle className="inline-flex items-center gap-2.5 font-serif text-2xl font-bold tracking-tight leading-none text-foreground">
            <TavernTankardIcon className="size-8 shrink-0 drop-shadow-xs" />
            <span>{t('Tavern')}</span>
          </DialogTitle>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={activeView === 'achievements'}
              aria-label={t('Achievements')}
              title={t('Achievements')}
              onClick={() =>
                setActiveView((current) =>
                  current === 'achievements' ? 'games' : 'achievements',
                )
              }
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold tabular-nums transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 dark:focus-visible:ring-[#F2B84B]/60',
                activeView === 'achievements'
                  ? 'bg-amber-500/18 text-amber-800 dark:bg-[#F2B84B]/18 dark:text-[#F2B84B]'
                  : 'text-foreground/90 hover:bg-foreground/10',
              )}
            >
              <LuTrophy className="size-4 text-amber-600 dark:text-[#F2B84B]" />
              <span>
                {unlockedCount}/{TAVERN_ACHIEVEMENTS.length}
              </span>
              {unseenCount > 0 && (
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                />
              )}
            </button>
            <span
              aria-hidden="true"
              className="h-4 w-px bg-foreground/15"
            />
            <DialogClose className="size-7 text-foreground/80 hover:text-foreground" />
          </div>
        </div>
      </div>

      {/* Optional compact active-build countdown strip */}
      <Suspense fallback={null}>
        <ActiveBuildStatusBanner />
      </Suspense>

      {/* Single sleek underline game navigation bar */}
      <nav
        aria-label={t('Tavern games')}
        className="grid shrink-0 grid-cols-3 border-b border-border/80 px-4 text-center dark:border-white/10"
      >
        {TAVERN_GAMES.map((game) => {
          const unlocked = isTavernGameUnlocked(tavernState, game.id);
          const isActive = activeView === 'games' && game.id === selectedGameId;

          return (
            <button
              key={game.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleSelectGame(game.id)}
              className={clsx(
                'relative inline-flex min-w-0 items-center justify-center gap-1 py-2.5 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/60 dark:focus-visible:ring-[#F2B84B]/60',
                isActive
                  ? 'text-amber-700 dark:text-[#F2B84B]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {!unlocked && <LuLock className="size-3 shrink-0 opacity-75" />}
              <span className="truncate">{t(game.name)}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 -bottom-px left-2 h-[2.5px] rounded-full bg-amber-600 dark:bg-[#F2B84B]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Game / Achievements body */}
      <Suspense fallback={<div className="flex-1" />}>
        <TavernDialogBody
          isOpen={isOpen}
          activeView={activeView}
          selectedGameId={selectedGameId}
          onSelectGame={handleSelectGame}
        />
      </Suspense>
    </>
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
  const popupRef = useRef<HTMLDivElement>(null);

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
        ref={popupRef}
        initialFocus={popupRef}
        position="center"
        hideCloseButton
        overlayClassName="backdrop-blur-xs"
        className="tavern-graphite flex! h-[min(43.5rem,calc(100dvh-2rem))]! max-h-[calc(100dvh-2rem)]! w-[min(27.5rem,calc(100vw-1rem))] flex-col gap-0! overflow-hidden! rounded-2xl! p-0! outline-none sm:h-[min(43.5rem,calc(100dvh-3rem))]! sm:max-h-[calc(100dvh-3rem)]! sm:max-w-[27.5rem]! dark:border-[#2E2C28] dark:bg-[#181715]"
      >
        {isOpen && (
          <TavernDialogContentInner
            key={`${initialTab}-${initialGameId}`}
            isOpen={isOpen}
            initialTab={initialTab}
            initialGameId={initialGameId}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
