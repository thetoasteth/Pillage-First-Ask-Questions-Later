import { serve } from '@hono/node-server';
import { createApp } from '../apps/remote-api/src/app.ts';
import { Store } from '../apps/remote-api/src/store.ts';
import { cleanupExpiredWorlds } from '../apps/remote-api/src/world-retention.ts';
import { loadPocketConfig } from './config.ts';
import { createPocketHandler } from './handler.ts';
import { WorldManager } from './worlds.ts';

const start = async (): Promise<void> => {
  const pocketConfig = await loadPocketConfig();
  const store = await Store.create(pocketConfig.apiConfig.dataDirectory);
  const remoteApi = createApp({
    config: pocketConfig.apiConfig,
    store,
  });

  let cleanupTimer: ReturnType<typeof setTimeout> | undefined;

  const cleanup = async (): Promise<void> => {
    try {
      await cleanupExpiredWorlds(pocketConfig.apiConfig, store);
    } catch (error) {
      console.error('Unable to clean up expired shared worlds', error);
    } finally {
      cleanupTimer = setTimeout(() => void cleanup(), 60_000);
      cleanupTimer.unref();
    }
  };

  await cleanup();

  const worldManager = new WorldManager({
    dataDir: pocketConfig.dataDir,
    maxFileBytes: pocketConfig.apiConfig.maxFileBytes,
    workerScriptPath: pocketConfig.workerScriptPath,
  });

  const handler = createPocketHandler({
    allowedOrigins: pocketConfig.apiConfig.allowedOrigins,
    clientDir: pocketConfig.clientDir,
    dataDir: pocketConfig.dataDir,
    remoteApiFetch: (request) => remoteApi.fetch(request),
    rewriteSameOriginUrls: pocketConfig.rewriteSameOriginUrls,
    worldsHandler: (request, url) => worldManager.handleRequest(request, url),
  });

  const server = serve(
    {
      fetch: handler,
      hostname: pocketConfig.host,
      port: pocketConfig.port,
    },
    (info) => {
      process.stdout.write(
        `Pillage First Pocket listening on http://${info.address}:${info.port} (data: ${pocketConfig.dataDir})\n`,
      );
      if (pocketConfig.usedGeneratedApiToken) {
        process.stdout.write(
          'Using persisted API token in DATA_DIR; set API_TOKEN in Pockets Runtime variables to manage /bugs reports.\n',
        );
      }
    },
  );

  process.on('uncaughtExceptionMonitor', (error, origin) => {
    console.error(
      `[${new Date().toISOString()}] Fatal ${origin} in Pillage First Pocket:`,
      error,
    );
  });

  process.on('unhandledRejection', (reason) => {
    console.error(
      `[${new Date().toISOString()}] Unhandled promise rejection in Pillage First Pocket:`,
      reason,
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    process.stdout.write(
      `[${new Date().toISOString()}] Received ${signal}, shutting down Pillage First Pocket...\n`,
    );
    if (cleanupTimer) {
      clearTimeout(cleanupTimer);
    }

    // Close open SSE streams immediately so keep-alive connections do not block
    // server.close() past Podman's 5s SIGTERM grace period.
    worldManager.closeAllStreams();

    let finalized = false;
    const finalize = (): void => {
      if (finalized) {
        return;
      }
      finalized = true;
      clearTimeout(closeAllTimer);
      clearTimeout(forceCloseTimer);

      const hardExitTimer = setTimeout(() => {
        try {
          store.close();
        } catch {}
        process.exit(0);
      }, 2_000);
      hardExitTimer.unref();

      void worldManager
        .closeAll()
        .catch((error) => {
          console.error('Unable to close active game worlds cleanly', error);
        })
        .finally(() => {
          clearTimeout(hardExitTimer);
          try {
            store.close();
          } catch (error) {
            console.error('Unable to close metadata store cleanly', error);
          }
          process.exit(0);
        });
    };

    server.close(() => {
      finalize();
    });

    if (
      'closeIdleConnections' in server &&
      typeof server.closeIdleConnections === 'function'
    ) {
      server.closeIdleConnections();
    }

    const closeAllTimer = setTimeout(() => {
      if (
        'closeAllConnections' in server &&
        typeof server.closeAllConnections === 'function'
      ) {
        server.closeAllConnections();
      }
    }, 1_500);
    closeAllTimer.unref();

    const forceCloseTimer = setTimeout(() => {
      if (
        'closeAllConnections' in server &&
        typeof server.closeAllConnections === 'function'
      ) {
        server.closeAllConnections();
      }
      finalize();
    }, 2_500);
    forceCloseTimer.unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

await start();
