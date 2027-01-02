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
  getValleyForegroundSrc,
  getVillageWallForegroundSrc,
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
      getBuildingIllustrationSrc('BARRACKS', { level: 0, tribe: 'romans' }),
    ).toBe('/illustrations/tribes/romans/building-scaffolding.webp');
    expect(
      getBuildingIllustrationSrc('BARRACKS', { level: 0, tribe: 'spartans' }),
    ).toBe('/illustrations/tribes/romans/building-scaffolding.webp');
    expect(
      getBuildingIllustrationSrc('WHEAT_FIELD', {
        level: 0,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/biome-wheat.webp');
  });

  test('resolves Egyptian tribe overrides and shares default resource biomes cleanly', () => {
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

    // Resource biomes are shared across all tribes
    expect(
      getBuildingIllustrationSrc('WHEAT_FIELD', { level: 1, tribe: 'romans' }),
    ).toBe('/illustrations/biome-wheat.webp');
    expect(
      getBuildingIllustrationSrc('WOODCUTTER', { level: 1, tribe: 'huns' }),
    ).toBe('/illustrations/biome-wood.webp');

    // Romans, Gauls, Huns, and Spartans resolve their dedicated tribe buildings
    expect(
      getBuildingIllustrationSrc('MAIN_BUILDING', {
        level: 1,
        tribe: 'romans',
      }),
    ).toBe('/illustrations/tribes/romans/building-main.webp');
    expect(
      getBuildingIllustrationSrc('HORSE_DRINKING_TROUGH', {
        level: 1,
        tribe: 'romans',
      }),
    ).toBe('/illustrations/tribes/romans/building-horse-drinking-trough.webp');
    expect(
      getBuildingIllustrationSrc('BAKERY', {
        level: 1,
        tribe: 'romans',
      }),
    ).toBe('/illustrations/tribes/romans/building-bakery.webp');
    expect(
      getBuildingIllustrationSrc('BARRACKS', { level: 1, tribe: 'gauls' }),
    ).toBe('/illustrations/tribes/gauls/building-barracks.webp');
    expect(
      getBuildingIllustrationSrc('STABLE', { level: 1, tribe: 'huns' }),
    ).toBe('/illustrations/tribes/huns/building-stable.webp');
    expect(
      getBuildingIllustrationSrc('BARRACKS', { level: 1, tribe: 'spartans' }),
    ).toBe('/illustrations/tribes/spartans/building-barracks.webp');

    // Spartans share Roman Mediterranean utility buildings via pack fallback, and default Greek Asclepeion
    expect(
      getBuildingIllustrationSrc('WAREHOUSE', { level: 1, tribe: 'spartans' }),
    ).toBe('/illustrations/tribes/romans/building-warehouse.webp');
    expect(
      getBuildingIllustrationSrc('GRAIN_MILL', { level: 1, tribe: 'spartans' }),
    ).toBe('/illustrations/tribes/romans/building-grain-mill.webp');
    expect(
      getBuildingIllustrationSrc('ASCLEPEION', { level: 1, tribe: 'spartans' }),
    ).toBe('/illustrations/building-asclepeion.webp');

    // Teutons share default medieval northern European buildings
    expect(
      getBuildingIllustrationSrc('MAIN_BUILDING', {
        level: 1,
        tribe: 'teutons',
      }),
    ).toBe('/illustrations/building-main.webp');

    // Tribe backdrops resolve per tribe (with Teutons sharing default unwalled backdrops)
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'teutons' }),
    ).toBe('/illustrations/tribes/teutons/village-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 0, tribe: 'teutons' }),
    ).toBe('/illustrations/village-backdrop-unwalled.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'romans' }),
    ).toBe('/illustrations/tribes/romans/village-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', {
        wallLevel: 1,
        tribe: 'spartans',
      }),
    ).toBe('/illustrations/tribes/spartans/village-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', {
        wallLevel: 0,
        tribe: 'spartans',
      }),
    ).toBe('/illustrations/tribes/spartans/village-backdrop-unwalled.jpg');
  });

  test('resolves walled and unwalled backdrops per tribe with fallback', () => {
    expect(
      getBackdropIllustrationSrc('valley', {
        wallLevel: 0,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/valley-backdrop-unwalled.jpg');
    expect(
      getBackdropIllustrationSrc('valley', {
        wallLevel: 3,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/valley-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', {
        wallLevel: 0,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/village-backdrop-unwalled.jpg');
    expect(
      getBackdropIllustrationSrc('village', {
        wallLevel: 1,
        tribe: 'egyptians',
      }),
    ).toBe('/illustrations/tribes/egyptians/village-backdrop.jpg');

    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'gauls' }),
    ).toBe('/illustrations/tribes/gauls/village-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'huns' }),
    ).toBe('/illustrations/tribes/huns/village-backdrop.jpg');
    expect(
      getBackdropIllustrationSrc('village', { wallLevel: 1, tribe: 'nature' }),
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

        if (
          filename.endsWith('.webp') &&
          !filename.startsWith('village-backdrop') &&
          !filename.startsWith('valley-backdrop')
        ) {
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

  test('resolves foreground wall occlusion overlays only when wall is built', () => {
    expect(
      getVillageWallForegroundSrc({ wallLevel: 0, tribe: 'romans' }),
    ).toBeNull();
    expect(getVillageWallForegroundSrc({ wallLevel: 1, tribe: 'romans' })).toBe(
      '/illustrations/tribes/romans/village-backdrop-wall-fg.webp',
    );
    expect(
      getVillageWallForegroundSrc({ wallLevel: 2, tribe: 'egyptians' }),
    ).toBe('/illustrations/tribes/egyptians/village-backdrop-wall-fg.webp');
    expect(getVillageWallForegroundSrc({ wallLevel: 1, tribe: 'nature' })).toBe(
      '/illustrations/village-backdrop-wall-fg.webp',
    );
    expect(
      existsSync(
        resolve(publicDir, 'illustrations/village-backdrop-wall-fg.webp'),
      ),
    ).toBe(true);
  });

  test('resolves foreground tree overlays for walled and unwalled valleys across tribes', () => {
    expect(getValleyForegroundSrc({ wallLevel: 1, tribe: 'egyptians' })).toBe(
      '/illustrations/tribes/egyptians/valley-backdrop-fg.webp',
    );
    expect(getValleyForegroundSrc({ wallLevel: 0, tribe: 'egyptians' })).toBe(
      '/illustrations/tribes/egyptians/valley-backdrop-unwalled-fg.webp',
    );
    expect(getValleyForegroundSrc({ wallLevel: 0, tribe: 'teutons' })).toBe(
      '/illustrations/valley-backdrop-unwalled-fg.webp',
    );
    expect(getValleyForegroundSrc({ wallLevel: 1, tribe: 'nature' })).toBe(
      '/illustrations/valley-backdrop-fg.webp',
    );
    expect(
      existsSync(resolve(publicDir, 'illustrations/valley-backdrop-fg.webp')),
    ).toBe(true);
    expect(
      existsSync(
        resolve(publicDir, 'illustrations/valley-backdrop-unwalled-fg.webp'),
      ),
    ).toBe(true);
  });
});
