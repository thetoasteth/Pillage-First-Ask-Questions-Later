import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  type BuildingId,
  buildingIdSchema,
} from '@pillage-first/types/models/building';
import {
  getBackdropIllustrationSrc,
  getBuildingIllustrationSrc,
  TRIBE_ILLUSTRATION_OVERRIDES,
} from '../building-illustration-src';

const publicDir = resolve(import.meta.dirname, '../../../../public');

const wallIds = new Set<BuildingId>([
  'ROMAN_WALL',
  'GAUL_WALL',
  'TEUTONIC_WALL',
  'HUN_WALL',
  'EGYPTIAN_WALL',
  'SPARTAN_WALL',
  'NATURE_WALL',
  'NATAR_WALL',
]);

describe('building-illustration-src', () => {
  test('maps every non-wall building to a unique existing default illustration (standard + full)', () => {
    const seen = new Set<string>();

    for (const buildingId of buildingIdSchema.options) {
      const stdPath = getBuildingIllustrationSrc(buildingId, { level: 1 });
      const fullPath = getBuildingIllustrationSrc(buildingId, {
        level: 1,
        highRes: true,
      });

      if (wallIds.has(buildingId)) {
        expect(stdPath).toBeNull();
        expect(fullPath).toBeNull();
        continue;
      }

      expect(stdPath).toMatch(/^\/illustrations\/.+\.webp$/u);
      expect(fullPath).toMatch(/^\/illustrations\/full\/.+\.webp$/u);
      expect(seen.has(stdPath!)).toBe(false);
      seen.add(stdPath!);

      expect(existsSync(resolve(publicDir, stdPath!.slice(1)))).toBe(true);
      expect(existsSync(resolve(publicDir, fullPath!.slice(1)))).toBe(true);
    }
  });

  test('uses scaffolding for level-0 village buildings but not resource fields', () => {
    expect(getBuildingIllustrationSrc('BARRACKS', { level: 0 })).toBe(
      '/illustrations/building-scaffolding.webp',
    );
    expect(
      getBuildingIllustrationSrc('BARRACKS', { level: 0, tribe: 'egyptians' }),
    ).toBe('/illustrations/tribes/egyptians/building-scaffolding.webp');
    expect(
      getBuildingIllustrationSrc('WHEAT_FIELD', {
        level: 0,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/biome-wheat.webp');
  });

  test('resolves Egyptian tribe overrides and falls back cleanly for non-Egyptian exclusive buildings', () => {
    expect(
      getBuildingIllustrationSrc('MAIN_BUILDING', {
        level: 5,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/building-main.webp');
    expect(
      getBuildingIllustrationSrc('WATERWORKS', {
        level: 1,
        highRes: true,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/full/building-waterworks.webp');

    // Non-Egyptian tribe-exclusive buildings fall back to default set with zero 404s
    expect(
      getBuildingIllustrationSrc('BREWERY', { level: 1, tribe: 'egyptians' }),
    ).toBe('/illustrations/building-brewery.webp');
    expect(
      getBuildingIllustrationSrc('TRAPPER', { level: 1, tribe: 'egyptians' }),
    ).toBe('/illustrations/building-trapper.webp');

    // Roman overrides resolve to Roman pack and fall back for un-overridden buildings
    expect(
      getBuildingIllustrationSrc('MAIN_BUILDING', { level: 1, tribe: 'romans' }),
    ).toBe('/illustrations/tribes/romans/building-main.webp');
    expect(
      getBuildingIllustrationSrc('ACADEMY', { level: 1, tribe: 'romans' }),
    ).toBe('/illustrations/building-academy.webp');

    // Teutons share default buildings and use Earth Wall backdrops when walled
    expect(
      getBuildingIllustrationSrc('MAIN_BUILDING', {
        level: 1,
        tribe: 'teutons',
      }),
    ).toBe('/illustrations/building-main.webp');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'teutons' }),
    ).toBe('/illustrations/tribes/teutons/village-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 0, tribe: 'teutons' }),
    ).toBe('/illustrations/village-backdrop-unwalled.jpg');

    // Tribes without dedicated overrides use the default European set
    expect(
      getBuildingIllustrationSrc('MAIN_BUILDING', { level: 1, tribe: 'gauls' }),
    ).toBe('/illustrations/building-main.webp');
  });

  test('resolves walled and unwalled backdrops per tribe with fallback', () => {
    expect(
      getBackdropIllustrationSrc('valley', { wallLevel: 0, tribe: 'egyptians' }),
    ).toBe('/illustrations/tribes/egyptians/valley-backdrop-unwalled.jpg');
    expect(
      getBackdropIllustrationSrc('valley', { wallLevel: 3, tribe: 'egyptians' }),
    ).toBe('/illustrations/tribes/egyptians/valley-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 0, tribe: 'egyptians' }),
    ).toBe('/illustrations/tribes/egyptians/village-backdrop-unwalled.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'egyptians' }),
    ).toBe('/illustrations/tribes/egyptians/village-backdrop.jpg');

    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'gauls' }),
    ).toBe('/illustrations/village-backdrop.jpg');
  });

  test('every declared tribe override file exists on disk (plus full/ for webp)', () => {
    for (const [tribe, filenames] of Object.entries(
      TRIBE_ILLUSTRATION_OVERRIDES,
    )) {
      if (!filenames) {
        continue;
      }
      for (const filename of filenames) {
        const stdFile = resolve(
          publicDir,
          'illustrations/tribes',
          tribe,
          filename,
        );
        expect(existsSync(stdFile)).toBe(true);

        if (filename.endsWith('.webp')) {
          const fullFile = resolve(
            publicDir,
            'illustrations/tribes',
            tribe,
            'full',
            filename,
          );
          expect(existsSync(fullFile)).toBe(true);
        }
      }
    }
  });
});
