import { FaroErrorBoundary } from '@grafana/faro-react';
import { clsx } from 'clsx';
import { useState } from 'react';
import { LuDownload, LuLaptop, LuLock } from 'react-icons/lu';
import { RxExit } from 'react-icons/rx';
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
import { PocketSaveTimes } from 'app/(game)/components/pocket-save-times';
import { exportBrowserGameWorldDatabase } from 'app/(public)/(game-worlds)/hooks/use-game-world-actions';
import { HeadLinks } from 'app/components/head-links';
import { ThemedDocument } from 'app/components/themed-document';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import { copyTextToClipboard } from 'app/utils/device';
import {
  LocalDirtyConflictError,
  setPendingWorldOpenAction,
} from 'app/utils/pocket-sync';
import { WorldCheckedOutError } from 'app/utils/server-worlds-api';

export const ErrorBoundary = () => {
  const error = useRouteError() as Error;
  const [isExportingLocal, setIsExportingLocal] = useState(false);
  const [exportError, setExportError] = useState<string>();

  if (error instanceof WorldCheckedOutError) {
    return (
      <FaroErrorBoundary>
        <ThemedDocument
          lang="en"
          head={
            <>
              <title>Playing on another device | Pillage First!</title>
              <HeadLinks />
              <Links />
            </>
          }
          bodyClassName="bg-background text-foreground"
        >
          <main className="flex min-h-dvh items-center justify-center p-4">
            <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <LuLock className="size-5" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-semibold leading-tight text-foreground">
                      Playing on another device
                    </h1>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    This world is currently active on{' '}
                    <strong className="font-medium text-foreground">
                      {error.lease.deviceName}
                    </strong>
                    . Only one device can play a world at a time so your stats
                    and progress stay in sync.
                  </p>
                </div>
              </div>

              <PocketSaveTimes
                slug={error.slug}
                version={error.version}
                savedAt={error.lease.lastSyncedAt}
              />
              <div className="flex flex-col gap-2 pt-1">
                <Button
                  className="w-full"
                  onClick={() => {
                    setPendingWorldOpenAction(error.slug, {
                      forceCheckout: true,
                      resolution: 'use-server',
                    });
                    window.location.reload();
                  }}
                >
                  <LuLaptop className="size-4" />
                  Play on this device
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Locks the session on {error.lease.deviceName} and loads the
                  latest save from your Pocket server.
                </p>
                <Link
                  to="/game-worlds"
                  className={clsx(
                    buttonVariants({ variant: 'outline' }),
                    'mt-1 w-full',
                  )}
                >
                  <RxExit className="size-4" />
                  Return to Game worlds
                </Link>
              </div>
            </div>
          </main>
          <ScrollRestoration />
          <Scripts />
        </ThemedDocument>
      </FaroErrorBoundary>
    );
  }

  if (error instanceof LocalDirtyConflictError) {
    const handleDownloadLocal = async () => {
      setIsExportingLocal(true);
      setExportError(undefined);
      try {
        const buffer = await exportBrowserGameWorldDatabase(error.slug);
        const blob = new Blob([buffer], { type: 'application/vnd.sqlite3' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${error.slug}-unsynced-local-backup.sqlite3`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (error) {
        setExportError(
          error instanceof Error ? error.message : 'Backup failed.',
        );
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
          bodyClassName="bg-background text-foreground"
        >
          <main className="flex min-h-dvh items-center justify-center p-4">
            <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <LuLock className="size-5" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-semibold leading-tight text-foreground">
                      Choose which save to use
                    </h1>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {error.identityMismatch
                      ? 'The local copy could not be matched to this world. Export it before replacing it.'
                      : 'The server copy may have changed or another device may be playing.'}
                  </p>
                </div>
              </div>

              <PocketSaveTimes
                slug={error.slug}
                version={error.serverVersion}
              />
              {exportError && (
                <p
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {exportError}
                </p>
              )}
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                This device may have unsynced changes. Download a backup before
                replacing this copy.
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <Button
                  className="w-full"
                  disabled={isExportingLocal}
                  onClick={() => {
                    if (
                      !window.confirm(
                        'Replace this device’s local save with the Pocket server copy? Unsynced edits will be lost.',
                      )
                    ) {
                      return;
                    }
                    setPendingWorldOpenAction(error.slug, {
                      forceCheckout: true,
                      expectedVersion: error.serverVersion,
                      preferMode: 'local',
                      resolution: 'use-server',
                    });
                    window.location.reload();
                  }}
                >
                  <LuLaptop className="size-4" />
                  Play here with latest from server
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Loads the latest save from your Pocket server and replaces
                  this browser's local copy.
                </p>

                <div className="mt-1 flex flex-col gap-2 border-t border-border pt-3">
                  <Button
                    className="w-full"
                    variant="outline"
                    disabled={isExportingLocal}
                    onClick={() => void handleDownloadLocal()}
                  >
                    <LuDownload className="size-4" />
                    {isExportingLocal
                      ? 'Exporting backup…'
                      : 'Download local backup'}
                  </Button>
                  {!error.identityMismatch && (
                    <Button
                      className="w-full"
                      disabled={isExportingLocal}
                      variant="destructive"
                      onClick={() => {
                        if (
                          !window.confirm(
                            'Overwrite the Pocket server save and take over this world?',
                          )
                        ) {
                          return;
                        }
                        setPendingWorldOpenAction(error.slug, {
                          forceCheckout: true,
                          expectedVersion: error.serverVersion,
                          preferMode: 'local',
                          resolution: 'keep-local',
                        });
                        window.location.reload();
                      }}
                    >
                      Overwrite server with this device
                    </Button>
                  )}
                </div>

                <Link
                  to="/game-worlds"
                  className={clsx(
                    buttonVariants({ variant: 'outline' }),
                    'mt-1 w-full',
                  )}
                >
                  <RxExit className="size-4" />
                  Return to Game worlds
                </Link>
              </div>
            </div>
          </main>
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
    try {
      await copyTextToClipboard(details);
    } catch {
      // Ignore clipboard failures in restricted environments.
    }
  };

  return (
    <FaroErrorBoundary>
      <ThemedDocument
        lang="en"
        head={
          <>
            <title>
              {name ? `${name} | Pillage First!` : 'Error | Pillage First!'}
            </title>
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
