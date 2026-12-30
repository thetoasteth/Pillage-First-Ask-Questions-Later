// @vitest-environment happy-dom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ConstructionQueue } from 'app/(game)/(village-slug)/components/construction-queue';
import type { ScheduledBuildingUpgradeReadiness } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';

const SHORTFALL_MESSAGE =
  'Not enough resources when this starts. Projected shortfall: 230 wood and 25 clay.';
const CHAINED_MESSAGE =
  'Will be cancelled if an earlier upgrade on this field does not have enough resources.';

const mockReadinessById = new Map<number, ScheduledBuildingUpgradeReadiness>([
  [
    101,
    {
      id: 101,
      missingResources: [0, 0, 0, 0],
      projectedResourcesAtStart: {
        clay: 500,
        iron: 500,
        wheat: 500,
        wood: 500,
      },
      startsAt: 1_000_000,
      status: 'ready',
    },
  ],
  [
    102,
    {
      id: 102,
      missingResources: [230, 25, 0, 0],
      projectedResourcesAtStart: {
        clay: 350,
        iron: 500,
        wheat: 500,
        wood: 240,
      },
      startsAt: 2_000_000,
      status: 'missing-resources',
    },
  ],
  [
    103,
    {
      id: 103,
      missingResources: [0, 0, 0, 0],
      projectedResourcesAtStart: {
        clay: 350,
        iron: 500,
        wheat: 500,
        wood: 240,
      },
      startsAt: 3_000_000,
      status: 'cancelled-by-earlier-upgrade',
    },
  ],
]);

vi.mock('app/(game)/(village-slug)/hooks/dom/use-media-query', () => ({
  useMediaQuery: () => false,
}));

vi.mock('app/(game)/(village-slug)/hooks/use-game-layout-state', () => ({
  useGameLayoutState: () => ({ shouldShowSidebars: true }),
}));

vi.mock('app/(game)/(village-slug)/hooks/use-cancel-construction', () => ({
  useCancelConstruction: () => ({ mutate: vi.fn() }),
}));

vi.mock(
  'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades',
  () => ({
    useScheduledBuildingUpgrades: () => ({
      cancelScheduledBuildingUpgrade: vi.fn(),
      reorderScheduledBuildingUpgrades: vi.fn(),
      scheduledBuildingUpgrades: [],
    }),
  }),
);

const MOCK_QUEUE_ENDS_AT = Date.now() + 2 * 60 * 60 * 1000;

vi.mock(
  'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness',
  () => ({
    useScheduledBuildingUpgradeReadiness: () => ({
      atRiskCount: 2,
      getReadinessTooltip: (readiness?: ScheduledBuildingUpgradeReadiness) => {
        if (readiness?.status === 'missing-resources') {
          return SHORTFALL_MESSAGE;
        }
        if (readiness?.status === 'cancelled-by-earlier-upgrade') {
          return CHAINED_MESSAGE;
        }
        return undefined;
      },
      queueEndsAt: MOCK_QUEUE_ENDS_AT,
      readinessById: mockReadinessById,
    }),
  }),
);

vi.mock('app/(game)/(village-slug)/hooks/use-computed-effect', () => ({
  useComputedEffect: () => ({ total: 1 }),
}));

const scheduledEvents = [
  {
    buildingFieldId: 10,
    buildingId: 'IRON_MINE' as const,
    id: 101,
    level: 2,
    previousLevel: 1,
    type: 'scheduledBuildingUpgrade' as const,
    villageId: 1,
  },
  {
    buildingFieldId: 10,
    buildingId: 'IRON_MINE' as const,
    id: 102,
    level: 4,
    previousLevel: 3,
    type: 'scheduledBuildingUpgrade' as const,
    villageId: 1,
  },
  {
    buildingFieldId: 10,
    buildingId: 'IRON_MINE' as const,
    id: 103,
    level: 5,
    previousLevel: 4,
    type: 'scheduledBuildingUpgrade' as const,
    villageId: 1,
  },
];

const renderQueue = () =>
  render(
    <CurrentVillageBuildingQueueContext
      value={{
        buildingDowngradeEvents: [],
        buildingEventByFieldId: new Map(),
        buildingEvents: [],
        buildingUpgradeEventCountByFieldId: new Map(),
        buildingUpgradeEvents: scheduledEvents,
        downgradedBuildingByFieldId: new Map(),
        getBuildingEventQueue: () => [],
      }}
    >
      <div data-testid="outside-area">Outside</div>
      <ConstructionQueue />
    </CurrentVillageBuildingQueueContext>,
  );

describe('ConstructionQueue tappable readiness popover', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(cleanup);

  test('opens shortfall details on tap and keeps unlocked queue open when interacting with popover', async () => {
    renderQueue();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );

    const shortfallTrigger = screen.getByRole('button', {
      name: SHORTFALL_MESSAGE,
    });
    expect(shortfallTrigger.getAttribute('data-tooltip-id')).toBe(
      'general-tooltip',
    );

    fireEvent.click(shortfallTrigger);

    const popoverText = await screen.findByText(SHORTFALL_MESSAGE);
    expect(popoverText).toBeTruthy();
    expect(shortfallTrigger.getAttribute('data-tooltip-id')).toBeNull();

    // Tapping inside the portaled popover must not collapse the unlocked queue
    fireEvent.mouseDown(popoverText);
    expect(
      screen
        .getByRole('button', { name: 'Close construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('true');

    // Tapping the trigger again closes the popover cleanly
    fireEvent.click(shortfallTrigger);
    await waitFor(() => {
      expect(screen.queryByText(SHORTFALL_MESSAGE)).toBeNull();
    });

    // After popover closes and event tick settles, outside click collapses queue
    await new Promise((resolve) => window.setTimeout(resolve, 10));
    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(
      screen
        .getByRole('button', { name: 'Expand construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });

  test('opens chained cancellation warning on tap and leaves ready upgrades non-interactive', async () => {
    renderQueue();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );

    const chainedTrigger = screen.getByRole('button', {
      name: CHAINED_MESSAGE,
    });
    fireEvent.click(chainedTrigger);

    expect(await screen.findByText(CHAINED_MESSAGE)).toBeTruthy();

    // Only the two at-risk scheduled rows + total queue time render popover triggers (not the ready row)
    expect(
      document.querySelectorAll('[data-slot="popover-trigger"]').length,
    ).toBe(3);
  });

  test('shows total queue duration in header and opens finish-time popover on tap', async () => {
    renderQueue();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );

    const queueTimeTrigger = screen.getByRole('button', {
      name: /Queue finishes (?:at|on) /u,
    });
    expect(queueTimeTrigger).toBeTruthy();

    fireEvent.click(queueTimeTrigger);

    const popoverContent = await screen.findByText(
      /Queue finishes (?:at|on) /u,
    );
    expect(popoverContent).toBeTruthy();

    // Tapping inside the finish-time popover keeps the unlocked queue open
    fireEvent.mouseDown(popoverContent);
    expect(
      screen
        .getByRole('button', { name: 'Close construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });
});
