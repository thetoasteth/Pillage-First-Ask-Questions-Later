// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Resources } from '@pillage-first/types/models/resource';
import { emptyResources } from '../../utils/resources';
import type { MarketplaceSendResourcesFormValues } from '../../utils/schema';
import { ResourceSelector } from '../resource-selector';

vi.mock('app/components/icon', () => ({ Icon: () => null }));

const all = (amount: number): Resources => ({
  wood: amount,
  clay: amount,
  iron: amount,
  wheat: amount,
});

const TestForm = ({ safeResources }: { safeResources: Resources | null }) => {
  const form = useForm<MarketplaceSendResourcesFormValues>({
    defaultValues: { repeatCount: 1, resources: emptyResources },
  });

  return (
    <FormProvider {...form}>
      <ResourceSelector
        availableResources={all(500)}
        merchantCapacity={500}
        safeResources={safeResources}
        selectedResources={form.watch('resources')}
        targetRoom={{
          capacity: all(1000),
          fillRoom: all(400),
          reserved: emptyResources,
          room: all(400),
        }}
        totalCapacity={5000}
      />
    </FormProvider>
  );
};

const getAmounts = () =>
  screen
    .getAllByRole<HTMLInputElement>('spinbutton')
    .map(({ value }) => Number(value));

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

describe(ResourceSelector, () => {
  afterEach(cleanup);

  test('keeps resources back for the queue, with a way to fill anyway', () => {
    render(<TestForm safeResources={{ ...all(500), wood: 150 }} />);

    click('Fill to capacity');
    expect(getAmounts()).toStrictEqual([150, 400, 400, 400]);
    expect(screen.getByRole('status').textContent).toContain('250');

    click('Fill anyway');
    expect(getAmounts()).toStrictEqual([400, 400, 400, 400]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('hides the note once an amount is edited', () => {
    render(<TestForm safeResources={{ ...all(500), wood: 150 }} />);

    click('Split evenly');
    expect(getAmounts()).toStrictEqual([150, 500, 500, 500]);
    expect(screen.queryByRole('status')).not.toBeNull();

    fireEvent.change(screen.getAllByRole('spinbutton')[0], {
      target: { value: '300' },
    });
    expect(getAmounts()[0]).toBe(300);
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('says nothing when the queue is not affected', () => {
    render(<TestForm safeResources={null} />);

    click('Fill to capacity');
    expect(getAmounts()).toStrictEqual([400, 400, 400, 400]);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
