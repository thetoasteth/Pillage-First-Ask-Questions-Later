import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FaCloudArrowUp, FaSpinner } from 'react-icons/fa6';
import { toast } from 'sonner';
import { env } from '@pillage-first/utils/env';
import { isFileSystemLockError } from '@pillage-first/utils/opfs-lock-retry';
import {
  type BrowserGameWorldCandidate,
  detectBrowserGameWorlds,
  migrateBrowserWorldToServer,
} from 'app/(public)/(game-worlds)/utils/browser-world-migration';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { availableServerCacheKey } from 'app/(public)/constants/query-keys';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';

type BrowserWorldMigrationBannerProps = {
  serverWorlds: GameWorldListingEntry[];
  isServerWorldsLoading: boolean;
};

export const BrowserWorldMigrationBanner = ({
  serverWorlds,
  isServerWorldsLoading,
}: BrowserWorldMigrationBannerProps) => {
  const queryClient = useQueryClient();

  const { data: candidates = [], refetch } = useQuery({
    enabled: env.SERVER_WORLD_STORAGE && !isServerWorldsLoading,
    queryFn: () => detectBrowserGameWorlds(serverWorlds),
    queryKey: [
      'browser-world-migration-candidates',
      serverWorlds.map((world) => `${world.id}:${world.slug}`).join(','),
    ],
  });

  const {
    mutate: migrateWorlds,
    isPending,
    error,
    variables: migratingCandidates,
  } = useMutation<number, Error, BrowserGameWorldCandidate[]>({
    mutationFn: async (targets) => {
      let migratedCount = 0;

      for (const candidate of targets) {
        await migrateBrowserWorldToServer(candidate);
        migratedCount += 1;
      }

      return migratedCount;
    },
    onSuccess: async (migratedCount, targets) => {
      await queryClient.invalidateQueries({
        queryKey: [availableServerCacheKey],
      });
      await refetch();

      if (migratedCount === 1) {
        toast.success(`Migrated "${targets[0].name}" to server storage`, {
          description:
            'Your world is now stored in /data. The original browser copy was kept intact as a backup.',
        });
      } else {
        toast.success(`Migrated ${migratedCount} worlds to server storage`, {
          description:
            'Your worlds are now stored in /data. Original browser copies were kept intact as backups.',
        });
      }
    },
    onError: (err) => {
      const description = isFileSystemLockError(err)
        ? 'Close any other tab that still has this world open, then try migrating again.'
        : err.message;

      toast.error('Failed to migrate browser game world', {
        description,
      });
    },
  });

  if (!env.SERVER_WORLD_STORAGE || candidates.length === 0) {
    return null;
  }

  const migratingSlugs = new Set(
    (migratingCandidates ?? []).map((candidate) => candidate.slug),
  );

  return (
    <div className="flex flex-col gap-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <Text
            as="h2"
            className="text-lg font-semibold"
          >
            Browser game {candidates.length === 1 ? 'save' : 'saves'} ready to
            migrate
          </Text>
          <Text className="text-sm text-muted-foreground">
            Game worlds are now persisted in your Pocket server volume (
            <code>/data</code>). Migrate your existing browser{' '}
            {candidates.length === 1 ? 'world' : 'worlds'} below to continue
            playing with server-side persistence. Your local browser copy is
            kept intact as a backup.
          </Text>
        </div>
        {candidates.length > 1 && (
          <Button
            disabled={isPending}
            onClick={() => migrateWorlds(candidates)}
            size="sm"
          >
            {isPending ? (
              <FaSpinner className="animate-spin" />
            ) : (
              <FaCloudArrowUp />
            )}
            {isPending ? 'Migrating...' : `Migrate all (${candidates.length})`}
          </Button>
        )}
      </div>

      {error && (
        <Alert variant="error">
          {isFileSystemLockError(error)
            ? 'Close any other open tab running this game world, then retry.'
            : error.message}
        </Alert>
      )}

      <div className="flex flex-col gap-2">
        {candidates.map((candidate) => {
          const isThisMigrating =
            isPending && migratingSlugs.has(candidate.slug);

          return (
            <div
              key={candidate.slug}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-border bg-background/80 px-3 py-2"
            >
              <div className="flex flex-col gap-1">
                <span className="font-medium">{candidate.name}</span>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{candidate.slug}</Badge>
                  {candidate.speed && (
                    <Badge variant="successive">{candidate.speed}x</Badge>
                  )}
                  {candidate.tribe && (
                    <Badge variant="successive">{candidate.tribe}</Badge>
                  )}
                  {candidate.mapSize && (
                    <Badge variant="successive">
                      {candidate.mapSize}x{candidate.mapSize}
                    </Badge>
                  )}
                </div>
              </div>
              <Button
                disabled={isPending}
                onClick={() => migrateWorlds([candidate])}
                size="sm"
              >
                {isThisMigrating ? (
                  <FaSpinner className="animate-spin" />
                ) : (
                  <FaCloudArrowUp />
                )}
                {isThisMigrating ? 'Migrating...' : 'Migrate to server'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
