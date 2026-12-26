import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { env } from '@pillage-first/utils/env';
import { isWallBuilding } from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import { getVillageBuildingVisualSpec } from 'app/(game)/(village-slug)/(village)/components/village-building-visual-spec';
import { DEFAULT_VILLAGE_SLOT_POSITIONS } from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';
import {
  syncVillageLayoutsFromServer,
  useVillageLayout,
} from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { createSrcSet, tribeProfiles } from 'app/(public)/utils/tribe-profiles';
import {
  fetchServerWorldVillage,
  type ServerWorldVillage,
} from 'app/utils/server-worlds-api';

const FIRST_VILLAGE_FIELD_ID = 19;
// The scene is 16:10, so 1% of its width is 1.6% of its height.
const WIDTH_TO_HEIGHT_PCT = 1.6;
const sceneSizes = '(min-width: 64rem) max(75vw, 160vh), 120vw';

const VillageScene = ({
  village,
  world,
}: {
  village: ServerWorldVillage;
  world: GameWorldListingEntry;
}) => {
  const layout = useVillageLayout(`${world.slug}:${village.id}`);
  const { tribe } = world.playerConfiguration;

  const wall = village.buildingFields.find(({ buildingId }) =>
    isWallBuilding(buildingId),
  );
  const backdrop = `${wall && wall.level > 0 ? 'walled' : 'unwalled'}-${tribe}`;

  return (
    <div className="size-full [container-type:size]">
      <div
        role="img"
        aria-label={`${village.name} in ${world.name}, as last saved`}
        className="relative top-1/2 left-1/2 aspect-16/10 w-[max(100cqw,160cqh)] -translate-1/2"
      >
        <img
          src={`/villages/${backdrop}-1280.webp`}
          srcSet={createSrcSet(backdrop, [1280, 2560])}
          sizes={sceneSizes}
          alt=""
          width={1280}
          height={800}
          className="absolute inset-0 size-full"
        />
        {village.buildingFields.map(({ id, buildingId, level }) => {
          const slot = layout?.slots[String(id)];
          const position =
            slot?.top !== undefined && slot.left !== undefined
              ? { top: slot.top, left: slot.left }
              : DEFAULT_VILLAGE_SLOT_POSITIONS[id];
          const src =
            id >= FIRST_VILLAGE_FIELD_ID && !isWallBuilding(buildingId)
              ? getBuildingIllustrationSrc(buildingId, {
                  highRes: buildingId === 'MAIN_BUILDING',
                  level,
                  tribe,
                })
              : null;

          if (!src || !position) {
            return null;
          }

          const spec = getVillageBuildingVisualSpec(id, buildingId, level);

          return (
            <img
              key={id}
              src={src}
              alt=""
              className="absolute aspect-square -translate-1/2 object-contain"
              style={{
                left: `${position.left}%`,
                scale: slot?.flipped ? '-1 1' : undefined,
                top: `${position.top + spec.offsetYCqw * WIDTH_TO_HEIGHT_PCT}%`,
                width: `${spec.sizeCqw}%`,
                zIndex: Math.round(position.top),
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

/**
 * The selected world's village as it was last saved. Falls back to the tribe's
 * illustrated village when there is no world, or its save cannot be read here.
 */
export const WorldVillage = ({ world }: { world?: GameWorldListingEntry }) => {
  const isSavedOnServer = env.SERVER_WORLD_STORAGE && world !== undefined;

  const { data: village, isPending } = useQuery({
    enabled: isSavedOnServer,
    queryFn: () => fetchServerWorldVillage(world!.slug),
    queryKey: ['world-village', world?.slug],
    retry: false,
  });

  useEffect(() => {
    // Picks up villages that were rearranged on another device.
    void syncVillageLayoutsFromServer();
  }, []);

  if (world && village) {
    return (
      <VillageScene
        village={village}
        world={world}
      />
    );
  }

  if (isSavedOnServer && isPending) {
    return null;
  }

  const tribe = tribeProfiles[world?.playerConfiguration.tribe ?? 'gauls'];

  return (
    <img
      src={tribe.villageSrc}
      srcSet={tribe.villageSrcSet}
      sizes={sceneSizes}
      alt={`An illustrated village of the ${tribe.name}`}
      width={1280}
      height={800}
      className="block size-full object-cover"
    />
  );
};
