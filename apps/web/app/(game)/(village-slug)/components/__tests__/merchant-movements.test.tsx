// @vitest-environment happy-dom

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createResourceTransferEventMock } from '@pillage-first/mocks/event';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { MerchantMovements } from 'app/(game)/(village-slug)/components/merchant-movements';

const state = vi.hoisted(() => ({
  availableMerchantAmount: 1,
  events: [] as unknown[],
}));

vi.mock(
  'app/(game)/(village-slug)/hooks/current-village/use-current-village',
  () => ({
    useCurrentVillage: () => ({
      currentVillage: {
        buildingFields: [{ buildingId: 'MARKETPLACE', id: 25, level: 3 }],
        id: 1,
      },
    }),
  }),
);

vi.mock('app/(game)/(village-slug)/hooks/use-events-by-type', () => ({
  useEventsByType: () => ({ eventsByType: state.events }),
}));

vi.mock(
  'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/hooks/use-marketplace-merchants',
  () => ({
    useMarketplaceMerchants: () => ({
      availableMerchantAmount: state.availableMerchantAmount,
    }),
  }),
);

vi.mock('app/(game)/(village-slug)/components/countdown', () => ({
  Countdown: ({ endsAt }: { endsAt: number }) => <span>ends:{endsAt}</span>,
}));

const noResources = { wood: 0, clay: 0, iron: 0, wheat: 0 };

const createTransfer = (overrides: Partial<GameEvent<'resourceTransfer'>>) =>
  createResourceTransferEventMock({
    villageId: 1,
    targetVillageId: 2,
    ...overrides,
  });

const renderBadges = () =>
  render(
    <MemoryRouter>
      <MerchantMovements />
    </MemoryRouter>,
  );

describe('merchant movement badges', () => {
  beforeEach(() => {
    state.availableMerchantAmount = 1;
    state.events = [];
  });

  afterEach(cleanup);

  test('shows nothing without merchant movements', () => {
    renderBadges();

    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  test('separates incoming from outgoing and links to the merchants tab', () => {
    state.events = [
      createTransfer({ id: 1 }),
      createTransfer({ id: 2, villageId: 2, targetVillageId: 1 }),
    ];
    renderBadges();

    const links = screen.getAllByRole('link');

    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('aria-label')).toContain(
      'Incoming merchants (1)',
    );
    expect(links[1].getAttribute('aria-label')).toContain(
      'Outgoing merchants (1)',
    );
    expect(links[0].getAttribute('href')).toBe('/village/25?tab=merchants');
  });

  test('sums carried resources and counts down to the earliest arrival', () => {
    state.events = [
      createTransfer({
        id: 1,
        startsAt: 0,
        duration: 9000,
        resolvesAt: 9000,
        resources: { ...noResources, wood: 100 },
      }),
      createTransfer({
        id: 2,
        startsAt: 0,
        duration: 5000,
        resolvesAt: 5000,
        resources: { ...noResources, wood: 250 },
      }),
    ];
    renderBadges();

    const label = screen.getByRole('link').getAttribute('aria-label');

    expect(label).toContain('Outgoing merchants (2)');
    expect(label).toContain('350');
    expect(screen.getByText('ends:5000')).toBeTruthy();
  });

  test('shows returning merchants only when none are free', () => {
    state.events = [
      createTransfer({ id: 1, targetVillageId: 1, resources: noResources }),
    ];
    renderBadges();

    expect(screen.queryAllByRole('link')).toHaveLength(0);

    cleanup();
    state.availableMerchantAmount = 0;
    renderBadges();

    expect(screen.getByRole('link').getAttribute('aria-label')).toBe(
      'Returning merchants (1)',
    );
  });
});
