import { useClickOutside } from '@mantine/hooks';
import { clsx } from 'clsx';
import { Suspense, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GiRallyTheTroops } from 'react-icons/gi';
import { sortTroopsByUnitOrder } from '@pillage-first/game-assets/utils/troops';
import type { Troop } from '@pillage-first/types/models/troop';
import { partition } from '@pillage-first/utils/array';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useGameLayoutState } from 'app/(game)/(village-slug)/hooks/use-game-layout-state';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { useIntl } from 'app/hooks/use-intl';

const TROOP_LIST_OPEN_STORAGE_KEY = 'pillage-first-troop-list-open';

const readStoredTroopListOpen = (): boolean | null => {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(TROOP_LIST_OPEN_STORAGE_KEY);
    if (raw === 'true') {
      return true;
    }
    if (raw === 'false') {
      return false;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
};

const writeStoredTroopListOpen = (isOpen: boolean) => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(TROOP_LIST_OPEN_STORAGE_KEY, String(isOpen));
  } catch {
    // Ignore storage access errors
  }
};

const TroopListContent = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { villageTroops } = useVillageTroops();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const isTallWideViewport = useMediaQuery(
    '(min-width: 1280px) and (min-height: 820px)',
  );
  const [desktopPreference, setDesktopPreference] = useState<boolean | null>(
    readStoredTroopListOpen,
  );
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const panelId = useId();

  const isOpen = isWiderThanLg
    ? (desktopPreference ?? isTallWideViewport)
    : isMobileOpen;

  const containerRef = useClickOutside<HTMLElement>(() => {
    if (!isWiderThanLg) {
      setIsMobileOpen(false);
    }
  });

  const handleToggle = () => {
    if (isWiderThanLg) {
      const next = !isOpen;
      setDesktopPreference(next);
      writeStoredTroopListOpen(next);
      return;
    }

    setIsMobileOpen((current) => !current);
  };

  const currentVillagePlayerTroops = sortTroopsByUnitOrder(
    villageTroops.filter(({ tileId }) => tileId === currentVillage.tileId),
  );

  const [ownTroops, reinforcements] = partition<Troop>(
    currentVillagePlayerTroops,
    ({ tileId, sourceTileId }) => tileId === sourceTileId,
  );

  let totalStationedTroops = 0;
  for (const troop of currentVillagePlayerTroops) {
    totalStationedTroops += troop.amount;
  }

  // Keep mobile uncluttered when no troops are stationed in the village.
  if (!isWiderThanLg && totalStationedTroops === 0 && !isOpen) {
    return null;
  }

  return (
    <aside
      data-dismissible-hud-open={!isWiderThanLg && isOpen ? 'true' : undefined}
      ref={containerRef}
      className="fixed right-safe bottom-[calc(max(var(--twsa-inset-bottom),2rem)+4.5rem)] lg:bottom-14 z-20 flex max-w-[calc(100vw-var(--twsa-inset-left)-var(--twsa-inset-right)-1rem)] flex-col items-end gap-1 transition-[bottom,color,right]"
    >
      {isOpen && (
        <div
          id={panelId}
          className="flex flex-col gap-2 max-h-[min(24rem,50dvh)] overflow-y-auto scrollbar-hidden rounded-l-lg border border-r-0 border-border bg-card/95 backdrop-blur-md px-3 py-2 text-foreground shadow-md transition-[background-color,border-color,color]"
        >
          <div className="flex flex-col gap-1">
            <Text as="h3">{t('Own troops')}</Text>
            {ownTroops.length === 0 && (
              <Text className="text-sm text-muted-foreground">
                {t('There are currently no troops in this village')}
              </Text>
            )}
            {ownTroops.length > 0 && (
              <ul className="flex flex-col items-end gap-1.5">
                {ownTroops.map((troop) => (
                  <li
                    className="flex items-center gap-1.5 w-full text-right"
                    key={troop.unitId}
                  >
                    <Icon
                      type={unitIdToUnitIconMapper(troop.unitId)}
                      className="text-base size-4 lg:size-6 shrink-0"
                    />

                    <Text className="tabular-nums">
                      {formatNumber(troop.amount)}{' '}
                      {t(`UNITS.${troop.unitId}.NAME`, {
                        count: troop.amount,
                      })}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {reinforcements.length > 0 && (
            <div className="flex flex-col gap-1">
              <Text as="h3">{t('Reinforcements')}</Text>
              <ul className="flex flex-col items-end gap-1.5">
                {reinforcements.map((troop) => (
                  <li
                    className="flex items-center gap-1.5 w-full text-right"
                    key={troop.unitId}
                  >
                    <Icon
                      type={unitIdToUnitIconMapper(troop.unitId)}
                      className="text-base size-4 lg:size-6 shrink-0"
                    />

                    <Text className="tabular-nums">
                      {formatNumber(troop.amount)}{' '}
                      {t(`UNITS.${troop.unitId}.NAME`, {
                        count: troop.amount,
                      })}
                    </Text>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex lg:flex-col gap-1 bg-card/95 backdrop-blur-md p-1 shadow-md border border-r-0 border-border rounded-l-lg transition-[background-color,border-color,color]">
        <button
          type="button"
          aria-label={t('Stationed troops')}
          aria-expanded={isOpen}
          aria-controls={isOpen ? panelId : undefined}
          data-tooltip-id="general-tooltip"
          data-tooltip-content={`${t('Stationed troops')} (${formatNumber(totalStationedTroops)})`}
          onClick={handleToggle}
          className={clsx(
            'relative flex size-12 cursor-pointer items-center justify-center rounded-sm border bg-card transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            isOpen
              ? 'border-primary/70 text-foreground'
              : 'border-border text-muted-foreground',
          )}
        >
          <GiRallyTheTroops className="text-[26px]" />
        </button>
      </div>
    </aside>
  );
};

export const TroopList = () => {
  const { shouldShowSidebars } = useGameLayoutState();

  if (!shouldShowSidebars) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <TroopListContent />
    </Suspense>
  );
};
