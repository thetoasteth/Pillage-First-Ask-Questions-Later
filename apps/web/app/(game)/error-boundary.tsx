import { FaroErrorBoundary } from '@grafana/faro-react';
import { useState } from 'react';
import {
  Link,
  Links,
  Scripts,
  ScrollRestoration,
  useRouteError,
} from 'react-router';
import {
  MissingGameWorldDatabaseError,
  OutdatedAppVersionError,
  OutdatedDatabaseSchemaError,
  serializeError,
} from '@pillage-first/utils/errors';
import { GameErrorContent } from 'app/(game)/components/game-error-content';
import { exportBrowserGameWorldDatabase } from 'app/(public)/(game-worlds)/hooks/use-game-world-actions';
import { HeadLinks } from 'app/components/head-links';
import { ThemedDocument } from 'app/components/themed-document';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  LocalDirtyConflictError,
  setPendingWorldOpenAction,
} from 'app/utils/pocket-sync';
import { WorldCheckedOutError } from 'app/utils/server-worlds-api';

const formatSyncAgo = (timestamp?: number): string => {
  if (!timestamp) {
    return 'recently';
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) {
    return `${diffSec}s ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin} min ago`;
  }
  return `${Math.floor(diffMin / 60)}h ago`;
};

export const ErrorBoundary = () => {
  const error = useRouteError() as Error;
  const [isExportingLocal, setIsExportingLocal] = useState(false);

  if (error instanceof WorldCheckedOutError) {
    const syncedText = error.lease.lastSyncedAt
      ? `last synced ${formatSyncAgo(error.lease.lastSyncedAt)}`
      : `opened ${formatSyncAgo(error.lease.acquiredAt)}`;

    return (
      <FaroErrorBoundary>
        <ThemedDocument
          lang="en"
          head={
            <>
              <title>World open on another device | Pillage First!</title>
              <HeadLinks />
              <Links />
            </>
          }
        >
          <GameErrorContent
            variant="warning"
            title="World is open on another device"
            message={`Currently checked out on ${error.lease.deviceName} (${syncedText}).`}
            description={
              <p className="text-foreground">
                To keep your progress consistent, only one device plays a world
                locally at a time. You can close it on the other device, or take
                over here right now using the latest synced snapshot (v
                {error.version}).
              </p>
            }
            steps={
              <>
                <li>
                  If the other device is still open, returning to Game worlds
                  there uploads its latest progress and releases the lock.
                </li>
                <li>
                  Otherwise, click <strong>Take over on this device</strong> to
                  start playing locally here from the latest synced snapshot.
                </li>
              </>
            }
            actions={
              <>
                <Button
                  onClick={() => {
                    setPendingWorldOpenAction(error.slug, {
                      forceCheckout: true,
                      preferMode: 'local',
                    });
                    window.location.reload();
                  }}
                >
                  Take over on this device
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setPendingWorldOpenAction(error.slug, {
                      forceCheckout: true,
                      preferMode: 'server',
                    });
                    window.location.reload();
                  }}
                >
                  Open on Pocket server
                </Button>
                <Link
                  to="/game-worlds"
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Game worlds
                </Link>
              </>
            }
          />
          <ScrollRestoration />
          <Scripts />
        </ThemedDocument>
      </FaroErrorBoundary>
    );
  }

  if (error instanceof LocalDirtyConflictError) {
    const handleDownloadLocal = async () => {
      setIsExportingLocal(true);
      try {
        const buffer = await exportBrowserGameWorldDatabase(error.slug);
        const blob = new Blob([buffer], { type: 'application/vnd.sqlite3' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${error.slug}-unsynced-local-v${error.localMeta.baseVersion}.sqlite3`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } finally {
        setIsExportingLocal(false);
      }
    };

    return (
      <FaroErrorBoundary>
        <ThemedDocument
          lang="en"
          head={
            <>
              <title>Unsynced local progress | Pillage First!</title>
              <HeadLinks />
              <Links />
            </>
          }
        >
          <GameErrorContent
            variant="warning"
            title="Unsynced local progress found"
            message={`This browser has unsynced changes from v${error.localMeta.baseVersion}, while your Pocket server is now at v${error.serverVersion}.`}
            description={
              <p className="text-foreground">
                Choose which copy you want to keep. You can download this
                browser's local copy as a <code>.sqlite3</code> backup first so
                nothing is lost.
              </p>
            }
            steps={
              <>
                <li>
                  <strong>Use latest from Pocket server:</strong> downloads v
                  {error.serverVersion} and replaces this browser's local cache.
                </li>
                <li>
                  <strong>Keep local progress:</strong> uploads this browser's
                  changes to the Pocket server (the previous server snapshot is
                  kept in rolling backups).
                </li>
              </>
            }
            actions={
              <>
                <Button
                  onClick={() => {
                    setPendingWorldOpenAction(error.slug, {
                      forceCheckout: true,
                      preferMode: 'local',
                      resolution: 'use-server',
                    });
                    window.location.reload();
                  }}
                >
                  Use latest from Pocket (v{error.serverVersion})
                </Button>
                <Button
                  variant="outline"
                  disabled={isExportingLocal}
                  onClick={() => void handleDownloadLocal()}
                >
                  {isExportingLocal
                    ? 'Exporting...'
                    : 'Download local backup (.sqlite3)'}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setPendingWorldOpenAction(error.slug, {
                      forceCheckout: true,
                      preferMode: 'local',
                      resolution: 'keep-local',
                    });
                    window.location.reload();
                  }}
                >
                  Keep local & overwrite server
                </Button>
                <Link
                  to="/game-worlds"
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Game worlds
                </Link>
              </>
            }
          />
          <ScrollRestoration />
          <Scripts />
        </ThemedDocument>
      </FaroErrorBoundary>
    );
  }

  const isDatabaseInitializationError =
    error instanceof OutdatedDatabaseSchemaError;

  const isOutdatedAppVersionError = error instanceof OutdatedAppVersionError;
  const isMissingDatabaseError = error instanceof MissingGameWorldDatabaseError;

  const isMultipleTabsError = error.name === 'NoModificationAllowedError';

  const isUnsupportedRuntimeFunctionError = error.message
    .toLowerCase()
    .includes('is not a function');

  const isErrorWithCustomSteps =
    isMissingDatabaseError ||
    isOutdatedAppVersionError ||
    isDatabaseInitializationError ||
    isMultipleTabsError ||
    isUnsupportedRuntimeFunctionError;

  const { message, name } = error;

  const details = JSON.stringify(serializeError(error), null, 2);

  const copyDetails = async () => {
    await navigator.clipboard.writeText(details);
  };

  return (
    <FaroErrorBoundary>
      <ThemedDocument
        lang="en"
        head={
          <>
            <title>{name ? `${name} | Pillage First!` : 'Error | Pillage First!'}</title>
            <HeadLinks />
            <Links />
          </>
        }
      >
        <GameErrorContent
          title={name}
          message={message}
          description={
            <>
              {isMissingDatabaseError && (
                <p className="text-foreground">
                  The saved world listing is still available, but its database
                  is missing from browser storage.
                </p>
              )}
              {isDatabaseInitializationError && (
                <p className="text-foreground">
                  We've recently released a new version of the app that
                  introduced breaking changes in existing game worlds. If you're
                  seeing this error message, your game world is not compatible
                  with latest version of the app.
                </p>
              )}

              {isMultipleTabsError && (
                <p className="text-foreground">
                  The database is locked. This can happen when the same game
                  world is open in multiple tabs, or sometimes at random when
                  you attempt to refresh the app and the browser has not
                  released its lock yet.
                </p>
              )}

              {isUnsupportedRuntimeFunctionError && (
                <p className="text-foreground">
                  This error usually means the game tried to use a feature that
                  your current browser or operating system does not support.
                  Please update your browser and/or operating system before
                  trying again.
                </p>
              )}
            </>
          }
          steps={
            <>
              {isErrorWithCustomSteps && (
                <>
                  {isMissingDatabaseError && (
                    <>
                      <li>
                        Close other tabs running this game, then refresh this
                        page.
                      </li>
                      <li>
                        If the world is still missing, import a previously
                        exported backup from the{' '}
                        <Link
                          className="underline"
                          to="/game-worlds/import"
                        >
                          import game world
                        </Link>{' '}
                        page.
                      </li>
                    </>
                  )}
                  {isOutdatedAppVersionError && (
                    <li>
                      Refresh this page to load the latest version of the app
                      and reopen your game world.
                    </li>
                  )}
                  {isDatabaseInitializationError && (
                    <>
                      <li>
                        If you've opened this game world through a link on{' '}
                        <Link
                          className="underline"
                          to="/game-worlds"
                        >
                          game worlds
                        </Link>{' '}
                        page, please navigate back to that page, delete the game
                        world and create a new one.
                      </li>
                      <li>
                        If you've opened this game world directly with the URL,
                        please navigate to{' '}
                        <Link
                          className="underline"
                          to="/game-worlds/create"
                        >
                          create new game world
                        </Link>{' '}
                        page and create a new game world.
                      </li>
                    </>
                  )}
                  {isMultipleTabsError && (
                    <li>
                      Refresh this page. This often resolves the issue when the
                      browser has not released the lock yet.
                    </li>
                  )}
                  {isUnsupportedRuntimeFunctionError && (
                    <>
                      <li>Update your browser to the latest version.</li>
                      <li>
                        If your browser is already up to date or cannot be
                        updated further, update your operating system.
                      </li>
                      <li>Restart the browser, then refresh this page.</li>
                    </>
                  )}
                </>
              )}
              {!isErrorWithCustomSteps && (
                <>
                  <li>
                    Refresh this page — transient issues often resolve on
                    reload.
                  </li>
                  <li>
                    If the error persists, export a backup of your world from
                    the{' '}
                    <Link
                      className="underline"
                      to="/game-worlds"
                    >
                      game worlds
                    </Link>{' '}
                    page, copy the technical details below, and check your
                    Pocket logs for diagnostics.
                  </li>
                </>
              )}
            </>
          }
          actions={
            <>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                Refresh page
              </button>
              <Link
                to="/"
                className="inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                Return to homepage
              </Link>
              <button
                type="button"
                onClick={copyDetails}
                className="ml-auto inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                title="Copy technical details to clipboard"
              >
                Copy details
              </button>
            </>
          }
          technicalDetails={
            <details
              open
              className="rounded-md border border-border bg-card p-3 text-foreground"
            >
              <summary className="cursor-pointer non-selectable font-medium text-foreground">
                Technical details
              </summary>
              <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-xs text-muted-foreground">
                {details}
              </pre>
            </details>
          }
        />
        <ScrollRestoration />
        <Scripts />
      </ThemedDocument>
    </FaroErrorBoundary>
  );
};
