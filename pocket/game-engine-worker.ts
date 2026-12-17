import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { z } from 'zod';
import { migrateAndSeed } from '@pillage-first/api/db';
import type {
  ControllerErrorEvent,
  SerializedError,
} from '@pillage-first/types/api-events';
import type { RequestContext } from '@pillage-first/types/api-request';
import {
  type Server,
  serverDbSchema,
} from '@pillage-first/types/models/server';
import { env } from '@pillage-first/utils/env';
import {
  MissingGameWorldDatabaseError,
  OutdatedAppVersionError,
  OutdatedDatabaseSchemaError,
  serializeError,
} from '@pillage-first/utils/errors';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  encodeAppVersionToDatabaseUserVersion,
  isSupportedDatabaseUserVersion,
} from '@pillage-first/utils/version';
import { upgradeDb } from '../packages/api/src/db/migrations/upgrade-db.ts';
import {
  cancelScheduling,
  initScheduler,
  type SchedulerDataSource,
  scheduleIfDue,
  scheduleNextEvent,
} from '../packages/api/src/http/events/scheduler/scheduler.ts';
import { createSchedulerDataSource } from '../packages/api/src/http/events/scheduler/scheduler-data-source.ts';
import { matchRoute } from '../packages/api/src/http/route-matcher.ts';
import { selectServerQuery } from '../packages/api/src/queries/server-queries.ts';
import {
  setNotificationPort,
  setShouldPostNotifications,
} from '../packages/api/src/worker/notification-port.ts';
import { createNodeDbFacade, openNodeDatabase } from './node-db-facade.ts';

export type EngineWorkerData =
  | {
      mode: 'create';
      filePath: string;
      server: Server;
    }
  | {
      mode: 'import';
      stagedPath: string;
      worldsDir: string;
      preserveSlug: boolean;
      existingSlugs: string[];
    }
  | {
      mode: 'open';
      filePath: string;
      serverSlug: string;
    };

export type OpenWorkerCommand =
  | {
      type: 'rpc';
      id: number;
      url: string;
      method: string;
      body: unknown;
      context: RequestContext;
    }
  | {
      type: 'export';
      id: number;
      destPath: string;
    }
  | {
      type: 'wake';
    }
  | {
      type: 'close';
      id: number;
    };

export type OpenWorkerReply =
  | {
      type: 'ready';
      server: Server;
    }
  | {
      type: 'init-error';
      error: SerializedError;
    }
  | {
      type: 'rpc-result';
      id: number;
      data: unknown;
      binary?: boolean;
    }
  | {
      type: 'rpc-error';
      id: number;
      error: SerializedError;
    }
  | {
      type: 'export-done';
      id: number;
    }
  | {
      type: 'export-error';
      id: number;
      error: SerializedError;
    }
  | {
      type: 'notification';
      event: unknown;
    }
  | {
      type: 'closed';
      id: number;
    };

const port = parentPort;
if (!port) {
  throw new Error('game-engine-worker must be started as a worker thread.');
}

const data = workerData as EngineWorkerData;

const exportSnapshotToFile = (
  database: DatabaseSync,
  destPath: string,
): void => {
  rmSync(destPath, { force: true });
  database.prepare('VACUUM INTO $dest').run({ $dest: destPath });
};

const serializeDatabaseToUint8Array = (
  database: DatabaseSync,
  filePath: string,
): Uint8Array => {
  const tempPath = join(
    dirname(filePath),
    `.export-${process.pid}-${randomBytes(6).toString('hex')}.sqlite3`,
  );

  try {
    exportSnapshotToFile(database, tempPath);
    const buffer = readFileSync(tempPath);
    return new Uint8Array(
      buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ),
    );
  } finally {
    rmSync(tempPath, { force: true });
  }
};

const runCreateMode = (filePath: string, server: Server): void => {
  const tempPath = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  let database: DatabaseSync | null = null;
  let dbFacade: DbFacade | null = null;

  try {
    database = openNodeDatabase(tempPath);
    dbFacade = createNodeDbFacade(database);

    dbFacade.execMulti({
      sql: `
        PRAGMA page_size = 16384;
        PRAGMA locking_mode = EXCLUSIVE;
        PRAGMA foreign_keys = OFF;
        PRAGMA journal_mode = DELETE;
        PRAGMA synchronous = FULL;
        PRAGMA temp_store = MEMORY;
        PRAGMA cache_size = -16384;
        PRAGMA user_version = ${encodeAppVersionToDatabaseUserVersion(env.VERSION)};
      `,
    });

    migrateAndSeed(dbFacade, server, () => {
      port.postMessage({ type: 'progress' });
    });

    dbFacade.close();
    dbFacade = null;
    database.close();
    database = null;

    renameSync(tempPath, filePath);

    port.postMessage({ type: 'result', server });
  } catch (error) {
    try {
      dbFacade?.close();
    } catch {}
    try {
      database?.close();
    } catch {}
    rmSync(tempPath, { force: true });
    rmSync(`${tempPath}-wal`, { force: true });
    rmSync(`${tempPath}-shm`, { force: true });

    port.postMessage({
      type: 'error',
      error: serializeError(error),
    });
  }
};

const slugPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/iu;

const runImportMode = (
  stagedPath: string,
  worldsDir: string,
  preserveSlug: boolean,
  existingSlugs: string[],
): void => {
  let database: DatabaseSync | null = null;
  let dbFacade: DbFacade | null = null;
  const existingSet = new Set(existingSlugs);

  try {
    database = openNodeDatabase(stagedPath);
    dbFacade = createNodeDbFacade(database);

    const existingRow = dbFacade.selectObject({
      sql: selectServerQuery,
      schema: serverDbSchema,
    });

    if (!existingRow) {
      throw new Error('The uploaded database does not contain a game world.');
    }

    let nextId = existingRow.id;
    let nextSlug = existingRow.slug;

    const canKeepOriginalSlug =
      preserveSlug &&
      slugPattern.test(existingRow.slug) &&
      !existingSet.has(existingRow.slug);

    if (!canKeepOriginalSlug) {
      do {
        nextId = randomUUID();
        nextSlug = `s-${nextId.slice(0, 4)}`;
      } while (existingSet.has(nextSlug));

      dbFacade.exec({
        sql: 'UPDATE servers SET id = $id, slug = $slug;',
        bind: {
          $id: nextId,
          $slug: nextSlug,
        },
      });
    }

    const server = dbFacade.selectObject({
      sql: selectServerQuery,
      schema: serverDbSchema,
    })!;

    const destPath = join(worldsDir, `${server.slug}.sqlite3`);
    const tempDest = `${destPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;

    exportSnapshotToFile(database, tempDest);

    dbFacade.close();
    dbFacade = null;
    database.close();
    database = null;

    renameSync(tempDest, destPath);
    rmSync(stagedPath, { force: true });
    rmSync(`${stagedPath}-wal`, { force: true });
    rmSync(`${stagedPath}-shm`, { force: true });

    port.postMessage({ type: 'result', server });
  } catch (error) {
    try {
      dbFacade?.close();
    } catch {}
    try {
      database?.close();
    } catch {}
    rmSync(stagedPath, { force: true });
    rmSync(`${stagedPath}-wal`, { force: true });
    rmSync(`${stagedPath}-shm`, { force: true });

    port.postMessage({
      type: 'error',
      error: serializeError(error),
    });
  }
};

const runOpenMode = (filePath: string, serverSlug: string): void => {
  let database: DatabaseSync | null = null;
  let dbFacade: DbFacade | null = null;
  let schedulerDataSource: SchedulerDataSource | null = null;
  let isClosed = false;

  const cleanup = (): void => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    setShouldPostNotifications(false);
    cancelScheduling();

    if (database) {
      try {
        database.exec('PRAGMA main.wal_checkpoint(TRUNCATE);');
      } catch {
        // Best-effort WAL checkpoint on close.
      }
    }

    try {
      dbFacade?.close();
    } catch {}
    dbFacade = null;

    try {
      database?.close();
    } catch {}
    database = null;
  };

  try {
    try {
      database = openNodeDatabase(filePath);
    } catch {
      // biome-ignore lint/style/useErrorCause: MissingGameWorldDatabaseError takes no constructor arguments.
      throw new MissingGameWorldDatabaseError();
    }

    dbFacade = createNodeDbFacade(database, () => {
      if (!database) {
        throw new Error('Database is closed.');
      }
      return serializeDatabaseToUint8Array(database, filePath);
    });

    dbFacade.execMulti({
      sql: `
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA temp_store = MEMORY;
        PRAGMA cache_size = -20000;
        PRAGMA busy_timeout = 5000;
        PRAGMA wal_autocheckpoint = 1000;
      `,
    });

    const version = dbFacade.selectValue({
      sql: 'PRAGMA user_version;',
      schema: z.number(),
    });

    if (version === undefined) {
      throw new MissingGameWorldDatabaseError();
    }

    const currentVersion = encodeAppVersionToDatabaseUserVersion(env.VERSION);

    if (version > currentVersion) {
      throw new OutdatedAppVersionError();
    }

    if (!isSupportedDatabaseUserVersion(version, env.VERSION)) {
      throw new OutdatedDatabaseSchemaError();
    }

    if (version !== currentVersion) {
      upgradeDb(dbFacade, version);
    }

    const server = dbFacade.selectObject({
      sql: selectServerQuery,
      schema: serverDbSchema,
    });

    if (!server) {
      throw new MissingGameWorldDatabaseError();
    }

    const notificationShim = {
      start: () => {},
      postMessage: (event: unknown) => {
        port.postMessage({
          type: 'notification',
          event,
        } satisfies OpenWorkerReply);
      },
    };

    setNotificationPort(notificationShim as unknown as MessagePort);
    setShouldPostNotifications(true);

    const dataSource = createSchedulerDataSource(dbFacade);
    schedulerDataSource = dataSource;
    initScheduler(dataSource);
    scheduleNextEvent(dataSource);

    port.postMessage({
      type: 'ready',
      server: {
        ...server,
        version: env.VERSION,
      },
    } satisfies OpenWorkerReply);
  } catch (error) {
    cleanup();
    const serialized = serializeError(error);
    serialized.context = {
      ...serialized.context,
      database_server_slug: serverSlug,
      database_app_version: env.VERSION,
    };
    port.postMessage({
      type: 'init-error',
      error: serialized,
    } satisfies OpenWorkerReply);
    process.exit(0);
  }

  port.on('message', (message: OpenWorkerCommand) => {
    switch (message.type) {
      case 'wake': {
        if (schedulerDataSource) {
          try {
            scheduleNextEvent(schedulerDataSource);
          } catch (error) {
            console.error(error);
          }
        }
        break;
      }

      case 'rpc': {
        try {
          if (!dbFacade) {
            throw new Error('World database is not initialized.');
          }

          if (schedulerDataSource) {
            try {
              scheduleIfDue(schedulerDataSource);
            } catch (error) {
              console.error(error);
            }
          }

          const {
            controller,
            context,
            path,
            query,
            body: parsedBody,
            url: rawUrl,
          } = matchRoute(
            message.url,
            message.method,
            message.body,
            message.context,
          );

          const result = controller(dbFacade, {
            context,
            path,
            query,
            body: parsedBody as never,
            url: rawUrl,
          });

          if (result instanceof Uint8Array) {
            const copy = new Uint8Array(result);
            port.postMessage(
              {
                type: 'rpc-result',
                id: message.id,
                data: copy,
                binary: true,
              } satisfies OpenWorkerReply,
              [copy.buffer],
            );
          } else {
            port.postMessage({
              type: 'rpc-result',
              id: message.id,
              data: result,
            } satisfies OpenWorkerReply);
          }
        } catch (error) {
          const serialized = serializeError(error);
          port.postMessage({
            type: 'rpc-error',
            id: message.id,
            error: serialized,
          } satisfies OpenWorkerReply);
          port.postMessage({
            type: 'notification',
            event: {
              eventKey: 'event:error',
              error: serialized,
            } satisfies ControllerErrorEvent,
          } satisfies OpenWorkerReply);
        }
        break;
      }

      case 'export': {
        try {
          if (!database) {
            throw new Error('World database is not initialized.');
          }
          if (schedulerDataSource) {
            try {
              scheduleIfDue(schedulerDataSource);
            } catch (error) {
              console.error(error);
            }
          }
          exportSnapshotToFile(database, message.destPath);
          port.postMessage({
            type: 'export-done',
            id: message.id,
          } satisfies OpenWorkerReply);
        } catch (error) {
          port.postMessage({
            type: 'export-error',
            id: message.id,
            error: serializeError(error),
          } satisfies OpenWorkerReply);
        }
        break;
      }

      case 'close': {
        cleanup();
        port.postMessage({
          type: 'closed',
          id: message.id,
        } satisfies OpenWorkerReply);
        process.exit(0);
      }
    }
  });
};

if (data.mode === 'create') {
  runCreateMode(data.filePath, data.server);
} else if (data.mode === 'import') {
  runImportMode(
    data.stagedPath,
    data.worldsDir,
    data.preserveSlug,
    data.existingSlugs,
  );
} else {
  runOpenMode(data.filePath, data.serverSlug);
}
