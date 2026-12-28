import type { TFunction } from 'i18next';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { calculateGatherersHutGatheringResources } from '@pillage-first/game-assets/utils/gatherers-hut';
import type {
  ApiNotificationEvent,
  EventApiNotificationEvent,
  ScheduledBuildingConstructionCancelledNotificationEvent,
} from '@pillage-first/types/api-events';
import type { Server } from '@pillage-first/types/models/server';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { getTroopAmount } from '@pillage-first/types/models/troop';
import type { Village } from '@pillage-first/types/models/village';
import {
  isAdventureTroopMovementEvent,
  isAnimalCageProductionEvent,
  isBuildingLevelChangeEvent,
  isFindNewVillageTroopMovementEvent,
  isGatherersHutGatheringTripEvent,
  isHeroRevivalEvent,
  isHuntersLodgeHuntEvent,
  isOasisOccupationTroopMovementEvent,
  isReinforcementsTroopMovementEvent,
  isRelocationTroopMovementEvent,
  isTroopTrainingEvent,
  isUnitImprovementEvent,
  isUnitResearchEvent,
} from '@pillage-first/utils/guards/event';
import { tileIdToCoordinates } from '@pillage-first/utils/map';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { useApiWorker } from 'app/(game)/hooks/use-api-worker';
import { isGameNotificationEnabled } from 'app/(game)/hooks/use-game-notification-preferences';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { useGetNotificationPreference } from 'app/(game)/hooks/use-get-notification-preference';
import { useNotificationPermission } from 'app/(game)/hooks/use-notification-permission';
import { useTabFocus } from 'app/(game)/hooks/use-tab-focus';
import {
  isControllerMessageErrorNotificationMessageEvent,
  isEventCreatedNotificationMessageEvent,
  isEventResolvedNotificationMessageEvent,
  isScheduledBuildingConstructionCancelledNotificationMessageEvent,
} from 'app/(game)/providers/guards/api-notification-event-guards';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import { useIntl } from 'app/hooks/use-intl';

const DEFAULT_BROWSER_NOTIFICATION_ICON =
  '/favicon/web-app-manifest-192x192.png';
const DEFAULT_BROWSER_NOTIFICATION_BADGE = '/favicon/favicon-96x96.png';

type NotificationFactoryArgs = {
  formatNumber: (value: number) => string;
  t: TFunction;
  mapSize: Server['configuration']['mapSize'];
  playerVillagesMap: Map<Village['id'], Village['name']>;
  tribe: Tribe;
};

type NotificationInfo = {
  toastTitle: string;
  browserTitle?: string;
  browserBody?: string;
  browserEnabledByDefault?: boolean;
  body?: string;
  illustrationSrc?: string;
};

const showBrowserNotification = async (
  title: string,
  options?: NotificationOptions,
): Promise<void> => {
  if (
    !isGameNotificationEnabled('browser') ||
    (!document.hidden && document.hasFocus()) ||
    !('Notification' in window) ||
    window.Notification.permission !== 'granted'
  ) {
    return;
  }

  const registration =
    'serviceWorker' in navigator && navigator.serviceWorker?.controller
      ? await navigator.serviceWorker.getRegistration()
      : undefined;

  if (
    !isGameNotificationEnabled('browser') ||
    (!document.hidden && document.hasFocus())
  ) {
    return;
  }

  const mergedOptions: NotificationOptions = {
    icon: DEFAULT_BROWSER_NOTIFICATION_ICON,
    badge: DEFAULT_BROWSER_NOTIFICATION_BADGE,
    ...options,
  };

  if (registration) {
    await registration.showNotification(title, mergedOptions);
    return;
  }

  try {
    const notification = new window.Notification(title, mergedOptions);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch (error) {
    const isIllegalConstructorError =
      error instanceof TypeError &&
      error.message.includes('Illegal constructor');

    if (!isIllegalConstructorError) {
      throw error;
    }
  }
};

const getTileCoordinates = (
  tileId: number,
  mapSize: Server['configuration']['mapSize'],
) => tileIdToCoordinates(tileId, mapSize);

const getGatheredResourcesText = (
  troopAmount: number,
  t: TFunction,
  formatNumber: NotificationFactoryArgs['formatNumber'],
): string => {
  const [wood, clay, iron, wheat] =
    calculateGatherersHutGatheringResources(troopAmount);

  return [
    t('{{amount}} wood', { amount: formatNumber(wood) }),
    t('{{amount}} clay', { amount: formatNumber(clay) }),
    t('{{amount}} iron', { amount: formatNumber(iron) }),
    t('{{amount}} wheat', { amount: formatNumber(wheat) }),
  ].join(', ');
};

const getEventResolvedInfo = (
  event: EventApiNotificationEvent,
  {
    t,
    formatNumber,
    mapSize,
    playerVillagesMap,
    tribe,
  }: NotificationFactoryArgs,
): NotificationInfo | undefined => {
  if (isBuildingLevelChangeEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);
    const { level, previousLevel } = event;
    const isDowngradeEvent = level < previousLevel;

    const toastTitle = t(
      isDowngradeEvent
        ? '{{buildingName}} downgraded in {{villageName}}'
        : '{{buildingName}} upgraded in {{villageName}}',
      {
        buildingName,
        villageName,
      },
    );

    return {
      toastTitle,
      browserTitle: t(
        isDowngradeEvent
          ? '{{buildingName}} downgraded to level {{level}}'
          : '{{buildingName}} upgraded to level {{level}}',
        {
          buildingName,
          level,
        },
      ),
      browserBody: villageName,
      browserEnabledByDefault: true,
      illustrationSrc:
        getBuildingIllustrationSrc(event.buildingId, { level, tribe }) ??
        undefined,
      body: t(
        isDowngradeEvent
          ? '{{buildingName}} was downgraded to level {{level}} in {{villageName}}'
          : '{{buildingName}} was upgraded to level {{level}} in {{villageName}}',
        {
          buildingName,
          level,
          villageName,
        },
      ),
    };
  }

  if (isUnitResearchEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);

    const toastTitle = t('{{unitName}} researched in {{villageName}}', {
      unitName,
      villageName,
    });

    return {
      toastTitle,
      browserTitle: t('{{unitName}} researched', { unitName }),
      browserBody: villageName,
      browserEnabledByDefault: true,
      illustrationSrc:
        getBuildingIllustrationSrc('ACADEMY', { tribe }) ?? undefined,
    };
  }

  if (isUnitImprovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);
    const { level } = event;

    const toastTitle = t('{{unitName}} upgraded in {{villageName}}', {
      unitName,
      villageName,
    });

    return {
      toastTitle,
      browserTitle: t('{{unitName}} upgraded to level {{level}}', {
        unitName,
        level,
      }),
      browserBody: villageName,
      browserEnabledByDefault: true,
      illustrationSrc:
        getBuildingIllustrationSrc('SMITHY', { tribe }) ?? undefined,
      body: t(
        '{{unitName}} was upgraded to level {{level}} in {{villageName}}',
        {
          unitName,
          level,
          villageName,
        },
      ),
    };
  }

  if (isRelocationTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    const toastTitle = t('Relocation finished');

    return {
      toastTitle,
      body: t(
        'Troops relocated to coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isFindNewVillageTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    const toastTitle = t('New village founded');

    return {
      toastTitle,
      body: t(
        'Settlers from {{villageName}} found a new village at coordinates ({{x}}|{{y}})',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isGatherersHutGatheringTripEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const troopAmount = getTroopAmount(event.troops);

    return {
      toastTitle: t('Gathering expedition returned to {{villageName}}', {
        villageName,
      }),
      illustrationSrc:
        getBuildingIllustrationSrc('GATHERERS_HUT', { tribe }) ?? undefined,
      body: t('{{resources}} gathered by {{count}} troops', {
        count: troopAmount,
        resources: getGatheredResourcesText(troopAmount, t, formatNumber),
      }),
    };
  }

  if (isHuntersLodgeHuntEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;

    return {
      toastTitle: t('Hunting party returned to {{villageName}}', {
        villageName,
      }),
      illustrationSrc:
        getBuildingIllustrationSrc('HUNTERS_LODGE', { tribe }) ?? undefined,
      body: t('Hunting party returned with captured animals.', {
        level: event.huntingPartyLevel,
      }),
    };
  }

  return;
};

const getEventCreatedInfo = (
  event: EventApiNotificationEvent,
  { t, mapSize, playerVillagesMap, tribe }: NotificationFactoryArgs,
): NotificationInfo | undefined => {
  if (isBuildingLevelChangeEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);
    const { level, previousLevel } = event;
    const isDowngradeEvent = level < previousLevel;

    return {
      toastTitle: t(
        isDowngradeEvent
          ? '{{buildingName}} level {{level}} downgrade started in {{villageName}}'
          : '{{buildingName}} level {{level}} upgrade started in {{villageName}}',
        {
          buildingName,
          level,
          villageName,
        },
      ),
      illustrationSrc:
        getBuildingIllustrationSrc(event.buildingId, { level, tribe }) ??
        undefined,
    };
  }

  if (isUnitResearchEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);

    return {
      toastTitle: t('{{unitName}} research started in {{villageName}}', {
        unitName,
        villageName,
      }),
      illustrationSrc:
        getBuildingIllustrationSrc('ACADEMY', { tribe }) ?? undefined,
    };
  }

  if (isUnitImprovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);
    const { level } = event;

    return {
      toastTitle: t(
        '{{unitName}} level {{level}} upgrade started in {{villageName}}',
        {
          unitName,
          level,
          villageName,
        },
      ),
      illustrationSrc:
        getBuildingIllustrationSrc('SMITHY', { tribe }) ?? undefined,
    };
  }

  if (isAdventureTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    return {
      toastTitle: t('Hero sent on adventure from {{villageName}}', {
        villageName,
      }),
    };
  }

  if (isHeroRevivalEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    return {
      toastTitle: t('Hero revival started in {{villageName}}', { villageName }),
    };
  }

  if (isReinforcementsTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Reinforcements sent to coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isRelocationTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Relocation of troops to coordinates ({{x}}|{{y}}) has started from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isFindNewVillageTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Settlers sent to found a new village at coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isOasisOccupationTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Troops sent to occupy oasis at coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isGatherersHutGatheringTripEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const troopAmount = getTroopAmount(event.troops);

    return {
      toastTitle: t(
        'Gathering party of {{count}} troops sent out from {{villageName}}',
        {
          count: troopAmount,
          villageName,
        },
      ),
      illustrationSrc:
        getBuildingIllustrationSrc('GATHERERS_HUT', { tribe }) ?? undefined,
    };
  }

  if (isHuntersLodgeHuntEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;

    return {
      toastTitle: t(
        'Level {{level}} hunting party sent out from {{villageName}}',
        {
          level: event.huntingPartyLevel,
          villageName,
        },
      ),
      illustrationSrc:
        getBuildingIllustrationSrc('HUNTERS_LODGE', { tribe }) ?? undefined,
    };
  }

  if (isAnimalCageProductionEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;

    return {
      toastTitle: t(
        'Added {{count}} animal cages to production queue in {{villageName}}',
        {
          count: event.amount,
          villageName,
        },
      ),
    };
  }

  if (isTroopTrainingEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);
    const { amount } = event;

    return {
      toastTitle: t(
        'Added {{count}} {{unitName}} to training queue in {{villageName}}',
        {
          count: amount,
          unitName,
          villageName,
        },
      ),
    };
  }

  return;
};

const getScheduledBuildingConstructionCancelledInfo = (
  event: ScheduledBuildingConstructionCancelledNotificationEvent,
  { t, formatNumber, playerVillagesMap, tribe }: NotificationFactoryArgs,
): NotificationInfo => {
  const villageName = playerVillagesMap.get(event.villageId)!;
  const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);
  const { level } = event;
  const body =
    event.reasonDetail.type === 'missing-resources'
      ? t(
          'Queued construction was cancelled because resources were missing: {{wood}} wood, {{clay}} clay, {{iron}} iron, {{wheat}} wheat.',
          {
            wood: formatNumber(event.reasonDetail.missingResources[0]),
            clay: formatNumber(event.reasonDetail.missingResources[1]),
            iron: formatNumber(event.reasonDetail.missingResources[2]),
            wheat: formatNumber(event.reasonDetail.missingResources[3]),
          },
        )
      : t(
          event.reasonDetail.unmetRequirements.length === 1
            ? 'Queued construction was cancelled because 1 requirement was missing.'
            : 'Queued construction was cancelled because {{count}} requirements were missing.',
          {
            count: event.reasonDetail.unmetRequirements.length,
          },
        );

  return {
    toastTitle: t(
      level === 1
        ? '{{buildingName}} construction cancelled in {{villageName}}'
        : '{{buildingName}} level {{level}} upgrade cancelled in {{villageName}}',
      {
        buildingName,
        level,
        villageName,
      },
    ),
    illustrationSrc:
      getBuildingIllustrationSrc(event.buildingId, { level, tribe }) ??
      undefined,
    body,
  };
};

type NotifierProps = {
  serverSlug: Server['slug'];
};

export const Notifier = ({ serverSlug }: NotifierProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const getNotificationPreference = useGetNotificationPreference();
  const { subscribeToApiWorkerNotifications } = useApiWorker(serverSlug);
  const notificationPermission = useNotificationPermission();
  const isTabFocused = useTabFocus();
  const { server, mapSize } = useServer();
  const { playerVillages } = usePlayerVillageListing();
  const tribe = useTribe();

  const playerVillagesMap = useMemo(() => {
    return new Map<Village['id'], Village['name']>(
      playerVillages.map(({ id, name }) => [id, name]),
    );
  }, [playerVillages]);

  useEffect(() => {
    const notify = async (
      id: string,
      {
        toastTitle,
        browserTitle,
        browserBody,
        body,
        illustrationSrc,
        browserEnabledByDefault = false,
      }: NotificationInfo,
      variant?: 'warning' | 'error',
    ) => {
      const showIllustrationIcon = !variant && Boolean(illustrationSrc);

      gameToast(id, toastTitle, {
        description: body,
        variant,
        richColors: variant ? true : undefined,
        icon: showIllustrationIcon ? (
          <img
            src={illustrationSrc}
            alt=""
            className="size-9 shrink-0 object-contain drop-shadow-xs"
          />
        ) : undefined,
        classNames: showIllustrationIcon
          ? { icon: 'size-9! w-9! h-9! shrink-0! mr-1!' }
          : undefined,
      });

      if (
        !isGameNotificationEnabled('browser') ||
        notificationPermission !== 'granted' ||
        isTabFocused
      ) {
        return;
      }

      const preference = getNotificationPreference(id);
      if (preference?.browserEnabled ?? browserEnabledByDefault) {
        const finalTitle = browserTitle ?? toastTitle;
        const baseBody = browserBody ?? body;
        const finalBody = baseBody
          ? `${baseBody} · ${server.name}`
          : server.name;

        await showBrowserNotification(finalTitle, {
          body: finalBody,
          icon: illustrationSrc ?? DEFAULT_BROWSER_NOTIFICATION_ICON,
        });
      }
    };

    const handleMessage = async (event: MessageEvent<ApiNotificationEvent>) => {
      if (isEventCreatedNotificationMessageEvent(event)) {
        const { data } = event;
        const info = getEventCreatedInfo(data, {
          formatNumber,
          t,
          mapSize,
          playerVillagesMap,
          tribe,
        });

        if (info) {
          await notify(`event-started:${data.type}`, info);
        }
        return;
      }

      if (
        isScheduledBuildingConstructionCancelledNotificationMessageEvent(event)
      ) {
        const { data } = event;
        const info = getScheduledBuildingConstructionCancelledInfo(data, {
          formatNumber,
          t,
          mapSize,
          playerVillagesMap,
          tribe,
        });

        await notify(
          'scheduled-building-construction-cancelled',
          info,
          'warning',
        );
        return;
      }

      if (isControllerMessageErrorNotificationMessageEvent(event)) {
        const { data } = event;
        const {
          error: { message },
        } = data;

        await notify(
          'game-error',
          { toastTitle: t('An error has occurred'), body: message },
          'error',
        );
        return;
      }

      if (!isEventResolvedNotificationMessageEvent(event)) {
        return;
      }

      const { data } = event;

      const info = getEventResolvedInfo(data, {
        formatNumber,
        t,
        mapSize,
        playerVillagesMap,
        tribe,
      });

      if (!info) {
        return;
      }

      await notify(`event-resolved:${data.type}`, info);
    };

    return subscribeToApiWorkerNotifications(handleMessage);
  }, [
    formatNumber,
    gameToast,
    getNotificationPreference,
    t,
    notificationPermission,
    isTabFocused,
    server,
    mapSize,
    playerVillagesMap,
    tribe,
    subscribeToApiWorkerNotifications,
  ]);

  return null;
};
