import { useId } from 'react';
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
  getResourceInputMax,
  getTotalResources,
  resourceTypes,
} from '../utils/resources';
import type { MarketplaceSendResourcesFormValues } from '../utils/schema';
import { getFillAllocation, type TargetRoom } from '../utils/target-room';

type ResourceSelectorProps = {
  availableLabel?: string;
  availableResources: ResourcesType;
  merchantCapacity: number;
  selectedResources: ResourcesType;
  // Leave undefined to hide the room figures; null means not known yet.
  targetRoom?: TargetRoom | null;
  totalCapacity: number;
};

export const ResourceSelector = ({
  availableLabel,
  availableResources,
  merchantCapacity,
  selectedResources,
  targetRoom,
  totalCapacity,
}: ResourceSelectorProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const idPrefix = useId();
  const form = useFormContext<MarketplaceSendResourcesFormValues>();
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

  const splitEvenly = () => {
    const allocation: ResourcesType = { wood: 0, clay: 0, iron: 0, wheat: 0 };
    let remainingCapacity = totalCapacity;
    let activeResources = resourceTypes.filter(
      (resource) => availableResources[resource] > 0,
    );

    while (remainingCapacity > 0 && activeResources.length > 0) {
      const share = Math.floor(remainingCapacity / activeResources.length);

      if (share === 0) {
        for (const resource of activeResources) {
          if (remainingCapacity <= 0) {
            break;
          }
          const add = Math.min(
            1,
            availableResources[resource] - allocation[resource],
          );
          if (add > 0) {
            allocation[resource] += add;
            remainingCapacity -= add;
          }
        }
        break;
      }

      let madeProgress = false;
      const nextActive: Resource[] = [];

      for (const resource of activeResources) {
        const room = availableResources[resource] - allocation[resource];
        const add = Math.min(share, room);
        if (add > 0) {
          allocation[resource] += add;
          remainingCapacity -= add;
          madeProgress = true;
        }
        if (availableResources[resource] - allocation[resource] > 0) {
          nextActive.push(resource);
        }
      }

      if (!madeProgress) {
        break;
      }

      activeResources = nextActive;
    }

    for (const resource of resourceTypes) {
      setResourceAmount(resource, allocation[resource]);
    }
  };

  const fillAllocation = targetRoom
    ? getFillAllocation({ availableResources, targetRoom, totalCapacity })
    : null;

  const fillToCapacity = () => {
    if (!fillAllocation) {
      return;
    }

    for (const resource of resourceTypes) {
      setResourceAmount(resource, fillAllocation[resource]);
    }
  };

  const clearAll = () => {
    for (const resource of resourceTypes) {
      setResourceAmount(resource, 0);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {targetRoom !== undefined && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              !fillAllocation || getTotalResources(fillAllocation) === 0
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
    </div>
  );
};
