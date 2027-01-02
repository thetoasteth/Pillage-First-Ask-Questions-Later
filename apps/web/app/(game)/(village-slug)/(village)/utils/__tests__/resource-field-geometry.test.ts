import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { buildingFieldsFactory } from '@pillage-first/game-assets/village';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import {
  getResourceFieldPosition,
  getResourceOverlayAssetPaths,
  getResourceOverlayLayerUrls,
} from '../resource-field-geometry';

const publicDir = resolve(import.meta.dirname, '../../../../../../public');

describe('resource-field-geometry', () => {
  test('every declared resource terrain overlay file exists on disk', () => {
    const assetPaths = getResourceOverlayAssetPaths();
    expect(assetPaths.length).toBe(15);
    for (const assetPath of assetPaths) {
      expect(assetPath).toMatch(/^\/illustrations\/resources\/.+\.webp$/u);
      expect(existsSync(resolve(publicDir, assetPath.slice(1)))).toBe(true);
    }
  });

  test('resolves valid overlay layers for all 13 village compositions', () => {
    for (const composition of resourceFieldCompositionSchema.options) {
      const generatedFields = buildingFieldsFactory(
        'player',
        'romans',
        composition,
      );
      const fieldMap = new Map(
        generatedFields.map((field) => [
          field.field_id,
          { buildingId: field.building_id },
        ]),
      );

      const fromFields = getResourceOverlayLayerUrls(composition, fieldMap);
      const fromFallback = getResourceOverlayLayerUrls(composition);

      expect(fromFields).toEqual(fromFallback);

      if (composition === '11115') {
        expect(fromFields).toEqual([
          '/illustrations/resources/cropper-15.webp',
        ]);
      } else if (composition === '00018') {
        expect(fromFields).toEqual([
          '/illustrations/resources/cropper-18.webp',
        ]);
      } else {
        expect(fromFields).toHaveLength(4);
        expect(fromFields[0]).toBe(
          '/illustrations/resources/standard-base.webp',
        );
      }

      for (const layerUrl of fromFields) {
        expect(existsSync(resolve(publicDir, layerUrl.slice(1)))).toBe(true);
      }
    }
  });

  test('returns in-bounds coordinates for every resource slot (1..18) across all compositions', () => {
    for (const composition of resourceFieldCompositionSchema.options) {
      for (let fieldId = 1; fieldId <= 18; fieldId += 1) {
        const pos = getResourceFieldPosition(fieldId, composition);
        expect(pos).not.toBeNull();
        expect(pos!.left).toBeGreaterThan(5);
        expect(pos!.left).toBeLessThan(95);
        expect(pos!.top).toBeGreaterThan(10);
        expect(pos!.top).toBeLessThan(95);
      }
    }

    expect(getResourceFieldPosition(0, '4446')).toBeNull();
    expect(getResourceFieldPosition(19, '4446')).toBeNull();
  });

  test('adjusts slot 1 visual center per resource on standard layouts', () => {
    const woodPos = getResourceFieldPosition(1, '4446', 'WOODCUTTER');
    const clayPos = getResourceFieldPosition(1, '3546', 'CLAY_PIT');
    const ironPos = getResourceFieldPosition(1, '3456', 'IRON_MINE');
    const wheatPos = getResourceFieldPosition(1, '3339', 'WHEAT_FIELD');

    expect(woodPos).not.toEqual(clayPos);
    expect(ironPos).not.toEqual(clayPos);
    expect(wheatPos).not.toEqual(ironPos);
  });
});
