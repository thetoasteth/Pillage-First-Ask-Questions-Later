import { useQuery } from '@tanstack/react-query';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { GiVisoredHelm } from 'react-icons/gi';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import type { HeroItem } from '@pillage-first/types/models/hero-item';
import { useUnitImprovement } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/components/hooks/use-unit-improvement';
import { isWallBuilding } from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useHeroLoadout } from 'app/(game)/(village-slug)/hooks/use-hero-loadout';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { trapperCagesCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Button } from 'app/components/ui/button';
import { CombatSimulatorContext } from '../providers/combat-simulator-context';
import type { CombatSimulatorHeroItemSlot } from '../utils/combat-simulator-form';

const simulatorHeroSlots = new Set<CombatSimulatorHeroItemSlot>([
  'right-hand',
  'left-hand',
  'torso',
]);

export const CombatSimulatorLoadTroopsButton = () => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { getDeployableTroops } = useVillageTroops();
  const { unitImprovements } = useUnitImprovement();
  const { hero } = useHero();
  const { heroLoadout } = useHeroLoadout();
  const { data: trapperCageStats } = useQuery({
    queryKey: [trapperCagesCacheKey, currentVillage.id],
    enabled: tribe === 'gauls',
    queryFn: async () => {
      const { data } = await apiClient.get(
        '/villages/:villageId/trapper-cages',
        {
          path: {
            villageId: currentVillage.id,
          },
        },
      );

      return data;
    },
  });
  const {
    state,
    setAttackerTribe,
    setAttackerTroops,
    setAttackerHeroStats,
    setAttackerBreweryLevel,
    setDefenderTribe,
    setDefenderTroops,
    setDefenderHeroStats,
    setDefenderWallLevel,
    setDefenderResidenceLevel,
    setDefenderStonemasonLevel,
    setDefenderTrapCount,
  } = use(CombatSimulatorContext)!;

  const loadTroops = () => {
    const levelByUnitId = new Map(
      unitImprovements.map(({ unitId, level }) => [unitId, level]),
    );

    const troops = sortTroops(tribe, getDeployableTroops()).map((troop) => ({
      ...troop,
      smithyImprovementLevel: levelByUnitId.get(troop.unitId) ?? 0,
    }));

    const hasHero = troops.some(
      ({ unitId, amount }) => unitId === 'HERO' && amount > 0,
    );

    const itemIdsBySlot: Partial<
      Record<CombatSimulatorHeroItemSlot, HeroItem['id']>
    > = {};
    for (const entry of heroLoadout) {
      if (simulatorHeroSlots.has(entry.slot as CombatSimulatorHeroItemSlot)) {
        itemIdsBySlot[entry.slot as CombatSimulatorHeroItemSlot] = entry.itemId;
      }
    }

    const heroStats = {
      hp: Math.max(1, Math.round(hero.stats.health)),
      strength: hero.selectableAttributes.attackPower,
      attackBonus: hero.selectableAttributes.attackBonus,
      defenceBonus: hero.selectableAttributes.defenceBonus,
      mounted: heroLoadout.some((entry) => entry.slot === 'horse'),
      itemIdsBySlot,
    };

    const maxBuildingLevel = (
      predicate: (
        field: (typeof currentVillage.buildingFields)[number],
      ) => boolean,
    ) => {
      let max = 0;
      for (const field of currentVillage.buildingFields) {
        if (predicate(field)) {
          max = Math.max(max, field.level);
        }
      }
      return max;
    };

    if (state.playerRole === 'attacker') {
      if (state.attacker.tribe !== tribe) {
        setAttackerTribe(tribe);
      }
      setAttackerTroops(troops);
      if (hasHero) {
        setAttackerHeroStats(heroStats);
      }
      if (tribe === 'teutons') {
        setAttackerBreweryLevel(
          maxBuildingLevel(({ buildingId }) => buildingId === 'BREWERY'),
        );
      }
    } else {
      if (state.defender.tribe !== tribe) {
        setDefenderTribe(tribe);
      }
      setDefenderTroops(troops);
      if (hasHero) {
        setDefenderHeroStats(heroStats);
      }
      setDefenderWallLevel(
        maxBuildingLevel(({ buildingId }) => isWallBuilding(buildingId)),
      );
      setDefenderResidenceLevel(
        maxBuildingLevel(
          ({ buildingId }) =>
            buildingId === 'RESIDENCE' || buildingId === 'COMMAND_CENTER',
        ),
      );
      setDefenderStonemasonLevel(
        maxBuildingLevel(({ buildingId }) => buildingId === 'STONEMASON'),
      );
      if (tribe === 'gauls') {
        setDefenderTrapCount(trapperCageStats?.free ?? 0);
      }
    }
  };

  const label = t('Load my troops');

  return (
    <Button
      aria-label={label}
      className="text-foreground"
      data-tooltip-content={label}
      data-tooltip-id="general-tooltip"
      variant="outline"
      size="icon"
      onClick={loadTroops}
    >
      <GiVisoredHelm aria-hidden />
    </Button>
  );
};
