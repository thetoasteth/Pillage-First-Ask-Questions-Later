// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ConstructionQueue } from 'app/(game)/(village-slug)/components/construction-queue';
import { TrainingQueue } from 'app/(game)/(village-slug)/components/training-queue';
import FixedWidthLayout, {
  recordLastMainScreen,
} from 'app/(game)/(village-slug)/fixed-width-layout';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { GameLayoutContext } from 'app/(game)/(village-slug)/providers/game-layout-context';

vi.mock('app/(game)/(village-slug)/hooks/dom/use-media-query', () => ({
  useMediaQuery: () => true,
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

vi.mock(
  'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness',
  () => ({
    useScheduledBuildingUpgradeReadiness: () => ({
      atRiskCount: 0,
      getReadinessTooltip: () => undefined,
      readinessById: new Map(),
    }),
  }),
);

vi.mock('app/(game)/(village-slug)/hooks/use-computed-effect', () => ({
  useComputedEffect: () => ({ total: 1 }),
}));

vi.mock(
  'app/(game)/(village-slug)/hooks/current-village/use-current-village',
  () => ({
    useCurrentVillage: () => ({
      currentVillage: {
        buildingFields: [{ buildingId: 'BARRACKS', id: 22, level: 3 }],
        id: 1,
        slug: 'capital',
      },
    }),
  }),
);

vi.mock('app/(game)/(village-slug)/hooks/use-events-by-type', () => ({
  useEventsByType: () => ({ eventsByType: [] }),
}));

const emptyBuildingQueueContextValue = {
  buildingDowngradeEvents: [],
  buildingEventByFieldId: new Map(),
  buildingEvents: [],
  buildingUpgradeEventCountByFieldId: new Map(),
  buildingUpgradeEvents: [],
  downgradedBuildingByFieldId: new Map(),
  getBuildingEventQueue: () => [],
};

const renderConstructionQueue = () =>
  render(
    <CurrentVillageBuildingQueueContext value={emptyBuildingQueueContextValue}>
      <div data-testid="outside-area">Outside</div>
      <ConstructionQueue />
    </CurrentVillageBuildingQueueContext>,
  );

const renderTrainingQueue = () =>
  render(
    <MemoryRouter initialEntries={['/game/world-1/capital/village']}>
      <GameLayoutContext
        value={{
          areMobileDetailsVisible: false,
          setAreMobileDetailsVisible: vi.fn(),
        }}
      >
        <div data-testid="outside-area">Outside</div>
        <TrainingQueue />
      </GameLayoutContext>
    </MemoryRouter>,
  );

describe('ConstructionQueue collapse and lock toggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(cleanup);

  test('collapses on outside click when unlocked on desktop', () => {
    renderConstructionQueue();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );
    const closeButton = screen.getByRole('button', {
      name: 'Close construction queue',
    });
    expect(closeButton.getAttribute('aria-expanded')).toBe('true');
    expect(
      closeButton.closest('aside')?.getAttribute('data-dismissible-hud-open'),
    ).toBe('true');

    fireEvent.mouseDown(screen.getByTestId('outside-area'));

    expect(
      screen
        .getByRole('button', { name: 'Expand construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });

  test('stays open on outside click when locked, persists lock, and still collapses on toggle click', () => {
    const { unmount } = renderConstructionQueue();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Lock construction queue open' }),
    );

    const unlockButton = screen.getByRole('button', {
      name: 'Unlock construction queue',
    });
    expect(unlockButton.getAttribute('aria-pressed')).toBe('true');
    expect(
      unlockButton.closest('aside')?.getAttribute('data-dismissible-hud-open'),
    ).toBeNull();

    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(
      screen
        .getByRole('button', { name: 'Close construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('true');

    // Purposefully collapsing still closes it
    fireEvent.click(
      screen.getByRole('button', { name: 'Close construction queue' }),
    );
    expect(
      screen
        .getByRole('button', { name: 'Expand construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('false');

    // Lock preference persists across remount
    unmount();
    renderConstructionQueue();
    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );
    expect(
      screen
        .getByRole('button', { name: 'Unlock construction queue' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });
});

describe('TrainingQueue collapse and lock toggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(cleanup);

  test('collapses on outside click when unlocked and stays open when locked', () => {
    renderTrainingQueue();

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand training queue' }),
    );
    expect(
      screen
        .getByRole('button', { name: 'Close training queue' })
        .getAttribute('aria-expanded'),
    ).toBe('true');

    // Clicking outside collapses when unlocked
    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(
      screen
        .getByRole('button', { name: 'Expand training queue' })
        .getAttribute('aria-expanded'),
    ).toBe('false');

    // Re-open, lock, and click outside -> stays open
    fireEvent.click(
      screen.getByRole('button', { name: 'Expand training queue' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Lock training queue open' }),
    );
    expect(
      screen
        .getByRole('button', { name: 'Unlock training queue' })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(
      screen
        .getByRole('button', { name: 'Close training queue' })
        .getAttribute('aria-expanded'),
    ).toBe('true');

    // Purposefully collapsing still works while locked
    fireEvent.click(
      screen.getByRole('button', { name: 'Close training queue' }),
    );
    expect(
      screen
        .getByRole('button', { name: 'Expand training queue' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });
});

const LocationDisplay = () => {
  const { pathname } = useLocation();
  return <div data-testid="current-path">{pathname}</div>;
};

describe('Queue interaction with FixedWidthLayout click-outside return', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(cleanup);

  test('first outside click collapses unlocked queue without navigating, second navigates; locked queue allows immediate navigation', () => {
    recordLastMainScreen('map');

    const { container } = render(
      <MemoryRouter initialEntries={['/game/world-1/capital/hero']}>
        <CurrentVillageBuildingQueueContext
          value={emptyBuildingQueueContextValue}
        >
          <Routes>
            <Route
              path="/game/:serverSlug/:villageSlug/map"
              element={<LocationDisplay />}
            />
            <Route
              path="/game/:serverSlug/:villageSlug"
              element={<FixedWidthLayout />}
            >
              <Route
                path="hero"
                element={<LocationDisplay />}
              />
            </Route>
          </Routes>
          <ConstructionQueue />
        </CurrentVillageBuildingQueueContext>
      </MemoryRouter>,
    );

    const backdrop = container.querySelector('main')!.parentElement!;

    // Open unlocked queue -> outside click collapses queue without leaving /hero
    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );
    fireEvent.pointerDown(backdrop, {
      button: 0,
      clientX: 10,
      clientY: 10,
      pointerType: 'mouse',
    });
    fireEvent.mouseDown(backdrop, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.click(backdrop, { clientX: 10, clientY: 10 });

    expect(
      screen
        .getByRole('button', { name: 'Expand construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/hero',
    );

    // Lock queue open -> outside click keeps queue open AND navigates back to /map
    fireEvent.click(
      screen.getByRole('button', { name: 'Expand construction queue' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Lock construction queue open' }),
    );
    fireEvent.pointerDown(backdrop, {
      button: 0,
      clientX: 10,
      clientY: 10,
      pointerType: 'mouse',
    });
    fireEvent.mouseDown(backdrop, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.click(backdrop, { clientX: 10, clientY: 10 });

    expect(
      screen
        .getByRole('button', { name: 'Close construction queue' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/map',
    );
  });
});
