import { clsx } from 'clsx';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { Resource } from '@pillage-first/types/models/resource';
import {
  formatNumberWithCommas,
  truncateToShortForm,
} from '@pillage-first/utils/format';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useCalculatedResource } from 'app/(game)/(village-slug)/hooks/use-calculated-resource';
import { Icon } from 'app/components/icon';
import { type IntlFormatters, useIntl } from 'app/hooks/use-intl';
import { formatFutureTimestamp } from 'app/utils/time';

type ResourceStorageTooltipArgs = {
  resource: Resource;
  calculatedResourceAmount: number;
  storageCapacity: number;
  isFull: boolean;
  hasNegativeProduction: boolean;
  storageLimitAt: number | null;
  currentTimestamp: number;
  intl: IntlFormatters;
  t: TFunction;
};

export const getResourceStorageTooltip = ({
  resource,
  calculatedResourceAmount,
  storageCapacity,
  isFull,
  hasNegativeProduction,
  storageLimitAt,
  currentTimestamp,
  intl,
  t,
}: ResourceStorageTooltipArgs): string => {
  const storage =
    resource === 'wheat'
      ? t('BUILDINGS.GRANARY.NAME')
      : t('BUILDINGS.WAREHOUSE.NAME');

  if (hasNegativeProduction) {
    if (calculatedResourceAmount <= 0 || storageLimitAt === null) {
      return t('{{storage}} is empty', { storage });
    }

    const { isToday, formattedDate } = formatFutureTimestamp(
      storageLimitAt,
      currentTimestamp,
      intl,
    );

    return t(
      isToday
        ? 'Time until {{storage}} is empty (at {{formattedDate}})'
        : 'Time until {{storage}} is empty (on {{formattedDate}})',
      { storage, formattedDate },
    );
  }

  if (isFull || calculatedResourceAmount >= storageCapacity) {
    return t('{{storage}} is full', { storage });
  }

  if (storageLimitAt === null) {
    return t('{{storage}} will not fill at current production', { storage });
  }

  const { isToday, formattedDate } = formatFutureTimestamp(
    storageLimitAt,
    currentTimestamp,
    intl,
  );

  return t(
    isToday
      ? 'Time until {{storage}} is full (at {{formattedDate}})'
      : 'Time until {{storage}} is full (on {{formattedDate}})',
    { storage, formattedDate },
  );
};

type ResourceCounterProps = {
  resource: Resource;
  showDetails?: boolean;
};

export const ResourceCounter = ({
  resource,
  showDetails = true,
}: ResourceCounterProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');

  const {
    calculatedResourceAmount,
    hourlyProduction,
    storageCapacity,
    isFull,
    hasNegativeProduction,
    storageLimitAt,
  } = useCalculatedResource(resource);

  const storagePercentage = (calculatedResourceAmount / storageCapacity) * 100;
  const storageTooltip = getResourceStorageTooltip({
    resource,
    calculatedResourceAmount,
    storageCapacity,
    isFull,
    hasNegativeProduction,
    storageLimitAt,
    currentTimestamp: Date.now(),
    intl,
    t,
  });

  const formattedCurrentAmount = formatNumberWithCommas(
    calculatedResourceAmount,
  );

  const formattedStorageCapacity = truncateToShortForm(storageCapacity);
  const formattedHourlyProduction = isWiderThanLg
    ? formatNumberWithCommas(hourlyProduction)
    : truncateToShortForm(hourlyProduction);

  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex w-full items-center justify-between gap-1">
        <Icon
          className="size-4 lg:size-5 shrink-0"
          type={resource}
        />
        <span className="inline-flex items-baseline tabular-nums">
          <span className="text-xs lg:text-sm font-semibold leading-none text-foreground">
            {formattedCurrentAmount}
          </span>
          <span className="hidden lg:inline-flex text-2xs text-muted-foreground font-normal leading-none transition-colors">
            /{formattedStorageCapacity}
          </span>
        </span>
      </div>
      <div
        className={clsx(
          'relative flex box-content w-full rounded-full bg-muted/90 shadow-inner border border-border overflow-hidden transition-[height]',
          showDetails ? 'h-3' : 'h-1.5 lg:h-3',
        )}
        data-tooltip-content={storageTooltip}
        data-tooltip-id="general-tooltip"
        data-tooltip-place="bottom"
      >
        <div
          className={clsx(
            isFull || hasNegativeProduction
              ? 'bg-resource-bar-red border-resource-bar-red-border'
              : 'bg-resource-bar-green border-resource-bar-green-border',
            calculatedResourceAmount !== 0 && 'border-r',
            'h-full shrink-0 rounded-full transition-[width]',
          )}
          style={{
            width: `${Math.min(100, Math.max(0, storagePercentage))}%`,
          }}
        />
        {storageLimitAt !== null && showDetails && (
          <span className="absolute inset-0 flex items-center justify-center px-1 overflow-hidden whitespace-nowrap text-[9px] lg:text-2xs leading-none font-semibold tabular-nums text-foreground [text-shadow:0_0_2px_var(--background),0_0_2px_var(--background),0_0_1px_var(--background)]">
            <span className="truncate">
              <Countdown endsAt={storageLimitAt} />
            </span>
          </span>
        )}
      </div>
      <div
        aria-hidden={!showDetails}
        className={clsx(
          showDetails
            ? 'grid-rows-[1fr] opacity-100'
            : 'grid-rows-[0fr] opacity-0',
          'grid transition-all duration-300 ease-out lg:grid-rows-[1fr] lg:opacity-100',
        )}
      >
        <div className="overflow-hidden">
          <div className="flex justify-between lg:justify-end items-center text-muted-foreground tabular-nums">
            <span className="inline-flex lg:hidden text-2xs md:text-xs">
              {formattedStorageCapacity}
            </span>
            <span className="inline-flex text-2xs md:text-xs font-medium">
              {formattedHourlyProduction}/h
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
