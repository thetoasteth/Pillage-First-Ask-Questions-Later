import { clsx } from 'clsx';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import {
  setGameNotificationEnabled,
  useGameNotificationEnabled,
} from 'app/(game)/hooks/use-game-notification-preferences';
import { useGetNotificationPreference } from 'app/(game)/hooks/use-get-notification-preference';
import {
  requestNotificationPermission,
  useNotificationPermission,
} from 'app/(game)/hooks/use-notification-permission';
import { useUpdateNotificationPreference } from 'app/(game)/hooks/use-update-notification-preference';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { Label } from 'app/components/ui/label';
import { Separator } from 'app/components/ui/separator';
import { Skeleton } from 'app/components/ui/skeleton';
import { Switch } from 'app/components/ui/switch';

type NotificationEventDefinition = {
  id: string;
  labelKey: string;
  browserEnabledByDefault?: boolean;
};

type NotificationEventGroup = {
  titleKey: string;
  items: readonly NotificationEventDefinition[];
};

const NOTIFICATION_EVENT_GROUPS: readonly NotificationEventGroup[] = [
  {
    titleKey: 'Completed events & alerts',
    items: [
      {
        id: 'event-resolved:buildingLevelChange',
        labelKey: 'Building upgrade or downgrade finished',
        browserEnabledByDefault: true,
      },
      {
        id: 'event-resolved:unitResearch',
        labelKey: 'Unit research finished',
        browserEnabledByDefault: true,
      },
      {
        id: 'event-resolved:unitImprovement',
        labelKey: 'Unit improvement finished',
        browserEnabledByDefault: true,
      },
      {
        id: 'event-resolved:troopMovementRelocation',
        labelKey: 'Troop relocation finished',
      },
      {
        id: 'event-resolved:troopMovementFindNewVillage',
        labelKey: 'New village founded',
      },
      {
        id: 'event-resolved:gatherersHutGatheringTrip',
        labelKey: 'Gathering expedition returned',
      },
      {
        id: 'event-resolved:huntersLodgeHunt',
        labelKey: 'Hunting party returned',
      },
      {
        id: 'scheduled-building-construction-cancelled',
        labelKey: 'Queued construction cancelled',
      },
    ],
  },
  {
    titleKey: 'Started actions',
    items: [
      {
        id: 'event-started:buildingLevelChange',
        labelKey: 'Building upgrade or downgrade started',
      },
      {
        id: 'event-started:unitResearch',
        labelKey: 'Unit research started',
      },
      {
        id: 'event-started:unitImprovement',
        labelKey: 'Unit improvement started',
      },
      {
        id: 'event-started:troopTraining',
        labelKey: 'Troop training queued',
      },
      {
        id: 'event-started:troopMovementAdventure',
        labelKey: 'Hero sent on adventure',
      },
      {
        id: 'event-started:heroRevival',
        labelKey: 'Hero revival started',
      },
      {
        id: 'event-started:troopMovementReinforcements',
        labelKey: 'Reinforcements sent',
      },
      {
        id: 'event-started:troopMovementRelocation',
        labelKey: 'Troop relocation started',
      },
      {
        id: 'event-started:troopMovementFindNewVillage',
        labelKey: 'Settlers sent',
      },
      {
        id: 'event-started:troopMovementOasisOccupation',
        labelKey: 'Oasis occupation sent',
      },
      {
        id: 'event-started:gatherersHutGatheringTrip',
        labelKey: 'Gathering expedition sent',
      },
      {
        id: 'event-started:huntersLodgeHunt',
        labelKey: 'Hunting party sent',
      },
      {
        id: 'event-started:animalCageProduction',
        labelKey: 'Animal cages queued',
      },
    ],
  },
];

type PerEventNotificationMatrixProps = {
  gameToastsEnabled: boolean;
  browserNotificationsEnabled: boolean;
};

const PerEventNotificationMatrix = ({
  gameToastsEnabled,
  browserNotificationsEnabled,
}: PerEventNotificationMatrixProps) => {
  const { t } = useTranslation();
  const getNotificationPreference = useGetNotificationPreference();
  const { mutate: updateNotificationPreference, isError } =
    useUpdateNotificationPreference();

  return (
    <SectionContent>
      <div className="flex flex-col gap-1">
        <Text as="h2">{t('Event notifications')}</Text>
        <span className="text-sm text-muted-foreground">
          {t(
            'Choose which events show in-game toasts or browser notifications when the tab is in the background.',
          )}
        </span>
      </div>

      {isError && (
        <Alert variant="error">
          {t('Could not save notification preferences. Please try again.')}
        </Alert>
      )}

      <div className="flex flex-col gap-5">
        {NOTIFICATION_EVENT_GROUPS.map((group) => (
          <div
            key={group.titleKey}
            className="flex flex-col gap-2"
          >
            <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-2 border-b border-border pb-1.5">
              <Text
                as="h3"
                className="text-sm font-semibold"
              >
                {t(group.titleKey)}
              </Text>
              <span
                className={clsx(
                  'text-center text-xs font-medium text-muted-foreground',
                  !gameToastsEnabled && 'opacity-50',
                )}
              >
                {t('Toast')}
              </span>
              <span
                className={clsx(
                  'text-center text-xs font-medium text-muted-foreground',
                  !browserNotificationsEnabled && 'opacity-50',
                )}
              >
                {t('Browser')}
              </span>
            </div>

            <div className="flex flex-col divide-y divide-border/60">
              {group.items.map(
                ({ id, labelKey, browserEnabledByDefault = false }) => {
                  const preference = getNotificationPreference(id);
                  const isToastEnabled = preference?.toastEnabled ?? true;
                  const isBrowserEnabled =
                    preference?.browserEnabled ?? browserEnabledByDefault;
                  const label = t(labelKey);

                  return (
                    <div
                      key={id}
                      className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-2 py-2"
                    >
                      <span className="text-sm text-foreground">{label}</span>
                      <div className="flex justify-center">
                        <Switch
                          aria-label={`${label} - ${t('In-game toasts')}`}
                          checked={isToastEnabled}
                          disabled={!gameToastsEnabled}
                          onCheckedChange={(checked) => {
                            updateNotificationPreference({
                              notificationId: id,
                              toastEnabled: checked,
                            });
                          }}
                        />
                      </div>
                      <div className="flex justify-center">
                        <Switch
                          aria-label={`${label} - ${t('Browser notifications')}`}
                          checked={isBrowserEnabled}
                          disabled={!browserNotificationsEnabled}
                          onCheckedChange={(checked) => {
                            updateNotificationPreference({
                              notificationId: id,
                              browserEnabled: checked,
                            });
                          }}
                        />
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </div>
        ))}
      </div>
    </SectionContent>
  );
};

export const NotificationPreferences = () => {
  const { t } = useTranslation();
  const notificationPermission = useNotificationPermission();
  const browserNotificationsEnabled = useGameNotificationEnabled('browser');
  const gameToastsEnabled = useGameNotificationEnabled('toast');

  return (
    <Section>
      <SectionContent>
        <Text as="h2">{t('Notifications')}</Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="game-toasts"
              className="text-sm font-semibold"
            >
              {t('In-game toasts')}
            </Label>
            <span className="text-sm text-muted-foreground">
              {t('Show toast popups while playing.')}
            </span>
          </div>
          <Switch
            id="game-toasts"
            checked={gameToastsEnabled}
            onCheckedChange={(enabled) =>
              setGameNotificationEnabled('toast', enabled)
            }
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="browser-notifications"
              className="text-sm font-semibold"
            >
              {t('Browser notifications')}
            </Label>
            <span className="text-sm text-muted-foreground">
              {t(
                'Allow browser alerts when the game tab is in the background.',
              )}
            </span>
          </div>
          <Switch
            id="browser-notifications"
            checked={browserNotificationsEnabled}
            onCheckedChange={(enabled) => {
              setGameNotificationEnabled('browser', enabled);
              if (enabled && notificationPermission === 'default') {
                void requestNotificationPermission();
              }
            }}
          />
        </div>
        {browserNotificationsEnabled &&
          notificationPermission === 'not-available' && (
            <Alert variant="error">
              {t('Notifications are not available on your device.')}
            </Alert>
          )}
        {browserNotificationsEnabled && notificationPermission === 'denied' && (
          <>
            <Alert variant="error">
              {t(
                "You've blocked notifications for this site. To receive alerts, you'll need to re-enable them in your browser settings.",
              )}
            </Alert>
            <ul className="flex flex-col gap-4 mt-4">
              <li>
                <Text>
                  <b>Chrome/Edge/Vivaldi/Brave: </b>
                  {t(
                    'Click the padlock icon in the address bar > Site settings > Set Notifications to "Allow", or manually visit: ',
                  )}
                  <span className="flex overflow-x-scroll scrollbar-hidden">
                    <code>chrome://settings/content/notifications</code>
                  </span>
                </Text>
              </li>
              <li>
                <Text>
                  <b>Firefox: </b>
                  {t(
                    'Click the padlock icon in the address bar > Click the arrow > More Information > Permissions tab > Set Send Notifications to "Allow" or manually visit: ',
                  )}
                  <span className="flex overflow-x-scroll scrollbar-hidden">
                    <code>about:preferences#privacy</code>
                  </span>
                </Text>
              </li>
              <li>
                <Text>
                  <b>Safari: </b>
                  {t(
                    'Safari > Settings/Preferences > Websites > Notifications',
                  )}
                </Text>
              </li>
            </ul>
          </>
        )}
        {browserNotificationsEnabled &&
          notificationPermission === 'default' && (
            <div className="flex flex-col md:flex-row gap-2">
              <div className="flex flex-4 gap-1 flex-col">
                <span className="text-sm font-medium text-foreground">
                  {t('Enable notifications')}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t(
                    'You\'ve not yet enabled notifications for this site. To receive alerts, you\'ll need to enable them by clicking on the "Enable notifications" button.',
                  )}
                </span>
              </div>
              <div className="flex flex-1 justify-start md:justify-end items-center">
                <Button
                  size="fit"
                  onClick={requestNotificationPermission}
                >
                  {t('Enable notifications')}
                </Button>
              </div>
            </div>
          )}
      </SectionContent>
      <Separator orientation="horizontal" />
      <Suspense
        fallback={
          <SectionContent>
            <Skeleton className="h-6 w-48" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </SectionContent>
        }
      >
        <PerEventNotificationMatrix
          gameToastsEnabled={gameToastsEnabled}
          browserNotificationsEnabled={browserNotificationsEnabled}
        />
      </Suspense>
    </Section>
  );
};
