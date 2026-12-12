import { describe, expect, test } from 'vitest';
import { isBuildingBuildableNow } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-construction-tabs';

describe(isBuildingBuildableNow, () => {
  const baseArgs = {
    canBuild: true,
    requireAvailableResources: true,
    nextLevelResourceCost: [700, 670, 700, 240],
    currentResources: {
      wood: 800,
      clay: 800,
      iron: 800,
      wheat: 800,
    },
    warehouseCapacity: 1200,
    granaryCapacity: 1200,
    isFreeBuildingConstructionEnabled: false,
  };

  test('returns true when prerequisites, resources, and storage are satisfied', () => {
    expect(isBuildingBuildableNow(baseArgs)).toBe(true);
  });

  test('returns false when prerequisites are not met', () => {
    expect(
      isBuildingBuildableNow({
        ...baseArgs,
        canBuild: false,
      }),
    ).toBe(false);
  });

  test('returns false when current resources are insufficient and resource check is enabled', () => {
    expect(
      isBuildingBuildableNow({
        ...baseArgs,
        currentResources: {
          ...baseArgs.currentResources,
          iron: 244,
        },
      }),
    ).toBe(false);
  });

  test('returns true when resources and storage are insufficient but resource check is disabled', () => {
    expect(
      isBuildingBuildableNow({
        ...baseArgs,
        requireAvailableResources: false,
        currentResources: {
          wood: 0,
          clay: 0,
          iron: 0,
          wheat: 0,
        },
        warehouseCapacity: 0,
        granaryCapacity: 0,
      }),
    ).toBe(true);
  });

  test('returns false when warehouse capacity is too low', () => {
    expect(
      isBuildingBuildableNow({
        ...baseArgs,
        warehouseCapacity: 600,
      }),
    ).toBe(false);
  });

  test('returns false when granary capacity is too low', () => {
    expect(
      isBuildingBuildableNow({
        ...baseArgs,
        granaryCapacity: 200,
      }),
    ).toBe(false);
  });

  test('ignores resources and storage when free building construction is enabled', () => {
    expect(
      isBuildingBuildableNow({
        ...baseArgs,
        currentResources: {
          wood: 0,
          clay: 0,
          iron: 0,
          wheat: 0,
        },
        warehouseCapacity: 0,
        granaryCapacity: 0,
        isFreeBuildingConstructionEnabled: true,
      }),
    ).toBe(true);
  });
});
