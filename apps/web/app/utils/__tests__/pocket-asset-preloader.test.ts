import { describe, expect, test } from 'vitest';
import {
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

  test('matches only the requested tribe pack path', () => {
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
      isIllustrationForTribe('/illustrations/valley-backdrop.jpg', 'egyptians'),
    ).toBe(false);
  });
});
