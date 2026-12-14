import { describe, expect, test } from 'vitest';
import { resolveFixedWidthReturnTarget } from '../fixed-width-layout';

describe('resolveFixedWidthReturnTarget', () => {
  test('returns to resources from resource field routes', () => {
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/resources/5',
        'village',
      ),
    ).toBe('resources');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/resources/18/',
        'village',
      ),
    ).toBe('resources');
  });

  test('returns to village from village building routes', () => {
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/village/19',
        'resources',
      ),
    ).toBe('village');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/village/38/',
        'resources',
      ),
    ).toBe('village');
  });

  test('falls back to the last visited main screen on other detail routes', () => {
    expect(
      resolveFixedWidthReturnTarget('/game/world-1/capital/hero', 'resources'),
    ).toBe('resources');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/quests',
        'village',
      ),
    ).toBe('village');
    expect(
      resolveFixedWidthReturnTarget(
        '/game/world-1/capital/reports/42',
        'resources',
      ),
    ).toBe('resources');
  });
});
