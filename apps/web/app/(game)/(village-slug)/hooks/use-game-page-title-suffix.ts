import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';

/**
 * Shared document title suffix for game pages, using the human-readable
 * world and village names instead of raw route slugs.
 */
export const useGamePageTitleSuffix = (): string => {
  const { server } = useServer();
  const { currentVillage } = useCurrentVillage();

  return `Pillage First! - ${server.name} - ${currentVillage.name}`;
};
