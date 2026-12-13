import { describe, expect, test } from 'vitest';
import {
  getTribeIllustrationPackChain,
  isCachedIllustrationFresh,
  isIllustrationForTribe,
  isTribeIllustrationPath,
} from '../pocket-asset-preloader';

describe('pocket-asset-preloader tribe scoping helpers', () => {
  test('distinguishes default illustrations from tribe-specific packs', () => {
    expect(isTribeIllustrationPath('/illustrations/building-main.webp')).toBe(
      false,
    );
    expect(
      isTribeIllustrationPath('/illustrations/full/building-main.webp'),
    ).toBe(false);
    expect(
      isTribeIllustrationPath(
        '/illustrations/tribes/egyptians/building-main.webp',
      ),
    ).toBe(true);
    expect(
      isTribeIllustrationPath(
        '/illustrations/tribes/egyptians/full/building-main.webp',
      ),
    ).toBe(true);
  });

  test('matches only the requested tribe pack chain (including shared fallbacks)', () => {
    expect(getTribeIllustrationPackChain('egyptians')).toEqual(['egyptians']);
    expect(getTribeIllustrationPackChain('spartans')).toEqual([
      'spartans',
      'romans',
    ]);

    expect(
      isIllustrationForTribe(
        '/illustrations/tribes/egyptians/valley-backdrop.jpg',
        'egyptians',
      ),
    ).toBe(true);
    expect(
      isIllustrationForTribe(
        '/illustrations/tribes/egyptians/valley-backdrop.jpg',
        'romans',
      ),
    ).toBe(false);
    expect(
      isIllustrationForTribe(
        '/illustrations/tribes/romans/building-warehouse.webp',
        'spartans',
      ),
    ).toBe(true);
    expect(
      isIllustrationForTribe(
        '/illustrations/tribes/huns/building-warehouse.webp',
        'spartans',
      ),
    ).toBe(false);
    expect(
      isIllustrationForTribe('/illustrations/valley-backdrop.jpg', 'egyptians'),
    ).toBe(false);
  });

  test('detects stale cached illustrations when content hash or byte size changes', () => {
    const cachedResponse = new Response('abc', {
      headers: { 'content-length': '1234' },
    });

    expect(
      isCachedIllustrationFresh(
        {
          hash: 'a1b2c3d4',
          path: '/illustrations/tribes/romans/building-main.webp',
          size: 1234,
        },
        cachedResponse,
        { '/illustrations/tribes/romans/building-main.webp': 'a1b2c3d4' },
      ),
    ).toBe(true);

    expect(
      isCachedIllustrationFresh(
        {
          hash: 'deadbeef',
          path: '/illustrations/tribes/romans/building-main.webp',
          size: 25538,
        },
        cachedResponse,
        { '/illustrations/tribes/romans/building-main.webp': 'a1b2c3d4' },
      ),
    ).toBe(false);

    expect(
      isCachedIllustrationFresh(
        {
          path: '/illustrations/tribes/romans/building-main.webp',
          size: 25538,
        },
        cachedResponse,
        {},
      ),
    ).toBe(false);

    // Build-hashed JS/CSS assets rely on filename hashes and stay fresh.
    expect(
      isCachedIllustrationFresh(
        { path: '/assets/chunk-abc123.js', size: 9999 },
        cachedResponse,
        {},
      ),
    ).toBe(true);
  });
});
