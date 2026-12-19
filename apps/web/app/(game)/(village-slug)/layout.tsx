import { useHotkeys } from '@mantine/hooks';
import { clsx } from 'clsx';
import {
  type ComponentProps,
  Fragment,
  memo,
  type PropsWithChildren,
  type ReactNode,
  Suspense,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { CiCircleList } from 'react-icons/ci';
import { FaHome } from 'react-icons/fa';
import { FaGithub, FaSkull } from 'react-icons/fa6';
import { GiWheat } from 'react-icons/gi';
import { GoGraph } from 'react-icons/go';
import { HiStar } from 'react-icons/hi2';
import {
  LuBookMarked,
  LuChevronLeft,
  LuChevronRight,
  LuDices,
  LuKeyboard,
  LuMoon,
  LuScrollText,
  LuSun,
} from 'react-icons/lu';
import { MdFace, MdOutlineHolidayVillage, MdSettings } from 'react-icons/md';
import { PiListChecks, PiPathBold } from 'react-icons/pi';
import { RiAuctionLine } from 'react-icons/ri';
import { RxExit } from 'react-icons/rx';
import {
  TbDotsVertical,
  TbGrave2,
  TbMap2,
  TbShield,
  TbShoe,
} from 'react-icons/tb';
import {
  Link,
  NavLink,
  type NavLinkProps,
  Outlet,
  type ShouldRevalidateFunction,
  useLocation,
  useNavigate,
} from 'react-router';
import {
  calculateHeroAttributePoints,
  calculateHeroLevel,
} from '@pillage-first/game-assets/utils/hero';
import type { Resource } from '@pillage-first/types/models/resource';
import { formatNumber } from '@pillage-first/utils/format';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/+types/layout';
import { ConstructionQueue } from 'app/(game)/(village-slug)/components/construction-queue';
import { DeveloperToolsButton } from 'app/(game)/(village-slug)/components/developer-tools-button';
import {
  PocketSyncHud,
  PocketSyncStatusDot,
} from 'app/(game)/(village-slug)/components/pocket-sync-indicator';
import { PreferencesUpdater } from 'app/(game)/(village-slug)/components/preferences-updater';
import { ResourceCounter } from 'app/(game)/(village-slug)/components/resource-counter';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { getUnseenUnlockedAchievements } from 'app/(game)/(village-slug)/components/tavern/tavern-achievements';
import { TavernDialog } from 'app/(game)/(village-slug)/components/tavern/tavern-dialog';
import {
  type OpenTavernRequest,
  subscribeToTavernOpenRequests,
  useTavernState,
} from 'app/(game)/(village-slug)/components/tavern/tavern-storage';
import { TavernAchievementWatcher } from 'app/(game)/(village-slug)/components/tavern/tavern-watcher';
import { TrainingQueue } from 'app/(game)/(village-slug)/components/training-queue';
import { TroopList } from 'app/(game)/(village-slug)/components/troop-list';
import { TroopMovements } from 'app/(game)/(village-slug)/components/troop-movements';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useCenterHorizontally } from 'app/(game)/(village-slug)/hooks/dom/use-center-horizontally';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useVillageSwitchNavigation } from 'app/(game)/(village-slug)/hooks/routes/use-village-switch-navigation';
import { useCollectableQuestCount } from 'app/(game)/(village-slug)/hooks/use-collectable-quest-count';
import { useCountdown } from 'app/(game)/(village-slug)/hooks/use-countdown';
import { useCulturePointsProgress } from 'app/(game)/(village-slug)/hooks/use-culture-points-progress';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useHeroAdventures } from 'app/(game)/(village-slug)/hooks/use-hero-adventures';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { useUnreadReportCount } from 'app/(game)/(village-slug)/hooks/use-unread-report-count';
import { CurrentVillageBuildingQueueContextProvider } from 'app/(game)/(village-slug)/providers/current-village-building-queue-provider';
import { CurrentVillageComputedEffectsContext } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-context';
import { CurrentVillageComputedEffectsProvider } from 'app/(game)/(village-slug)/providers/current-village-computed-effects-provider';
import { CurrentVillageLiveResourcesProvider } from 'app/(game)/(village-slug)/providers/current-village-live-resources-provider';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';
import { GameLayoutProvider } from 'app/(game)/(village-slug)/providers/game-layout-provider';
import { VillageSlugProvider } from 'app/(game)/(village-slug)/providers/village-slug-provider';
import { GameStartupContentReady } from 'app/(game)/components/game-startup-splash';
import { Icon } from 'app/components/icon';
import {
  POCKETS_EDITION_REPO_URL,
  PocketsEditionBadge,
  PocketsIcon,
  UPSTREAM_REPO_URL,
  UpstreamAttributionLink,
} from 'app/components/pockets-brand';
import { Text } from 'app/components/text';
import { Tooltip } from 'app/components/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuBareTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'app/components/ui/dropdown-menu';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { Separator } from 'app/components/ui/separator';
import { Spinner } from 'app/components/ui/spinner';
import { useDialog } from 'app/hooks/use-dialog';
import { useIntl } from 'app/hooks/use-intl';
import { CookieContext } from 'app/providers/cookie-context';
import { setCookie, UI_COLOR_SCHEME_COOKIE_NAME } from 'app/utils/device';
import { lazyWithRetry } from 'app/utils/imports';
import {
  preloadMapTileAssetsIfNeeded,
  preloadTribeIllustrationsIfNeeded,
} from 'app/utils/pocket-asset-preloader';
import { formatDuration } from 'app/utils/time';

const DeveloperToolsConsole = lazyWithRetry(async () => ({
  default: (
    await import('app/(game)/(village-slug)/components/developer-tools-console')
  ).DeveloperToolsConsole,
}));

const TOOLTIP_DELAY_SHOW = 500;

type CounterProps = {
  counter?: number;
};

const Counter = ({ counter }: CounterProps) => {
  if (!counter) {
    return null;
  }

  return (
    <span className="absolute size-5 lg:size-5.5 text-2xs lg:text-xs font-semibold tabular-nums bg-primary text-primary-foreground z-10 -top-1.5 lg:-top-0.5 -right-1.5 lg:-right-2 rounded-full ring-2 ring-card shadow-sm inline-flex justify-center items-center">
      {counter > 99 ? '99' : counter}
    </span>
  );
};

const ReportsCounter = () => {
  const count = useUnreadReportCount();
  return <Counter counter={count} />;
};

const AdventurePointsCounter = () => {
  const { available } = useHeroAdventures();
  const { hero } = useHero();

  if (hero.status.type !== 'stationed') {
    return null;
  }

  return <Counter counter={available} />;
};

const QuestsCounter = () => {
  const { collectableQuestCount } = useCollectableQuestCount();
  return <Counter counter={collectableQuestCount} />;
};

type NavigationSideItemProps = ComponentProps<'span'> & {
  counter?: ReactNode;
  isActive?: boolean;
};

const NavigationSideItem = ({
  children,
  className,
  counter,
  isActive = false,
  ...rest
}: PropsWithChildren<NavigationSideItemProps>) => {
  return (
    <span className="relative inline-flex">
      {counter}
      <span
        data-tooltip-id="general-tooltip"
        data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
        data-tooltip-class-name="hidden lg:flex"
        className={clsx(
          isActive
            ? 'bg-primary/10 text-primary border-primary ring-2 ring-primary/30 lg:from-primary/20 lg:to-primary/5 lg:border-primary'
            : 'bg-card hover:bg-accent text-foreground border-border lg:border-border/90 lg:bg-linear-to-b lg:from-card lg:to-muted/60 lg:hover:from-card lg:hover:to-accent',
          'flex items-center justify-center shadow-sm hover:shadow-md rounded-lg px-3 py-2 border relative',
          'transition-[background-color,border-color,box-shadow,transform] active:scale-95',
          'lg:size-11 lg:p-0 lg:rounded-full',
          className,
        )}
        {...rest}
      >
        <span
          className={clsx(
            'lg:size-9 lg:rounded-full lg:border flex items-center justify-center',
            isActive
              ? 'lg:bg-card lg:border-primary/40'
              : 'lg:bg-card lg:border-border/50',
          )}
        >
          {children}
        </span>
      </span>
    </span>
  );
};

const DesktopPopulation = () => {
  const { t } = useTranslation();
  const { computedWheatProductionEffect } = use(
    CurrentVillageComputedEffectsContext,
  );

  const { population } = computedWheatProductionEffect;

  return (
    <Link
      to="statistics"
      aria-label={`${t('Population')}: ${formatNumber(population)}`}
      data-tooltip-id="general-tooltip"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={`${t('Population')}: ${formatNumber(population)}`}
      className="flex h-full gap-1.5 justify-center items-center px-2 xl:px-3 shrink-0 transition-colors hover:bg-accent/70"
    >
      <Icon
        type="population"
        shouldShowTooltip={false}
        className="min-w-4"
      />
      <span className="text-foreground text-sm font-medium tabular-nums">
        {formatNumber(population)}
      </span>
    </Link>
  );
};

const VillageOverviewDesktopItem = () => {
  const { t } = useTranslation();

  return (
    <NavLink
      to="overview"
      aria-label={t('Overview')}
      data-tooltip-content={t('Overview')}
      data-tooltip-id="general-tooltip"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      tabIndex={0}
      className={({ isActive }) =>
        clsx(
          'flex shrink-0 items-center justify-center shadow-xs hover:shadow-sm rounded-md p-1.5 border relative',
          'transition-[background-color,border-color,box-shadow,transform] active:scale-95',
          isActive
            ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/30'
            : 'border-border bg-card text-foreground hover:bg-accent',
        )
      }
    >
      <span className="rounded-md flex items-center justify-center">
        <CiCircleList className="text-xl" />
      </span>
    </NavLink>
  );
};

const MobileNewVillageSlotDot = () => {
  const { availableVillageCount } = useCulturePointsProgress();
  const { playerVillages } = usePlayerVillageListing();

  if (availableVillageCount <= playerVillages.length) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card"
    />
  );
};

const DesktopCulturePointsProgress = () => {
  const { t } = useTranslation();
  const intl = useIntl();
  const now = useCountdown();
  const {
    availableCulturePoints,
    availableVillageCount,
    dailyProduction,
    nextRequirement,
    nextRequirementAt,
    progress,
  } = useCulturePointsProgress();
  const { playerVillages } = usePlayerVillageListing();

  const hasNewVillageSlotReady = availableVillageCount > playerVillages.length;
  const timeUntilNextSlot =
    nextRequirementAt !== null && nextRequirementAt > now
      ? formatDuration(nextRequirementAt - now, intl, {
          omitZeroSeconds: true,
        })
      : null;

  const tooltipLines = [
    `${formatNumber(Math.floor(availableCulturePoints))} / ${formatNumber(nextRequirement)} ${t('Culture points')}`,
    `+${formatNumber(dailyProduction)} / ${t('day')}`,
    hasNewVillageSlotReady
      ? `${t('Village slots')}: ${playerVillages.length}/${availableVillageCount} (${t('New village slot ready!')})`
      : `${t('Village slots')}: ${playerVillages.length}/${availableVillageCount}`,
    ...(timeUntilNextSlot
      ? [`${t('Next slot in')}: ${timeUntilNextSlot}`]
      : []),
  ];

  return (
    <Link
      to="overview"
      aria-label={t('Culture points progress')}
      data-tooltip-id="general-tooltip"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={tooltipLines.join(' · ')}
      className={clsx(
        'inline-flex h-full shrink-0 items-center justify-center gap-1.5 px-2 xl:gap-2 xl:px-3 transition-colors',
        hasNewVillageSlotReady
          ? 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
          : 'text-foreground hover:bg-accent/70',
      )}
    >
      <Icon
        type="culturePoints"
        className="size-4 shrink-0"
        shouldShowTooltip={false}
      />
      <span
        aria-hidden="true"
        className="relative hidden h-1.5 w-14 overflow-hidden rounded-full bg-stone-300 xl:block dark:bg-muted"
      >
        <span
          className={clsx(
            'block h-full origin-left rounded-full transition-transform',
            hasNewVillageSlotReady ? 'bg-emerald-500' : 'bg-amber-500',
          )}
          style={{
            transform: `scaleX(${Math.min(100, Math.max(0, progress)) / 100})`,
          }}
        />
      </span>
      <span className="text-xs font-medium tabular-nums">
        {Math.floor(progress)}%
      </span>
    </Link>
  );
};

const VillageOverviewMobileItem = () => {
  const { t } = useTranslation();
  return (
    <NavLink
      prefetch="intent"
      to="overview"
      tabIndex={0}
      className={({ isActive }) =>
        clsx(
          'relative flex size-9 shrink-0 items-center justify-center rounded-lg border shadow-xs transition-[background-color,border-color,box-shadow,transform] active:scale-95',
          isActive
            ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/30'
            : 'border-border bg-card text-foreground hover:bg-accent',
        )
      }
      aria-label={t('Village overview')}
    >
      <PiListChecks className="text-xl" />
      <Suspense fallback={null}>
        <MobileNewVillageSlotDot />
      </Suspense>
    </NavLink>
  );
};

type HeroNavigationItemProps = {
  variant?: 'mobile' | 'desktop';
};

const HeroNavigationItem = ({
  variant = 'mobile',
}: HeroNavigationItemProps) => {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const { hero, isHeroAlive, health, experience } = useHero();

  const { level, percentToNextLevel } = calculateHeroLevel(experience);

  let selectedAttributeCount = 0;

  for (const attribute of Object.values(hero?.selectableAttributes ?? {})) {
    selectedAttributeCount += attribute;
  }

  // Each level gets you 4 selectable attributes to pick. Show icon if user has currently selected less than total possible.
  const isLevelUpAvailable =
    calculateHeroAttributePoints(level) > selectedAttributeCount;

  const searchTab = new URLSearchParams(search).get('tab');
  const isHeroTabActive =
    pathname.endsWith('/hero') &&
    searchTab !== 'adventures' &&
    searchTab !== 'auctions';

  const statusLabel = !isHeroAlive
    ? t('Dead')
    : hero.status.type === 'stationed'
      ? t('Stationed')
      : hero.status.type === 'reinforcing'
        ? t('Reinforcing')
        : hero.status.type === 'adventure'
          ? t('On adventure')
          : t('Traveling');

  const tooltipContent = [
    `${t('Hero')} (${t('Lv.')} ${level})`,
    `${t('HP')} ${health}%`,
    `${t('XP')} ${percentToNextLevel}%`,
    statusLabel,
    ...(isLevelUpAvailable ? [t('Attribute points available')] : []),
  ].join(' · ');

  const statusIcon = (
    <>
      {isHeroAlive && (
        <>
          {hero.status.type === 'stationed' && (
            <FaHome className="text-muted-foreground text-2xs" />
          )}
          {hero.status.type === 'reinforcing' && (
            <TbShield className="text-muted-foreground text-2xs" />
          )}
          {(hero.status.type === 'travel' ||
            hero.status.type === 'adventure') && (
            <TbShoe className="text-muted-foreground text-2xs" />
          )}
        </>
      )}
      {!isHeroAlive && <TbGrave2 className="text-destructive text-2xs" />}
    </>
  );

  if (variant === 'desktop') {
    return (
      <Link
        to="hero"
        tabIndex={0}
        aria-label={tooltipContent}
        data-tooltip-id="general-tooltip"
        data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
        data-tooltip-content={tooltipContent}
        className={clsx(
          'flex h-full shrink-0 items-center gap-2 px-2 xl:pr-3 transition-colors',
          isHeroTabActive
            ? 'bg-primary/10 text-primary'
            : 'text-foreground hover:bg-accent/70',
        )}
      >
        <span className="relative flex size-6 shrink-0 items-center justify-center">
          {isHeroAlive ? (
            <MdFace className="text-xl text-foreground" />
          ) : (
            <FaSkull className="text-lg text-destructive" />
          )}
          {isLevelUpAvailable && (
            <span className="absolute -top-1.5 -right-1.5 inline-flex size-3.5 items-center justify-center rounded-full bg-card">
              <HiStar className="text-amber-400 text-xs" />
            </span>
          )}
          <span className="absolute -bottom-1 -right-1.5 inline-flex size-3.5 items-center justify-center rounded-full bg-card [&_svg]:size-2.5">
            {statusIcon}
          </span>
        </span>
        <span className="flex w-10 flex-col gap-0.75 xl:w-16">
          <span className="flex items-center gap-1">
            <span className="hidden w-3.5 text-[9px] leading-none font-medium text-muted-foreground xl:inline">
              {t('HP')}
            </span>
            <span className="relative block h-1.5 flex-1 overflow-hidden rounded-full bg-stone-300 dark:bg-muted">
              <span
                className={clsx(
                  'block h-full origin-left rounded-full transition-transform',
                  health > 50
                    ? 'bg-emerald-500'
                    : health > 20
                      ? 'bg-amber-500'
                      : 'bg-red-500',
                )}
                style={{ transform: `scaleX(${health / 100})` }}
              />
            </span>
          </span>
          <span className="flex items-center gap-1">
            <span className="hidden w-3.5 text-[9px] leading-none font-medium text-muted-foreground xl:inline">
              {t('XP')}
            </span>
            <span className="relative block h-1.5 flex-1 overflow-hidden rounded-full bg-stone-300 dark:bg-muted">
              <span
                className="block h-full origin-left rounded-full bg-sky-500 transition-transform"
                style={{ transform: `scaleX(${percentToNextLevel / 100})` }}
              />
            </span>
          </span>
        </span>
        <span className="hidden text-xs font-medium tabular-nums text-muted-foreground xl:inline">
          {t('Lv.')} {level}
        </span>
      </Link>
    );
  }

  return (
    <Link
      prefetch="intent"
      to="hero"
      tabIndex={0}
      className={clsx(
        'flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2 shadow-xs transition-[background-color,border-color,box-shadow,transform] active:scale-95',
        isHeroTabActive
          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/30'
          : 'border-border bg-card text-foreground hover:bg-accent',
      )}
      aria-label={tooltipContent}
    >
      <span className="relative flex size-6 shrink-0 items-center justify-center">
        {isHeroAlive ? (
          <MdFace className="text-xl" />
        ) : (
          <FaSkull className="text-lg text-destructive" />
        )}
        {isLevelUpAvailable && (
          <span className="absolute -top-1 -right-1 inline-flex size-3 items-center justify-center rounded-full bg-card">
            <HiStar className="text-amber-400 text-[9px]" />
          </span>
        )}
        <span className="absolute -bottom-1 -right-1 inline-flex size-3 items-center justify-center rounded-full bg-card [&_svg]:size-2">
          {statusIcon}
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="relative block h-1.5 w-8 overflow-hidden rounded-full bg-stone-700/70 dark:bg-muted">
          <span
            className={clsx(
              'block h-full origin-left rounded-full transition-transform',
              health > 50
                ? 'bg-emerald-500'
                : health > 20
                  ? 'bg-amber-500'
                  : 'bg-red-500',
            )}
            style={{ transform: `scaleX(${health / 100})` }}
          />
        </span>
        <span className="relative block h-1.5 w-8 overflow-hidden rounded-full bg-stone-700/70 dark:bg-muted">
          <span
            className="block h-full origin-left rounded-full bg-sky-500 transition-transform"
            style={{ transform: `scaleX(${percentToNextLevel / 100})` }}
          />
        </span>
      </span>
    </Link>
  );
};

const getDesktopTopRowItemClassName = (isActive = false) =>
  clsx(
    'px-2.5 py-1 border rounded-md shadow-2xs flex items-center justify-center transition-[background-color,border-color,box-shadow,transform] active:scale-95',
    isActive
      ? 'border-primary bg-primary/10 text-primary'
      : 'border-border/80 bg-card/90 text-foreground lg:hover:bg-accent lg:hover:border-border',
  );

const DesktopTopRowItem = ({
  children,
  className,
  ...rest
}: PropsWithChildren<ComponentProps<'button'>>) => {
  return (
    <button
      data-tooltip-id="general-tooltip"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-class-name="hidden lg:flex"
      type="button"
      className={clsx(getDesktopTopRowItemClassName(), className)}
      {...rest}
    >
      {children}
    </button>
  );
};

type NavigationMainItemProps = Omit<NavLinkProps, 'children'> & {
  children: ReactNode;
};

const NavigationMainItem = ({ children, ...rest }: NavigationMainItemProps) => {
  return (
    <NavLink
      data-tooltip-id="general-tooltip"
      data-tooltip-class-name="hidden lg:flex"
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      tabIndex={0}
      className={({ isActive }) =>
        clsx(
          isActive
            ? 'before:from-[#5a8216] before:to-[#a5d13d] lg:hover:before:from-[#4f7312] lg:hover:before:to-[#97c433] after:from-[#4a6d10] after:to-[#8cbe29] lg:hover:after:from-[#42620e] lg:hover:after:to-[#7fb022] shadow-md'
            : 'before:from-[#c7c0b3] before:to-[#ebe6dd] lg:hover:before:from-[#b9b1a2] lg:hover:before:to-[#e2dbd0] after:from-[#2c2824] after:to-[#45403a] lg:hover:after:from-[#36312c] lg:hover:after:to-[#524c45] shadow-sm',
          'relative isolate overflow-hidden size-14 lg:size-18 rounded-full flex items-center justify-center',
          'before:absolute before:inset-0 before:bg-linear-to-t before:transition-opacity before:content-[""]',
          'after:absolute after:inset-0 after:bg-linear-to-t after:opacity-0 after:transition-opacity after:content-[""]',
          'dark:before:opacity-0 dark:after:opacity-100 transition-transform transform-gpu lg:hover:scale-[1.03] active:scale-95',
        )
      }
      {...rest}
    >
      <span className="relative z-10 size-12 lg:size-15 bg-card rounded-full flex items-center justify-center shadow-inner">
        {children}
      </span>
    </NavLink>
  );
};

const QuestsNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavLink
      prefetch="intent"
      to="quests"
      aria-label={t('Quests')}
    >
      {({ isActive }) => (
        <NavigationSideItem
          isActive={isActive}
          data-tooltip-content={t('Quests')}
          counter={
            <Suspense fallback={null}>
              <QuestsCounter />
            </Suspense>
          }
        >
          <LuBookMarked className="text-2xl" />
        </NavigationSideItem>
      )}
    </NavLink>
  );
};

const AdventuresNavigationItem = () => {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const isActive =
    pathname.endsWith('/hero') &&
    new URLSearchParams(search).get('tab') === 'adventures';

  return (
    <Link
      prefetch="intent"
      to="hero?tab=adventures"
      aria-label={t('Adventures')}
      aria-current={isActive ? 'page' : undefined}
    >
      <NavigationSideItem
        isActive={isActive}
        data-tooltip-content={t('Adventures')}
        counter={
          <Suspense fallback={null}>
            <AdventurePointsCounter />
          </Suspense>
        }
      >
        <PiPathBold className="text-2xl" />
      </NavigationSideItem>
    </Link>
  );
};

const AuctionsNavigationItem = () => {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const isActive =
    pathname.endsWith('/hero') &&
    new URLSearchParams(search).get('tab') === 'auctions';

  return (
    <Link
      prefetch="intent"
      to="hero?tab=auctions"
      aria-label={t('Auctions')}
      aria-current={isActive ? 'page' : undefined}
    >
      <NavigationSideItem
        isActive={isActive}
        data-tooltip-content={t('Auctions')}
      >
        <RiAuctionLine className="text-xl" />
      </NavigationSideItem>
    </Link>
  );
};

const ReportsNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavLink
      prefetch="intent"
      to="reports"
      aria-label={t('Reports')}
    >
      {({ isActive }) => (
        <NavigationSideItem
          isActive={isActive}
          data-tooltip-content={t('Reports')}
          counter={
            <Suspense fallback={null}>
              <ReportsCounter />
            </Suspense>
          }
        >
          <LuScrollText className="text-2xl" />
        </NavigationSideItem>
      )}
    </NavLink>
  );
};

const ResourcesNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Resources')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Resources')}
      to="resources"
      prefetch="render"
    >
      <GiWheat className="text-3xl" />
    </NavigationMainItem>
  );
};

const VillageNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Village')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Village')}
      to="village"
      prefetch="render"
    >
      <MdOutlineHolidayVillage className="text-3xl" />
    </NavigationMainItem>
  );
};

const MapNavigationItem = () => {
  const { t } = useTranslation();

  return (
    <NavigationMainItem
      aria-label={t('Map')}
      data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
      data-tooltip-content={t('Map')}
      to="map"
      prefetch="render"
    >
      <TbMap2 className="text-3xl" />
    </NavigationMainItem>
  );
};

const ResourceCounters = () => {
  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { areMobileDetailsVisible, setAreMobileDetailsVisible } =
    use(GameLayoutContext);
  const showDetails = isWiderThanLg || areMobileDetailsVisible;

  const counters = (
    <div className="flex w-full lg:border-none py-0.5 mx-auto gap-1 lg:gap-2">
      {(['wood', 'clay', 'iron', 'wheat'] satisfies Resource[]).map(
        (resource: Resource, index) => (
          <Fragment key={resource}>
            <ResourceCounter
              resource={resource}
              showDetails={showDetails}
            />
            {index !== 3 && <span className="w-0.5 h-full bg-border" />}
          </Fragment>
        ),
      )}
    </div>
  );

  if (isWiderThanLg) {
    return counters;
  }

  return (
    <button
      type="button"
      aria-label={t('Resources')}
      aria-expanded={areMobileDetailsVisible}
      className="flex w-full rounded-sm text-left"
      onClick={() => {
        setAreMobileDetailsVisible((value) => !value);
      }}
    >
      {counters}
    </button>
  );
};

const VillageSelect = () => {
  const { t } = useTranslation();
  const { navigateToVillage } = useVillageSwitchNavigation();
  const { playerVillages } = usePlayerVillageListing();
  const { currentVillage } = useCurrentVillage();
  const { x: currentVillageX, y: currentVillageY } = currentVillage.coordinates;
  const currentVillageLabel = `${currentVillage.name} (${currentVillageX}|${currentVillageY})`;

  const currentIndex = playerVillages.findIndex(
    (village) => village.slug === currentVillage.slug,
  );
  const hasMultipleVillages = playerVillages.length > 1;

  const navigateAdjacentVillage = (offset: -1 | 1) => {
    if (!hasMultipleVillages || currentIndex < 0) {
      return;
    }

    const nextIndex =
      (currentIndex + offset + playerVillages.length) % playerVillages.length;
    const targetVillage = playerVillages[nextIndex];
    if (targetVillage) {
      void navigateToVillage(targetVillage.slug);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 lg:max-w-xs">
      {hasMultipleVillages && (
        <button
          type="button"
          aria-label={t('Previous village')}
          data-tooltip-id="general-tooltip"
          data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
          data-tooltip-content={`${t('Previous village')} ([)`}
          onClick={() => navigateAdjacentVillage(-1)}
          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground shadow-xs transition-[background-color,border-color,transform] hover:bg-accent active:scale-95"
        >
          <LuChevronLeft className="size-4" />
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          title={t('Village select')}
          aria-label={t('Village select')}
          className="flex min-w-0 flex-1"
        >
          <span className="truncate">{currentVillageLabel}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuRadioGroup value={currentVillage.slug}>
            {playerVillages.map(
              ({
                slug,
                name,
                id,
                coordinates,
                population,
                resourceFieldComposition,
              }) => {
                const { x, y } = coordinates;
                const formattedId = `${x}|${y}`;
                const resources = parseResourcesFromRFC(
                  resourceFieldComposition,
                );
                const textValue = `${name} (${formattedId}) | ${resources.join('-')}`;

                return (
                  <DropdownMenuRadioItem
                    key={id}
                    closeOnClick
                    label={textValue}
                    value={slug}
                    onClick={() => {
                      void navigateToVillage(slug);
                    }}
                  >
                    <Text
                      as="span"
                      className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs sm:text-sm"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="truncate font-medium">
                          {name} ({formattedId})
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
                          <Icon
                            type="population"
                            shouldShowTooltip={false}
                            className="size-3.5"
                          />
                          {formatNumber(population)}
                        </span>
                      </span>
                      <span
                        className="inline-flex items-center gap-2 text-muted-foreground"
                        data-tooltip-id="general-tooltip"
                        data-tooltip-content={t(
                          'Resource field layout (woodcutters, clay pits, iron mines, croplands)',
                        )}
                      >
                        <span className="text-2xs">{t('Fields')}</span>
                        <Resources
                          iconClassName="size-3.5"
                          resources={resources}
                        />
                      </span>
                    </Text>
                  </DropdownMenuRadioItem>
                );
              },
            )}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {hasMultipleVillages && (
        <button
          type="button"
          aria-label={t('Next village')}
          data-tooltip-id="general-tooltip"
          data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
          data-tooltip-content={`${t('Next village')} (])`}
          onClick={() => navigateAdjacentVillage(1)}
          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground shadow-xs transition-[background-color,border-color,transform] hover:bg-accent active:scale-95"
        >
          <LuChevronRight className="size-4" />
        </button>
      )}
    </div>
  );
};

type TopNavigationProps = {
  onDeveloperToolsToggle: () => void;
  onKeyboardShortcutsToggle: () => void;
  onTavernToggle: () => void;
};

type DesktopSettingsMenuProps = {
  onKeyboardShortcutsToggle: () => void;
};

const DesktopSettingsMenu = ({
  onKeyboardShortcutsToggle,
}: DesktopSettingsMenuProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { uiColorScheme } = use(CookieContext);
  const nextColorScheme = uiColorScheme === 'dark' ? 'light' : 'dark';
  const themeToggleLabel =
    uiColorScheme === 'dark'
      ? t('Switch to light mode')
      : t('Switch to dark mode');
  const isPreferencesActive = pathname.endsWith('/preferences');

  return (
    <DropdownMenu>
      <DropdownMenuBareTrigger
        aria-label={t('Menu')}
        data-tooltip-id="general-tooltip"
        data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
        data-tooltip-class-name="hidden lg:flex"
        data-tooltip-content={t('Menu')}
        className={clsx(
          'relative',
          getDesktopTopRowItemClassName(isPreferencesActive),
        )}
      >
        <MdSettings className="text-xl" />
        <PocketSyncStatusDot />
      </DropdownMenuBareTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-52"
      >
        <DropdownMenuItem onClick={onKeyboardShortcutsToggle}>
          <LuKeyboard className="size-4 opacity-80" />
          <span className="flex-1">{t('Keyboard shortcuts')}</span>
          <kbd className="rounded border border-border px-1 text-2xs text-muted-foreground">
            ?
          </kbd>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            void setCookie(UI_COLOR_SCHEME_COOKIE_NAME, nextColorScheme);
          }}
        >
          {uiColorScheme === 'dark' ? (
            <LuSun className="size-4 opacity-80" />
          ) : (
            <LuMoon className="size-4 opacity-80" />
          )}
          <span className="flex-1">{themeToggleLabel}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void navigate('preferences')}>
          <MdSettings className="size-4 opacity-80" />
          <span className="flex-1">{t('Preferences')}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => void navigate('/game-worlds')}
          className="text-destructive! data-highlighted:bg-destructive/10!"
        >
          <RxExit className="size-4" />
          <span className="flex-1">{t('Logout')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const TopNavigation = ({
  onDeveloperToolsToggle,
  onKeyboardShortcutsToggle,
  onTavernToggle,
}: TopNavigationProps) => {
  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { preferences } = usePreferences();
  const tavernState = useTavernState();
  const unseenTavernCount = getUnseenUnlockedAchievements(tavernState).length;

  return (
    <header className="flex flex-col w-full px-safe-or-2 pb-1.5 lg:px-safe lg:py-0 relative bg-card/95 backdrop-blur-md border-b border-border shadow-xs">
      {isWiderThanLg && (
        <div className="flex-col hidden lg:flex bg-card">
          <div className="hidden lg:flex w-full bg-muted/65 border-b border-border/70 py-1.5">
            <nav className="hidden lg:flex justify-between items-center w-full px-3 lg:px-4">
              <div className="flex items-center gap-3.5">
                <Link
                  to="resources"
                  aria-label="Pillage First!"
                  className="inline-flex items-center rounded-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <img
                    src="/pillage-first-logo-horizontal.svg"
                    alt="Pillage First!"
                    className="h-5 w-auto select-none"
                  />
                </Link>
                <PocketsEditionBadge
                  size="xs"
                  showTooltip
                />
              </div>
              <ul className="flex items-center gap-1">
                {preferences.isDeveloperToolsConsoleEnabled && (
                  <li>
                    <DesktopTopRowItem
                      aria-label={t('Developer tools')}
                      data-tooltip-content={t('Developer tools')}
                      onClick={onDeveloperToolsToggle}
                    >
                      <DeveloperToolsButton className="text-purple-600 border-purple-500 size-5" />
                    </DesktopTopRowItem>
                  </li>
                )}
                <li className="empty:hidden">
                  <PocketSyncHud />
                </li>
                <li>
                  <DesktopTopRowItem
                    aria-label={t('Tavern')}
                    data-tooltip-content={`${t('Tavern')} (T)`}
                    className="relative"
                    onClick={onTavernToggle}
                  >
                    <LuDices className="size-5" />
                    {unseenTavernCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 size-2 rounded-full bg-emerald-500 ring-2 ring-card"
                      />
                    )}
                  </DesktopTopRowItem>
                </li>
                <li>
                  <NavLink
                    prefetch="intent"
                    to="statistics"
                    aria-label={t('Statistics')}
                    data-tooltip-id="general-tooltip"
                    data-tooltip-delay-show={TOOLTIP_DELAY_SHOW}
                    data-tooltip-class-name="hidden lg:flex"
                    data-tooltip-content={t('Statistics')}
                    className={({ isActive }) =>
                      getDesktopTopRowItemClassName(isActive)
                    }
                  >
                    <GoGraph className="text-xl" />
                  </NavLink>
                </li>
                <li
                  aria-hidden="true"
                  className="mx-1 h-5 w-px bg-border"
                />
                <li>
                  <DesktopSettingsMenu
                    onKeyboardShortcutsToggle={onKeyboardShortcutsToggle}
                  />
                </li>
              </ul>
            </nav>
          </div>
          <div className="flex justify-between items-center gap-2 w-full px-3 lg:px-4 py-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Suspense fallback={null}>
                <VillageSelect />
              </Suspense>
              <VillageOverviewDesktopItem />
            </div>
            <nav className="pointer-events-none flex flex-none justify-center lg:-translate-y-5 max-h-11 pt-1 [&_a]:pointer-events-auto">
              <ul className="hidden lg:flex gap-2.5 justify-center items-center">
                <li>
                  <ReportsNavigationItem />
                </li>
                <li>
                  <QuestsNavigationItem />
                </li>
                <li>
                  <ul className="flex mx-1">
                    <li>
                      <ResourcesNavigationItem />
                    </li>
                    <li className="z-2 -mx-2">
                      <VillageNavigationItem />
                    </li>
                    <li>
                      <MapNavigationItem />
                    </li>
                  </ul>
                </li>
                <li>
                  <AdventuresNavigationItem />
                </li>
                <li>
                  <AuctionsNavigationItem />
                </li>
              </ul>
            </nav>
            <div className="flex min-w-0 flex-1 items-center justify-end">
              <div className="flex h-9 shrink-0 items-stretch overflow-hidden rounded-md border border-border bg-card shadow-xs divide-x divide-border">
                <DesktopPopulation />
                <Suspense fallback={null}>
                  <DesktopCulturePointsProgress />
                </Suspense>
                <Suspense fallback={null}>
                  <HeroNavigationItem variant="desktop" />
                </Suspense>
              </div>
            </div>
          </div>
        </div>
      )}
      {!isWiderThanLg && (
        <div className="flex justify-between items-center text-center lg:hidden h-12 w-full max-w-xl mx-auto gap-2 pt-0.5">
          <VillageOverviewMobileItem />
          <PocketSyncHud />
          <Suspense fallback={null}>
            <VillageSelect />
          </Suspense>
          <Suspense fallback={null}>
            <HeroNavigationItem variant="mobile" />
          </Suspense>
        </div>
      )}
      <div className="flex relative rounded-lg lg:rounded-t-none lg:rounded-b-xl px-3 py-1 lg:absolute top-full lg:-bottom-17 left-1/2 -translate-x-1/2 bg-card/95 backdrop-blur-md border border-border lg:border-t-0 max-w-xl xl:max-w-3xl w-full lg:z-5 shadow-md">
        <ResourceCounters />
      </div>
    </header>
  );
};

type MobileBottomNavigationProps = {
  onDeveloperToolsToggle: () => void;
  onTavernToggle: () => void;
};

type MobileMoreNavigationProps = {
  onTavernToggle: () => void;
};

const MobileMoreNavigation = ({
  onTavernToggle,
}: MobileMoreNavigationProps) => {
  const { t } = useTranslation();
  const { uiColorScheme } = use(CookieContext);
  const tavernState = useTavernState();
  const unseenTavernCount = getUnseenUnlockedAchievements(tavernState).length;
  const nextColorScheme = uiColorScheme === 'dark' ? 'light' : 'dark';
  const itemClassName =
    'flex w-full items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none transition-colors';

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t('More')}
        title={t('More')}
      >
        <NavigationSideItem>
          <TbDotsVertical className="text-2xl" />
          <PocketSyncStatusDot />
        </NavigationSideItem>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        className="w-52 p-1"
      >
        <nav aria-label={t('More')}>
          <PopoverClose
            render={
              <button
                type="button"
                className={clsx(itemClassName, 'justify-between')}
                onClick={onTavernToggle}
              >
                <span className="flex items-center gap-3">
                  <LuDices className="text-xl" />
                  <span>{t('Tavern')}</span>
                </span>
                {unseenTavernCount > 0 && (
                  <span className="inline-flex size-2 rounded-full bg-emerald-500" />
                )}
              </button>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="hero?tab=auctions"
                className={itemClassName}
              >
                <RiAuctionLine className="text-xl" />
                <span>{t('Auctions')}</span>
              </Link>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="statistics"
                className={itemClassName}
              >
                <GoGraph className="text-xl" />
                <span>{t('Statistics')}</span>
              </Link>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="preferences"
                className={itemClassName}
              >
                <MdSettings className="text-xl" />
                <span>{t('Preferences')}</span>
              </Link>
            }
          />
          <PopoverClose
            render={
              <button
                type="button"
                className={itemClassName}
                onClick={() => {
                  void setCookie(UI_COLOR_SCHEME_COOKIE_NAME, nextColorScheme);
                }}
              >
                {uiColorScheme === 'dark' ? (
                  <LuSun className="size-5" />
                ) : (
                  <LuMoon className="size-5" />
                )}
                <span>
                  {uiColorScheme === 'dark' ? t('Light mode') : t('Dark mode')}
                </span>
              </button>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <Link
                to="/game-worlds"
                className={itemClassName}
              >
                <RxExit className="text-xl" />
                <span>{t('Logout')}</span>
              </Link>
            }
          />
          <Separator
            orientation="horizontal"
            className="my-1"
          />
          <PopoverClose
            nativeButton={false}
            render={
              <a
                href={POCKETS_EDITION_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mx-1 my-1 flex items-center justify-center gap-1.5 rounded-md border border-[#ECECEC]/15 bg-[#181816] px-2.5 py-1.5 text-xs text-[#ECECEC] transition-colors hover:border-[#6BCB8B]/55 hover:bg-[#222220] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6BCB8B]/60"
              >
                <PocketsIcon
                  tone="dark"
                  className="size-3.5 shrink-0"
                />
                <span className="font-mono font-semibold tracking-[-0.02em]">
                  Pockets
                </span>
                <span className="font-medium text-[#6BCB8B]">
                  {t('Edition')}
                </span>
              </a>
            }
          />
          <PopoverClose
            nativeButton={false}
            render={
              <a
                href={UPSTREAM_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={clsx(
                  itemClassName,
                  'text-xs text-muted-foreground hover:text-foreground',
                )}
              >
                <FaGithub className="size-4 shrink-0" />
                <span>{t('Forked from Pillage First! by Jure Rotar')}</span>
              </a>
            }
          />
        </nav>
      </PopoverContent>
    </Popover>
  );
};

const MobileBottomNavigation = ({
  onDeveloperToolsToggle,
  onTavernToggle,
}: MobileBottomNavigationProps) => {
  const { t } = useTranslation();
  const { preferences } = usePreferences();

  const container = useRef<HTMLDivElement>(null);
  const centeredElement = useRef<HTMLLIElement>(null);

  useCenterHorizontally(container, centeredElement);

  // Basically, fixed header, overflow-x & translate-y do not work together at all.
  // There's always either non-working scroll or elements being cut. The way it works now is that technically, nothing is overflowing with translate,
  // we just have a transparent container and some very hacky gradient to make it look like it works.
  // There's also massive Tailwind brain rot on display here. :S
  return (
    <header className="isolate lg:hidden fixed bottom-0 left-0 z-20 w-full px-safe pb-safe-or-8 [contain:paint] transition-[bottom] before:pointer-events-none before:absolute before:inset-0 before:bg-[linear-gradient(0deg,var(--card)_0%,var(--background)_83%,var(--border)_83.1%,var(--border)_84%,transparent_84.1%,transparent_100%)]">
      <nav
        ref={container}
        className="relative z-10 flex flex-col w-full overflow-x-scroll scrollbar-hidden"
      >
        <ul className="flex w-fit gap-2 justify-between items-center px-2 pt-5 pb-2 mx-auto">
          <li>
            <AdventuresNavigationItem />
          </li>
          <li>
            <QuestsNavigationItem />
          </li>
          <li>
            <ul className="flex -translate-y-3 mx-1">
              <li>
                <ResourcesNavigationItem />
              </li>
              <li
                className="z-2 -mx-2"
                ref={centeredElement}
              >
                <VillageNavigationItem />
              </li>
              <li>
                <MapNavigationItem />
              </li>
            </ul>
          </li>
          <li>
            <ReportsNavigationItem />
          </li>
          {preferences.isDeveloperToolsConsoleEnabled && (
            <li>
              <button
                type="button"
                aria-label={t('Developer tools')}
                onClick={onDeveloperToolsToggle}
              >
                <NavigationSideItem>
                  <DeveloperToolsButton className="text-purple-600 border-purple-500 size-6" />
                </NavigationSideItem>
              </button>
            </li>
          )}
          <li>
            <MobileMoreNavigation onTavernToggle={onTavernToggle} />
          </li>
        </ul>
      </nav>
    </header>
  );
};

const PageFallback = () => {
  return (
    <div className="flex items-center justify-center h-[calc(100vh-12rem)] lg:h-[calc(100vh-4.75rem)]">
      <Spinner className="size-16" />
    </div>
  );
};

export const clientLoader = async ({ params }: Route.ClientLoaderArgs) => {
  const { villageSlug } = params;

  return {
    villageSlug,
  };
};

export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentParams,
  nextParams,
}) => {
  return currentParams.villageSlug !== nextParams.villageSlug;
};

const isAnyDialogOpen = () => {
  if (typeof document === 'undefined') {
    return false;
  }

  return Boolean(
    document.querySelector('[role="dialog"], [data-slot="dialog-content"]'),
  );
};

type GameKeyboardShortcutsProps = {
  isShortcutsDialogOpen: boolean;
  isTavernOpen: boolean;
  onOpenShortcutsDialog: () => void;
  onToggleTavern: () => void;
};

const GameKeyboardShortcuts = ({
  isShortcutsDialogOpen,
  isTavernOpen,
  onOpenShortcutsDialog,
  onToggleTavern,
}: GameKeyboardShortcutsProps) => {
  const navigate = useNavigate();
  const { navigateToVillage } = useVillageSwitchNavigation();
  const { playerVillages } = usePlayerVillageListing();
  const { currentVillage } = useCurrentVillage();

  const runIfAllowed = useCallback(
    (action: () => void) => {
      if (isShortcutsDialogOpen || isAnyDialogOpen()) {
        return;
      }

      action();
    },
    [isShortcutsDialogOpen],
  );

  const switchVillageByOffset = useCallback(
    (offset: -1 | 1) => {
      if (playerVillages.length <= 1) {
        return;
      }

      const currentIndex = playerVillages.findIndex(
        (village) => village.slug === currentVillage.slug,
      );
      if (currentIndex < 0) {
        return;
      }

      const nextIndex =
        (currentIndex + offset + playerVillages.length) % playerVillages.length;
      const target = playerVillages[nextIndex];
      if (target) {
        void navigateToVillage(target.slug);
      }
    },
    [currentVillage.slug, navigateToVillage, playerVillages],
  );

  const hotkeys = useMemo<Parameters<typeof useHotkeys>[0]>(
    () => [
      ['1', () => runIfAllowed(() => void navigate('resources'))],
      ['2', () => runIfAllowed(() => void navigate('village'))],
      ['3', () => runIfAllowed(() => void navigate('map'))],
      ['h', () => runIfAllowed(() => void navigate('hero'))],
      ['r', () => runIfAllowed(() => void navigate('reports'))],
      ['q', () => runIfAllowed(() => void navigate('quests'))],
      ['o', () => runIfAllowed(() => void navigate('overview'))],
      [
        't',
        () => {
          if (isTavernOpen && !isShortcutsDialogOpen) {
            onToggleTavern();
            return;
          }
          runIfAllowed(onToggleTavern);
        },
      ],
      ['[', () => runIfAllowed(() => switchVillageByOffset(-1))],
      [']', () => runIfAllowed(() => switchVillageByOffset(1))],
      ['shift+?', () => runIfAllowed(onOpenShortcutsDialog)],
      ['?', () => runIfAllowed(onOpenShortcutsDialog)],
    ],
    [
      isShortcutsDialogOpen,
      isTavernOpen,
      navigate,
      onOpenShortcutsDialog,
      onToggleTavern,
      runIfAllowed,
      switchVillageByOffset,
    ],
  );

  useHotkeys(hotkeys, ['INPUT', 'TEXTAREA', 'SELECT'], false);

  return null;
};

type KeyboardShortcutsDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
};

const KeyboardShortcutsDialog = ({
  isOpen,
  onOpenChange,
}: KeyboardShortcutsDialogProps) => {
  const { t } = useTranslation();

  const shortcuts = [
    { key: '1', label: t('Resources') },
    { key: '2', label: t('Village') },
    { key: '3', label: t('Map') },
    { key: 'H', label: t('Hero') },
    { key: 'R', label: t('Reports') },
    { key: 'Q', label: t('Quests') },
    { key: 'O', label: t('Overview') },
    { key: 'T', label: t('Tavern') },
    { key: '[', label: t('Previous village') },
    { key: ']', label: t('Next village') },
    { key: '?', label: t('Keyboard shortcuts') },
  ];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('Keyboard shortcuts')}</DialogTitle>
          <DialogDescription>
            {t('Quickly navigate views and switch between your villages.')}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {shortcuts.map(({ key, label }) => (
            <div
              key={key}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-sm"
            >
              <dt className="text-foreground">{label}</dt>
              <dd>
                <kbd className="inline-flex min-w-6 items-center justify-center rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground shadow-2xs">
                  {key}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
};

const DesktopAttributionFooter = () => {
  const { pathname } = useLocation();
  if (pathname.endsWith('/map')) {
    return null;
  }

  return (
    <footer className="hidden lg:flex justify-center px-4 py-8">
      <UpstreamAttributionLink className="text-muted-foreground/75" />
    </footer>
  );
};

const TribeAssetPreloader = () => {
  const tribe = useTribe();
  const { skinVariant } = use(CookieContext);

  useEffect(() => {
    void preloadTribeIllustrationsIfNeeded(tribe);
  }, [tribe]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void preloadMapTileAssetsIfNeeded(skinVariant);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [skinVariant]);

  return null;
};

const GameLayout = memo<Route.ComponentProps>(
  ({ params }) => {
    const { villageSlug } = params;
    const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
    const {
      isOpen: isDeveloperToolsOpen,
      hasOpened: hasDeveloperToolsOpened,
      toggleModal: toggleDeveloperTools,
    } = useDialog();
    const {
      isOpen: isShortcutsDialogOpen,
      openModal: openShortcutsDialog,
      closeModal: closeShortcutsDialog,
      toggleModal: toggleShortcutsDialog,
    } = useDialog();
    const {
      isOpen: isTavernOpen,
      openModal: openTavern,
      closeModal: closeTavern,
      toggleModal: toggleTavern,
    } = useDialog();
    const [tavernOpenRequest, setTavernOpenRequest] =
      useState<OpenTavernRequest>({});

    useEffect(() => {
      return subscribeToTavernOpenRequests((request) => {
        setTavernOpenRequest(request);
        openTavern();
      });
    }, [openTavern]);

    return (
      <div className="[-webkit-touch-callout:none] min-h-dvh flex flex-col">
        <VillageSlugProvider villageSlug={villageSlug}>
          <CurrentVillageComputedEffectsProvider>
            <CurrentVillageLiveResourcesProvider>
              <CurrentVillageBuildingQueueContextProvider>
                <GameLayoutProvider>
                  <Tooltip
                    id="general-tooltip"
                    className="text-xs!"
                    hidden={!isWiderThanLg}
                  />
                  <Suspense fallback={null}>
                    <GameKeyboardShortcuts
                      isShortcutsDialogOpen={isShortcutsDialogOpen}
                      isTavernOpen={isTavernOpen}
                      onOpenShortcutsDialog={openShortcutsDialog}
                      onToggleTavern={toggleTavern}
                    />
                  </Suspense>
                  <Suspense fallback={null}>
                    <TavernAchievementWatcher />
                    <TribeAssetPreloader />
                  </Suspense>
                  <TopNavigation
                    onDeveloperToolsToggle={toggleDeveloperTools}
                    onKeyboardShortcutsToggle={toggleShortcutsDialog}
                    onTavernToggle={toggleTavern}
                  />
                  <TroopMovements />
                  <TrainingQueue />
                  <div className="flex flex-1 flex-col">
                    <Suspense fallback={<PageFallback />}>
                      <Outlet />
                      <GameStartupContentReady />
                    </Suspense>
                  </div>
                  <DesktopAttributionFooter />
                  <ConstructionQueue onOpenTavern={openTavern} />
                  <TroopList />
                  {!isWiderThanLg && (
                    <MobileBottomNavigation
                      onDeveloperToolsToggle={toggleDeveloperTools}
                      onTavernToggle={toggleTavern}
                    />
                  )}
                  <PreferencesUpdater />
                  <TavernDialog
                    isOpen={isTavernOpen}
                    initialTab={tavernOpenRequest.tab}
                    initialGameId={tavernOpenRequest.gameId}
                    onOpenChange={(open) => {
                      if (open) {
                        openTavern();
                      } else {
                        closeTavern();
                      }
                    }}
                  />
                  <KeyboardShortcutsDialog
                    isOpen={isShortcutsDialogOpen}
                    onOpenChange={(open) => {
                      if (open) {
                        openShortcutsDialog();
                      } else {
                        closeShortcutsDialog();
                      }
                    }}
                  />
                  {hasDeveloperToolsOpened && (
                    <Suspense fallback={null}>
                      <DeveloperToolsConsole
                        isOpen={isDeveloperToolsOpen}
                        onOpenChange={toggleDeveloperTools}
                      />
                    </Suspense>
                  )}
                </GameLayoutProvider>
              </CurrentVillageBuildingQueueContextProvider>
            </CurrentVillageLiveResourcesProvider>
          </CurrentVillageComputedEffectsProvider>
        </VillageSlugProvider>
      </div>
    );
  },
  (prev, next) => {
    return prev.params.villageSlug === next.params.villageSlug;
  },
);

export default GameLayout;
