import type { TFunction } from 'i18next';
import { describe, expect, test } from 'vitest';
import { getResourceStorageTooltip } from 'app/(game)/(village-slug)/components/resource-counter';
import type { IntlFormatters } from 'app/hooks/use-intl';

const createIntl = (): IntlFormatters => ({
  formatNumber: (value) => value.toLocaleString('en-US'),
  percentage: new Intl.NumberFormat('en-US', {
    style: 'percent',
    maximumFractionDigits: 1,
  }),
  dateTime: new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  }),
  duration: new Intl.DurationFormat('en-US', {
    style: 'narrow',
    secondsDisplay: 'always',
  }),
  list: new Intl.ListFormat('en-US', {
    style: 'long',
    type: 'conjunction',
  }),
  relativeTime: new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' }),
  time: new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  }),
});

const translations: Record<string, string> = {
  'BUILDINGS.WAREHOUSE.NAME': 'Warehouse',
  'BUILDINGS.GRANARY.NAME': 'Granary',
};

const mockT = ((key: string, options?: Record<string, string>) => {
  let result = translations[key] ?? key;
  if (!options) {
    return result;
  }

  for (const [placeholder, value] of Object.entries(options)) {
    result = result.replaceAll(`{{${placeholder}}}`, value);
  }

  return result;
}) as unknown as TFunction;

describe(getResourceStorageTooltip, () => {
  const intl = createIntl();
  const baseTime = new Date(2026, 5, 10, 10, 0, 0).getTime();

  test('explains warehouse fill countdown happening today', () => {
    const storageLimitAt = new Date(2026, 5, 10, 14, 30, 15).getTime();

    expect(
      getResourceStorageTooltip({
        resource: 'iron',
        calculatedResourceAmount: 48,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: false,
        storageLimitAt,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe('Time until Warehouse is full (at 14:30:15)');
  });

  test('explains granary fill countdown happening on a future day', () => {
    const storageLimitAt = new Date(2026, 5, 12, 8, 15, 0).getTime();
    const formattedDate = intl.dateTime.format(new Date(storageLimitAt));

    expect(
      getResourceStorageTooltip({
        resource: 'wheat',
        calculatedResourceAmount: 678,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: false,
        storageLimitAt,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe(`Time until Granary is full (on ${formattedDate})`);
  });

  test('explains granary empty countdown when production is negative', () => {
    const storageLimitAt = new Date(2026, 5, 10, 12, 45, 0).getTime();

    expect(
      getResourceStorageTooltip({
        resource: 'wheat',
        calculatedResourceAmount: 200,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: true,
        storageLimitAt,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe('Time until Granary is empty (at 12:45:00)');
  });

  test('explains granary empty countdown on a future day', () => {
    const storageLimitAt = new Date(2026, 5, 11, 6, 0, 0).getTime();
    const formattedDate = intl.dateTime.format(new Date(storageLimitAt));

    expect(
      getResourceStorageTooltip({
        resource: 'wheat',
        calculatedResourceAmount: 500,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: true,
        storageLimitAt,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe(`Time until Granary is empty (on ${formattedDate})`);
  });

  test('shows empty state when negative production has depleted storage', () => {
    expect(
      getResourceStorageTooltip({
        resource: 'wheat',
        calculatedResourceAmount: 0,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: true,
        storageLimitAt: baseTime,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe('Granary is empty');
  });

  test('shows full state when warehouse is at capacity', () => {
    expect(
      getResourceStorageTooltip({
        resource: 'wood',
        calculatedResourceAmount: 1200,
        storageCapacity: 1200,
        isFull: true,
        hasNegativeProduction: false,
        storageLimitAt: null,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe('Warehouse is full');
  });

  test('shows full state when storage is overfilled with non-negative production', () => {
    expect(
      getResourceStorageTooltip({
        resource: 'clay',
        calculatedResourceAmount: 1500,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: false,
        storageLimitAt: null,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe('Warehouse is full');
  });

  test('explains zero production when storage is not full', () => {
    expect(
      getResourceStorageTooltip({
        resource: 'wheat',
        calculatedResourceAmount: 400,
        storageCapacity: 1200,
        isFull: false,
        hasNegativeProduction: false,
        storageLimitAt: null,
        currentTimestamp: baseTime,
        intl,
        t: mockT,
      }),
    ).toBe('Granary will not fill at current production');
  });
});
