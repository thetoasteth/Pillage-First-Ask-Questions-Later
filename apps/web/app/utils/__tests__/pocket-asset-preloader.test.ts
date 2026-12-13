import { describe, expect, test } from 'vitest';
import {
  getTribeIllustrationPackChain,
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
});
