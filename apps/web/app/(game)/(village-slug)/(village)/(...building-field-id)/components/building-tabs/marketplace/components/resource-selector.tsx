import { useId, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type {
  Resource,
  Resources as ResourcesType,
} from '@pillage-first/types/models/resource';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { FormControl, FormField, FormItem } from 'app/components/ui/form';
import { Input } from 'app/components/ui/input';
import { useIntl } from 'app/hooks/use-intl';
import {
  clampResourceAmount,
  emptyResources,
  getEvenSplit,
  getLowerResources,
  getResourceInputMax,
  getTotalResources,
  resourceTypes,
} from '../utils/resources';
import type { MarketplaceSendResourcesFormValues } from '../utils/schema';
import {
  getFillAllocation,
  getOverflow,
  type TargetRoom,
} from '../utils/target-room';
import { ResourceAmounts } from './resource-amounts';

type ResourceSelectorProps = {
  availableLabel?: string;
  availableResources: ResourcesType;
  merchantCapacity: number;
  // The most that can leave without cancelling a queued upgrade.
  safeResources?: ResourcesType | null;
  selectedResources: ResourcesType;
  // Leave undefined to hide the room figures; null means not known yet.
  targetRoom?: TargetRoom | null;
  totalCapacity: number;
};

export const ResourceSelector = ({
  availableLabel,
  availableResources,
  merchantCapacity,
  safeResources,
  selectedResources,
  targetRoom,
  totalCapacity,
}: ResourceSelectorProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const idPrefix = useId();
  const form = useFormContext<MarketplaceSendResourcesFormValues>();
  const [lastFill, setLastFill] = useState<{
    allocation: ResourcesType;
    full: ResourcesType;
  } | null>(null);
  const resolvedAvailableLabel = availableLabel ?? t('Available');

  const setResourceAmount = (resource: Resource, value: number) => {
    form.setValue(`resources.${resource}`, value, { shouldValidate: true });
  };

  const incrementResourceAmount = (resource: Resource, maxAmount: number) => {
    setResourceAmount(
      resource,
      Math.min(selectedResources[resource] + merchantCapacity, maxAmount),
    );
  };

  const decrementResourceAmount = (resource: Resource) => {
    setResourceAmount(
      resource,
      Math.max(0, selectedResources[resource] - merchantCapacity),
    );
  };

  const totalAvailable = getTotalResources(availableResources);
  const totalSelected = getTotalResources(selectedResources);

  const applyAllocation = (allocation: ResourcesType) => {
    for (const resource of resourceTypes) {
      setResourceAmount(resource, allocation[resource]);
    }
  };

  // One-click fills leave the build queue enough to go ahead. `full` is the
  // same fill without that limit, for the "Fill anyway" button.
  const fillWithin = (
    getAllocation: (limits: ResourcesType) => ResourcesType,
  ) => {
    const full = getAllocation(availableResources);
    const allocation = safeResources
      ? getAllocation(getLowerResources(availableResources, safeResources))
      : full;

    applyAllocation(allocation);
    setLastFill({ allocation, full });
  };

  const splitEvenly = () => {
    fillWithin((limits) => getEvenSplit(limits, totalCapacity));
  };

  const fullFillAllocation = targetRoom
    ? getFillAllocation({ availableResources, targetRoom, totalCapacity })
    : null;

  const fillToCapacity = () => {
    if (!targetRoom) {
      return;
    }

    fillWithin((limits) =>
      getFillAllocation({
        availableResources: limits,
        targetRoom,
        totalCapacity,
      }),
    );
  };

  const clearAll = () => {
    applyAllocation(emptyResources);
    setLastFill(null);
  };

  // Hidden again as soon as an amount is edited.
  const keptBack =
    lastFill &&
    resourceTypes.every(
      (resource) =>
        selectedResources[resource] === lastFill.allocation[resource],
    )
      ? getOverflow(lastFill.full, lastFill.allocation)
      : emptyResources;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {targetRoom !== undefined && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              !fullFillAllocation || getTotalResources(fullFillAllocation) === 0
            }
            onClick={fillToCapacity}
          >
            {t('Fill to capacity')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={totalCapacity === 0 || totalAvailable === 0}
          onClick={splitEvenly}
        >
          {t('Split evenly')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={totalSelected === 0}
          onClick={clearAll}
        >
          {t('Clear')}
        </Button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {resourceTypes.map((resource) => {
          const maxAmount = getResourceInputMax({
            availableResources,
            selectedResources,
            resource,
            totalCapacity,
          });
          const selectedAmount = selectedResources[resource];
          const inputId = `${idPrefix}-${resource}`;
          const resourceName = t(`ICONS.${resource}`);

          return (
            <FormField
              key={resource}
              control={form.control}
              name={`resources.${resource}`}
              render={({ field }) => (
                <FormItem className="flex flex-col gap-2">
                  <div className="flex justify-between gap-2">
                    <label
                      htmlFor={inputId}
                      className="flex items-center gap-1"
                    >
                      <Icon
                        type={resource}
                        className="size-5"
                      />
                      <span className="sr-only">{resourceName}</span>
                    </label>
                    <button
                      type="button"
                      aria-label={t('Set maximum {{resource}} ({{max}})', {
                        resource: resourceName,
                        max: formatNumber(maxAmount),
                      })}
                      className="text-sm font-medium text-green-600 hover:underline disabled:text-gray-400 disabled:no-underline dark:text-green-400 dark:disabled:text-gray-500"
                      disabled={maxAmount === 0}
                      onClick={() => setResourceAmount(resource, maxAmount)}
                    >
                      ({formatNumber(maxAmount)})
                    </button>
                  </div>
                  <FormControl>
                    <Input
                      id={inputId}
                      type="number"
                      min={0}
                      max={maxAmount}
                      value={field.value === 0 ? '' : field.value}
                      placeholder="0"
                      className="bg-emerald-50/50 dark:bg-emerald-950/20"
                      onChange={(event) => {
                        field.onChange(
                          clampResourceAmount(event.target.value, maxAmount),
                        );
                      }}
                    />
                  </FormControl>
                  <div className="flex justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      size="fit"
                      className="text-xs p-1!"
                      disabled={selectedAmount <= 0}
                      onClick={() => decrementResourceAmount(resource)}
                    >
                      - {merchantCapacity}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="fit"
                      className="text-xs p-1!"
                      disabled={maxAmount === 0 || selectedAmount >= maxAmount}
                      onClick={() =>
                        incrementResourceAmount(resource, maxAmount)
                      }
                    >
                      + {merchantCapacity}
                    </Button>
                  </div>
                  <Text className="text-xs text-muted-foreground">
                    {resolvedAvailableLabel}:{' '}
                    {formatNumber(availableResources[resource])}
                  </Text>
                  {targetRoom && (
                    <Text
                      className="text-xs"
                      variant={
                        selectedAmount > targetRoom.room[resource]
                          ? 'orange'
                          : 'muted'
                      }
                    >
                      {t('Room on arrival')}:{' '}
                      {formatNumber(targetRoom.room[resource])}
                    </Text>
                  )}
                </FormItem>
              )}
            />
          );
        })}
      </div>
      {lastFill && getTotalResources(keptBack) > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums"
        >
          <span>{t('Kept back for your build queue:')}</span>
          <ResourceAmounts resources={keptBack} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              applyAllocation(lastFill.full);
              setLastFill(null);
            }}
          >
            {t('Fill anyway')}
          </Button>
        </div>
      )}
    </div>
  );
};
