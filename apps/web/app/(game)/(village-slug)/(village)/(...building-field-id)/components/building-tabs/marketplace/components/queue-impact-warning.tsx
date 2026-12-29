import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Resources } from '@pillage-first/types/models/resource';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { Button } from 'app/components/ui/button';
import { useIntl } from 'app/hooks/use-intl';
import { formatDuration } from 'app/utils/time';
import type { AffectedUpgrade } from '../utils/queue-impact';
import { ResourceAmounts } from './resource-amounts';

const MINUTE_MS = 60_000;

type QueueImpactWarningProps = {
  affectedUpgrades: AffectedUpgrade[];
  onApply: (resources: Resources) => void;
  reducedResources: Resources;
  // Null when there is nothing useful to add in place of what was taken out.
  rebalancedResources: Resources | null;
};

export const QueueImpactWarning = ({
  affectedUpgrades,
  onApply,
  reducedResources,
  rebalancedResources,
}: QueueImpactWarningProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const currentMinute = useSyncExternalStore(subscribeToTimer, () =>
    Math.floor(getCurrentTime() / MINUTE_MS),
  );

  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-lg border border-warning/40 px-3 py-2 text-sm"
    >
      <span className="font-medium text-warning">
        {t('Sending this will cancel queued upgrades:')}
      </span>
      <ul className="flex flex-col gap-1.5">
        {affectedUpgrades.map(
          ({ isFollowUp, missingResources, startsAt, upgrade }) => {
            const [wood, clay, iron, wheat] = missingResources;
            const minutesLeft = Math.max(
              1,
              Math.ceil(startsAt / MINUTE_MS - currentMinute),
            );

            return (
              <li
                key={upgrade.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums"
              >
                <span className="font-medium">
                  {t('{{building}} level {{level}}', {
                    building: t(`BUILDINGS.${upgrade.buildingId}.NAME`),
                    level: upgrade.level,
                  })}
                </span>
                {isFollowUp ? (
                  <span className="text-muted-foreground">
                    {t('Depends on the level before it')}
                  </span>
                ) : (
                  <>
                    <span className="flex flex-wrap items-center gap-x-2">
                      {t('Short by')}
                      <ResourceAmounts
                        resources={{ wood, clay, iron, wheat }}
                      />
                    </span>
                    <span className="text-muted-foreground">
                      {t('Starts in {{time}}', {
                        time: formatDuration(minutesLeft * MINUTE_MS, intl, {
                          omitZeroSeconds: true,
                        }),
                      })}
                    </span>
                  </>
                )}
              </li>
            );
          },
        )}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onApply(reducedResources)}
        >
          {t('Reduce to protect queue')}
        </Button>
        {rebalancedResources && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onApply(rebalancedResources)}
          >
            {t('Reduce and rebalance')}
          </Button>
        )}
      </div>
    </div>
  );
};
