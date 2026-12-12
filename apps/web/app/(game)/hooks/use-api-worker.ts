import { useSuspenseQuery } from '@tanstack/react-query';
import type { Server } from '@pillage-first/types/models/server';
import { getApiWorkerHandle } from 'app/(game)/providers/utils/api-worker-manager';

export const useApiWorker = (
  serverSlug: Server['slug'],
  sessionId: string | null = null,
) => {
  const { data: apiWorkerHandle } = useSuspenseQuery({
    queryKey: ['api-worker', serverSlug],
    queryFn: () => getApiWorkerHandle(serverSlug, sessionId),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });

  return apiWorkerHandle;
};
