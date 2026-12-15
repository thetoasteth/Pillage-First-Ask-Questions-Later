import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaCloudArrowUp, FaSpinner } from 'react-icons/fa6';
import {
  Link,
  Links,
  Scripts,
  ScrollRestoration,
  useNavigate,
  useParams,
} from 'react-router';
import { env } from '@pillage-first/utils/env';
import { isFileSystemLockError } from '@pillage-first/utils/opfs-lock-retry';
import type { Route } from '@react-router/types/app/(game)/(not-found)/+types/page';
import { gameWorldNotExistsMiddleware } from 'app/(game)/(not-found)/middleware/game-world-not-locked-middleware';
import { GameErrorContent } from 'app/(game)/components/game-error-content';
import {
  hasBrowserOpfsWorld,
  migrateBrowserWorldToServer,
} from 'app/(public)/(game-worlds)/utils/browser-world-migration';
import { getBrowserGameWorldListing } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { HeadLinks } from 'app/components/head-links';
import { Text } from 'app/components/text';
import { ThemedDocument } from 'app/components/themed-document';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  gameWorldNotExistsMiddleware,
];

const GameWorldNotFoundPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { serverSlug } = useParams();
  const [hasBrowserSave, setHasBrowserSave] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationError, setMigrationError] = useState<string | null>(null);

  useEffect(() => {
    if (!env.SERVER_WORLD_STORAGE || !serverSlug) {
      return;
    }

    let cancelled = false;
    void hasBrowserOpfsWorld(serverSlug).then((exists) => {
      if (!cancelled) {
        setHasBrowserSave(exists);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [serverSlug]);

  const handleMigrate = async () => {
    if (!serverSlug || isMigrating) {
      return;
    }

    setIsMigrating(true);
    setMigrationError(null);

    try {
      const localEntry = getBrowserGameWorldListing().find(
        (entry) => entry.slug === serverSlug,
      );
      const { server } = await migrateBrowserWorldToServer({
        lastOpenedAt: localEntry?.lastOpenedAt,
        slug: serverSlug,
      });
      await navigate(`/game/${server.slug}/v-1/resources`, { replace: true });
    } catch (error) {
      const message = isFileSystemLockError(error)
        ? 'Close any other tab that still has this world open, then try again.'
        : error instanceof Error
          ? error.message
          : 'Failed to migrate game world.';
      setMigrationError(message);
      setIsMigrating(false);
    }
  };

  return (
    <ThemedDocument
      lang="en"
      head={
        <>
          <title>
            {hasBrowserSave
              ? 'Browser save ready to migrate | Pillage First!'
              : `${t('Game world not found')} | Pillage First!`}
          </title>
          <HeadLinks />
          <Links />
        </>
      }
    >
      <GameErrorContent
        variant={hasBrowserSave ? 'info' : 'error'}
        title={
          hasBrowserSave
            ? 'Browser save ready to migrate'
            : t('Game world not found')
        }
        message={
          hasBrowserSave
            ? 'This game world is still stored in your browser and has not been moved to the server volume yet.'
            : t('The game world you are trying to open does not exist.')
        }
        description={
          hasBrowserSave ? (
            <div className="flex flex-col gap-3">
              <Text>
                Game worlds now save directly to your Pocket server volume (
                <code>/data</code>). Migrate this save to continue playing right
                where you left off. Your browser copy will remain intact as a
                backup.
              </Text>
              {migrationError && (
                <Alert variant="error">{migrationError}</Alert>
              )}
            </div>
          ) : (
            <Text>
              {t(
                'This game world may have been removed or the address is incorrect.',
              )}
            </Text>
          )
        }
        steps={
          hasBrowserSave ? (
            <>
              <li>
                Click <strong>Migrate &amp; continue playing</strong> below to
                copy your save into <code>/data</code>.
              </li>
              <li>
                Or open the game worlds list to migrate all browser saves at
                once.
              </li>
            </>
          ) : (
            <>
              <li>{t('Check the game worlds list.')}</li>
              <li>{t('Create a new game world if this one was removed.')}</li>
            </>
          )
        }
        actions={
          <>
            {hasBrowserSave && (
              <Button
                disabled={isMigrating}
                onClick={() => void handleMigrate()}
              >
                {isMigrating ? (
                  <FaSpinner className="animate-spin" />
                ) : (
                  <FaCloudArrowUp />
                )}
                {isMigrating ? 'Migrating...' : 'Migrate & continue playing'}
              </Button>
            )}

            <Link
              to="/game-worlds"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('Game worlds')}
            </Link>

            <Link
              to="/game-worlds/create"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('Create new game world')}
            </Link>

            <Link
              to="/"
              className={buttonVariants({
                variant: hasBrowserSave ? 'outline' : 'default',
              })}
            >
              {t('Return to homepage')}
            </Link>
          </>
        }
      />
      <ScrollRestoration />
      <Scripts />
    </ThemedDocument>
  );
};

export default GameWorldNotFoundPage;
