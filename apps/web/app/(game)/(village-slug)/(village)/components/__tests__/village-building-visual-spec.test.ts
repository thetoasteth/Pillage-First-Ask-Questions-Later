import { describe, expect, it } from 'vitest';
import { getVillageBuildingVisualSpec } from 'app/(game)/(village-slug)/(village)/components/village-building-visual-spec';

describe('getVillageBuildingVisualSpec', () => {
  it('maintains clear architectural scale hierarchy across building tiers', () => {
    const main = getVillageBuildingVisualSpec(38, 'MAIN_BUILDING', 4);
    const embassy = getVillageBuildingVisualSpec(37, 'EMBASSY', 1);
    const herosMansion = getVillageBuildingVisualSpec(22, 'HEROS_MANSION', 1);
    const academy = getVillageBuildingVisualSpec(19, 'ACADEMY', 1);
    const barracks = getVillageBuildingVisualSpec(34, 'BARRACKS', 3);
    const smithy = getVillageBuildingVisualSpec(33, 'SMITHY', 2);
    const cranny = getVillageBuildingVisualSpec(28, 'CRANNY', 1);

    expect(main.sizeCqw).toBeGreaterThan(embassy.sizeCqw);
    expect(embassy.sizeCqw).toBeGreaterThan(barracks.sizeCqw);
    expect(herosMansion.sizeCqw).toBeGreaterThan(barracks.sizeCqw);
    expect(academy.sizeCqw).toBeGreaterThan(barracks.sizeCqw);
    expect(barracks.sizeCqw).toBeGreaterThan(smithy.sizeCqw);
    expect(smithy.sizeCqw).toBeGreaterThan(cranny.sizeCqw);
  });

  it('uses compact gatehouse sizing for wall slot 40', () => {
    const wall = getVillageBuildingVisualSpec(40, 'ROMAN_WALL', 2);

    expect(wall).toEqual({
      sizeCqw: 7.2,
      offsetYCqw: 0,
      badgeTopPct: 50,
      hasTallSpire: false,
    });
  });

  it('anchors level-0 scaffolding onto its plot and centers badge on the timber structure', () => {
    const scaffolding = getVillageBuildingVisualSpec(20, 'STABLE', 0);

    expect(scaffolding.sizeCqw).toBe(9.0);
    expect(scaffolding.offsetYCqw).toBeLessThan(0);
    expect(scaffolding.badgeTopPct).toBeGreaterThan(55);
  });

  it('marks tall-spire monuments so hitboxes exclude upper flag/statue sky', () => {
    expect(getVillageBuildingVisualSpec(37, 'EMBASSY', 1).hasTallSpire).toBe(
      true,
    );
    expect(
      getVillageBuildingVisualSpec(22, 'HEROS_MANSION', 1).hasTallSpire,
    ).toBe(true);
    expect(getVillageBuildingVisualSpec(19, 'ACADEMY', 1).hasTallSpire).toBe(
      true,
    );
    expect(getVillageBuildingVisualSpec(35, 'WAREHOUSE', 4).hasTallSpire).toBe(
      false,
    );
  });
});
