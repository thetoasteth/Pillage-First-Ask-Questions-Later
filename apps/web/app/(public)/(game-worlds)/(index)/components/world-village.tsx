import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { env } from '@pillage-first/utils/env';
import {
  syncVillageLayoutsFromServer,
  useVillageLayout,
} from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import {
  VillageScene,
  villageSceneSizes,
} from 'app/(public)/components/village-scene';
import { tribeProfiles } from 'app/(public)/utils/tribe-profiles';
import { fetchServerWorldVillage } from 'app/utils/server-worlds-api';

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

  const layout = useVillageLayout(`${world?.slug}:${village?.id}`);

  useEffect(() => {
    // Picks up villages that were rearranged on another device.
    void syncVillageLayoutsFromServer();
  }, []);

  if (world && village) {
    return (
      <VillageScene
        buildingFields={village.buildingFields}
        label={`${village.name} in ${world.name}, as last saved`}
        layout={layout}
        tribe={world.playerConfiguration.tribe}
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
      sizes={villageSceneSizes}
      alt={`An illustrated village of the ${tribe.name}`}
      width={1280}
      height={800}
      className="block size-full object-cover"
    />
  );
};
