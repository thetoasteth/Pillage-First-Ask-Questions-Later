// @vitest-environment happy-dom

import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import FixedWidthLayout, {
  getLastMainScreen,
  recordLastMainScreen,
  resolveFixedWidthReturnTarget,
} from '../fixed-width-layout';

const LocationDisplay = () => {
  const { pathname } = useLocation();
  return <div data-testid="current-path">{pathname}</div>;
};

const renderFixedWidthApp = (
  initialPath: string,
  extraOutside?: React.ReactNode,
) => {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <header data-testid="top-header">Header</header>
      {extraOutside}
      <Routes>
        <Route
          path="/game/:serverSlug/:villageSlug"
          element={<LocationDisplay />}
        />
        <Route
          path="/game/:serverSlug/:villageSlug/resources"
          element={<LocationDisplay />}
        />
        <Route
          path="/game/:serverSlug/:villageSlug/village"
          element={<LocationDisplay />}
        />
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
            element={
              <div>
                <LocationDisplay />
                <button type="button">Hero action</button>
              </div>
            }
          />
          <Route
            path="village/:buildingFieldId"
            element={
              <div>
                <LocationDisplay />
                <span>Building screen</span>
              </div>
            }
          />
          <Route
            path="resources/:buildingFieldId"
            element={
              <div>
                <LocationDisplay />
                <span>Resource screen</span>
              </div>
            }
          />
        </Route>
      </Routes>
      <footer data-testid="desktop-footer">
        <a
          data-testid="footer-link"
          href="https://example.com"
          onClick={(event) => event.preventDefault()}
        >
          Upstream link
        </a>
      </footer>
    </MemoryRouter>,
  );
};

const pointerClick = (
  element: Element,
  {
    downX = 10,
    downY = 10,
    upX = downX,
    upY = downY,
    pointerType = 'mouse',
  }: {
    downX?: number;
    downY?: number;
    upX?: number;
    upY?: number;
    pointerType?: string;
  } = {},
) => {
  fireEvent.pointerDown(element, {
    button: 0,
    clientX: downX,
    clientY: downY,
    pointerType,
  });
  fireEvent.mouseDown(element, { button: 0, clientX: downX, clientY: downY });
  fireEvent.click(element, { clientX: upX, clientY: upY });
};

describe('resolveFixedWidthReturnTarget', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  test('prefers the recorded last main screen (resources, village, or map) on any detail route', () => {
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/hero', 'map'),
    ).toBe('map');
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/village/39', 'map'),
    ).toBe('map');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/village/22',
        'resources',
      ),
    ).toBe('resources');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/resources/5',
        'village',
      ),
    ).toBe('village');
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/quests', 'village'),
    ).toBe('village');
  });

  test('infers resources or village from route when no main screen was recorded yet', () => {
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/resources/5', null),
    ).toBe('resources');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/resources/18/',
        null,
      ),
    ).toBe('resources');
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/village/19', null),
    ).toBe('village');
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/village/38/', null),
    ).toBe('village');
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/hero', null),
    ).toBe('village');
  });

  test('stores and restores resources, village, and map in sessionStorage', () => {
    expect(getLastMainScreen()).toBeNull();
    recordLastMainScreen('map');
    expect(getLastMainScreen()).toBe('map');
    recordLastMainScreen('resources');
    expect(getLastMainScreen()).toBe('resources');
    recordLastMainScreen('village');
    expect(getLastMainScreen()).toBe('village');
  });
});

describe('FixedWidthLayout click-outside return', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(cleanup);

  test('returns to map when clicking outside the container from a detail screen', async () => {
    recordLastMainScreen('map');
    const { container, getByTestId } = renderFixedWidthApp(
      '/game/world-1/capital/hero',
    );

    const backdrop = container.querySelector('main')?.parentElement;
    expect(backdrop).not.toBeNull();
    pointerClick(backdrop!);

    await waitFor(() => {
      expect(getByTestId('current-path').textContent).toBe(
        '/game/world-1/capital/map',
      );
    });
  });

  test('returns to resources when tapping empty footer background outside a building screen', () => {
    recordLastMainScreen('resources');
    const { getByTestId } = renderFixedWidthApp(
      '/game/world-1/capital/village/22',
    );

    pointerClick(getByTestId('desktop-footer'), { pointerType: 'touch' });

    expect(getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/resources',
    );
  });

  test('does not navigate when clicking inside the card, header, aside, or footer link', () => {
    recordLastMainScreen('map');
    const { getByRole, getByTestId } = renderFixedWidthApp(
      '/game/world-1/capital/hero',
      <aside data-testid="hud-aside">Queue</aside>,
    );

    pointerClick(getByRole('button', { name: 'Hero action' }));
    pointerClick(getByTestId('top-header'));
    pointerClick(getByTestId('hud-aside'));
    pointerClick(getByTestId('footer-link'));

    expect(getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/hero',
    );
  });

  test('does not navigate when an unlocked dismissible HUD queue is open, but navigates when locked', () => {
    recordLastMainScreen('village');
    const { container, getByTestId, rerender } = render(
      <MemoryRouter initialEntries={['/game/world-1/capital/hero']}>
        <aside
          data-dismissible-hud-open="true"
          data-testid="queue-aside"
        >
          Open unlocked queue
        </aside>
        <Routes>
          <Route
            path="/game/:serverSlug/:villageSlug/village"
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
      </MemoryRouter>,
    );

    const backdrop = container.querySelector('main')?.parentElement;
    pointerClick(backdrop!);
    expect(getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/hero',
    );

    // Once the queue is locked (no longer dismissible) or closed, clicking outside returns to village.
    rerender(
      <MemoryRouter initialEntries={['/game/world-1/capital/hero']}>
        <aside data-testid="queue-aside">Open locked queue</aside>
        <Routes>
          <Route
            path="/game/:serverSlug/:villageSlug/village"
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
      </MemoryRouter>,
    );

    pointerClick(container.querySelector('main')!.parentElement!);
    expect(getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/village',
    );
  });

  test('does not navigate when dragging outside the container', () => {
    recordLastMainScreen('resources');
    const { container, getByTestId } = renderFixedWidthApp(
      '/game/world-1/capital/hero',
    );

    const backdrop = container.querySelector('main')?.parentElement;
    pointerClick(backdrop!, { downX: 10, downY: 10, upX: 40, upY: 10 });

    expect(getByTestId('current-path').textContent).toBe(
      '/game/world-1/capital/hero',
    );
  });
});
