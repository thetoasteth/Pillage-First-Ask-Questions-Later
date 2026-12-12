import { redirect } from 'react-router';
import type { Route } from '@react-router/types/app/(game)/+types/layout';
import { hasActiveApiWorkerHandle } from 'app/(game)/providers/utils/api-worker-manager';
import { doesGameWorldExist, isGameWorldLocked } from 'app/utils/middleware';

// Check whether server even exists && whether server is already opened in another tab
export const serverExistAndLockMiddleware: Route.ClientMiddlewareFunction =
  async ({ context, params }) => {
    const { serverSlug } = params;

    // React Router runs parent clientMiddleware on every child navigation
    // (Resources <-> Village, buildings, map, reports, etc.). Once this tab
    // already holds the live handle for serverSlug, skip the blocking network
    // existence & lock check so in-game navigation is instant.
    if (hasActiveApiWorkerHandle(serverSlug)) {
      return;
    }

    const gameWorldExists = await doesGameWorldExist(serverSlug);

    if (!gameWorldExists) {
      throw redirect(`/game/${serverSlug}/not-found`);
    }

    const isLocked = await isGameWorldLocked(context, serverSlug);

    if (isLocked) {
      throw redirect(`/game/${serverSlug}/not-allowed`);
    }
  };
