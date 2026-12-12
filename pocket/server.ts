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
      console.log(
        `Pillage First Pocket listening on http://${info.address}:${info.port} (data: ${pocketConfig.dataDir})`,
      );
      if (pocketConfig.usedGeneratedApiToken) {
        console.log(
          'Using persisted API token in DATA_DIR; set API_TOKEN in Pockets Runtime variables to manage /bugs reports.',
        );
      }
    },
  );

  let shuttingDown = false;
  const shutdown = (): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    if (cleanupTimer) {
      clearTimeout(cleanupTimer);
    }
    server.close(() => {
      void worldManager
        .closeAll()
        .catch((error) => {
          console.error('Unable to close active game worlds cleanly', error);
        })
        .finally(() => {
          store.close();
          process.exit(0);
        });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

await start();
