// @vitest-environment happy-dom

import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { gameToastMock, snapshotMock } = vi.hoisted(() => ({
  gameToastMock: vi.fn(),
  snapshotMock: {
    builtBuildingIds: new Set(['MAIN_BUILDING', 'MARKETPLACE']),
    crackVaultBestStreak: 0,
    crackVaultFewestGuesses: null,
    crackVaultGamesWon: 0,
    heroLevel: 1,
    highestVillagePopulation: 35,
    maxMainBuildingLevel: 5,
    tavernDiceBestTurn: 0,
    tavernDiceGamesWon: 0,
    tavernDiceHotDice: 0,
    totalPopulation: 35,
    villageCount: 1,
    villageMergeHighestTile: 0,
  },
}));

vi.mock('@pillage-first/utils/env', () => ({
  env: {
    SERVER_WORLD_STORAGE: true,
  },
}));

vi.mock(
  'app/(game)/(village-slug)/(village)/utils/village-layout-storage',
  () => ({
    flushPendingVillageLayoutSync: vi.fn().mockResolvedValue(true),
    syncVillageLayoutsFromServer: vi.fn().mockResolvedValue(undefined),
  }),
);

vi.mock('app/(game)/(village-slug)/hooks/use-tribe', () => ({
  useTribe: () => 'ROMAN',
}));

vi.mock('app/(game)/hooks/use-game-toast', () => ({
  useGameToast: () => gameToastMock,
}));

vi.mock(
  'app/(game)/(village-slug)/components/tavern/use-tavern-progress',
  () => ({
    useTavernProgressSnapshot: () => snapshotMock,
  }),
);

import {
  createDefaultTavernState,
  getTavernState,
  resetTavernStoreCacheForTests,
} from 'app/(game)/(village-slug)/components/tavern/tavern-storage';
import { TavernAchievementWatcher } from 'app/(game)/(village-slug)/components/tavern/tavern-watcher';

describe('TavernAchievementWatcher server hydration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    resetTavernStoreCacheForTests();
    gameToastMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    resetTavernStoreCacheForTests();
  });

  test('does not re-toast already unlocked achievements while hydrating an empty mobile storage', async () => {
    const serverState = {
      ...createDefaultTavernState(),
      unlockedAchievements: {
        'first-foundations': '2026-12-10T10:00:00.000Z',
        'merchant-guild': '2026-12-11T10:00:00.000Z',
      },
      seenAchievements: ['first-foundations', 'merchant-guild'],
    };

    let resolveGet!: (response: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveGet = resolve;
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<TavernAchievementWatcher />);

    // Before GET /api/tavern settles, no unlock toast should fire.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(gameToastMock).not.toHaveBeenCalled();

    resolveGet(
      new Response(JSON.stringify({ state: serverState }), {
        headers: {
          'Content-Type': 'application/json',
          ETag: '"rev-1"',
        },
        status: 200,
      }),
    );

    await waitFor(() => {
      expect(getTavernState().unlockedAchievements['first-foundations']).toBe(
        '2026-12-10T10:00:00.000Z',
      );
    });

    expect(gameToastMock).not.toHaveBeenCalled();
  });

  test('does not toast when initial /api/tavern sync fails on an empty mobile session', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('error', { status: 503 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<TavernAchievementWatcher />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    expect(gameToastMock).not.toHaveBeenCalled();
    expect(getTavernState().unlockedAchievements).toEqual({});
  });

  test('unlocks, immediately persists, and toasts once when server confirms achievements are new', async () => {
    const requests: string[] = [];
    const fetchMock = vi.fn(async (_input: unknown, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      requests.push(method);
      if (method === 'GET') {
        return new Response(JSON.stringify({ state: null }), {
          headers: {
            'Content-Type': 'application/json',
            ETag: '"rev-empty"',
          },
          status: 200,
        });
      }
      const body = JSON.parse(String(init?.body ?? '{}'));
      return new Response(JSON.stringify({ ok: true, state: body }), {
        headers: {
          'Content-Type': 'application/json',
          ETag: '"rev-2"',
        },
        status: 200,
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<TavernAchievementWatcher />);

    await waitFor(() => {
      expect(gameToastMock).toHaveBeenCalledTimes(1);
      expect(requests).toEqual(['GET', 'PUT']);
    });

    expect(gameToastMock.mock.calls[0]?.[0]).toBe(
      'tavern-game-unlock-first-foundations',
    );
  });
});
