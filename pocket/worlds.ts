import { randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { Worker } from 'node:worker_threads';

const slugPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/iu;
const sqliteSignature = Buffer.from('SQLite format 3\u0000', 'ascii');
const defaultIdleTimeoutMs = 5 * 60 * 1000;
const rpcTimeoutMs = 30_000;
const closeTimeoutMs = 10_000;
const sseKeepaliveMs = 25_000;

export type WorldServerMetadata = {
  id: string;
  version: string;
  name: string;
  slug: string;
  createdAt: number;
  seed: string;
  configuration: {
    mapSize: 100 | 200 | 300;
    speed: 1 | 2 | 3 | 5 | 10;
    culturePointsRequirementSpeed: 1 | 2 | 3 | 4 | 5;
  };
  playerConfiguration: {
    name: string;
    tribe: string;
  };
  lastOpenedAt?: number;
};

type SerializedError = {
  name: string;
  message: string;
  stack?: string;
  cause?: SerializedError | string;
  context?: Record<string, string>;
};

type WorldIndexEntry = {
  mtimeMs: number;
  server: WorldServerMetadata;
};

type WorldIndexFile = {
  worlds: Record<string, WorldIndexEntry>;
};

export type WorldManagerOptions = {
  dataDir: string;
  idleTimeoutMs?: number;
  maxFileBytes?: number;
  workerScriptPath: string;
};

type PendingRpc = {
  reject: (error: SerializedError) => void;
  resolve: (result: { binary: boolean; data: unknown }) => void;
  timeout: ReturnType<typeof setTimeout>;
};

type PendingExport = {
  reject: (error: SerializedError) => void;
  resolve: () => void;
  timeout: ReturnType<typeof setTimeout>;
};

type ActiveWorld = {
  closingPromise: Promise<void> | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
  nextRequestId: number;
  pendingExports: Map<number, PendingExport>;
  pendingRpcs: Map<number, PendingRpc>;
  readyPromise: Promise<WorldServerMetadata>;
  server: WorldServerMetadata | null;
  slug: string;
  sseSubscribers: Set<(event: unknown) => void>;
  worker: Worker;
};

const jsonHeaders = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    headers: jsonHeaders,
    status,
  });

const isValidSlug = (slug: string): boolean => slugPattern.test(slug);

const validMapSizes = new Set([100, 200, 300]);
const validSpeeds = new Set([1, 2, 3, 5, 10]);
const validCpSpeeds = new Set([1, 2, 3, 4, 5]);
const validTribes = new Set([
  'romans',
  'gauls',
  'teutons',
  'huns',
  'egyptians',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseServerPayload = (value: unknown): WorldServerMetadata | null => {
  if (!isRecord(value)) {
    return null;
  }

  const {
    id,
    version,
    name,
    slug,
    createdAt,
    seed,
    configuration,
    playerConfiguration,
  } = value;

  if (
    typeof id !== 'string' ||
    id.trim().length === 0 ||
    typeof version !== 'string' ||
    version.trim().length === 0 ||
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    typeof slug !== 'string' ||
    !isValidSlug(slug) ||
    typeof createdAt !== 'number' ||
    !Number.isFinite(createdAt) ||
    typeof seed !== 'string' ||
    seed.trim().length === 0 ||
    !isRecord(configuration) ||
    !isRecord(playerConfiguration)
  ) {
    return null;
  }

  const mapSize = configuration.mapSize;
  const speed = configuration.speed;
  const cpSpeed = configuration.culturePointsRequirementSpeed ?? 1;
  const playerName = playerConfiguration.name;
  const tribe = playerConfiguration.tribe;

  if (
    typeof mapSize !== 'number' ||
    !validMapSizes.has(mapSize) ||
    typeof speed !== 'number' ||
    !validSpeeds.has(speed) ||
    typeof cpSpeed !== 'number' ||
    !validCpSpeeds.has(cpSpeed) ||
    typeof playerName !== 'string' ||
    playerName.trim().length === 0 ||
    typeof tribe !== 'string' ||
    !validTribes.has(tribe)
  ) {
    return null;
  }

  return {
    configuration: {
      culturePointsRequirementSpeed: cpSpeed as 1 | 2 | 3 | 4 | 5,
      mapSize: mapSize as 100 | 200 | 300,
      speed: speed as 1 | 2 | 3 | 5 | 10,
    },
    createdAt,
    id: id.trim(),
    name: name.trim(),
    playerConfiguration: {
      name: playerName.trim(),
      tribe,
    },
    seed: seed.trim(),
    slug,
    version: version.trim(),
  };
};

const parseServerRow = (
  row: Record<string, unknown>,
  fallbackSlug: string,
): WorldServerMetadata | null => {
  const cpSpeed =
    typeof row.culture_points_requirement_speed === 'number'
      ? row.culture_points_requirement_speed
      : 1;

  return parseServerPayload({
    configuration: {
      culturePointsRequirementSpeed: cpSpeed,
      mapSize: row.map_size,
      speed: row.speed,
    },
    createdAt: row.created_at,
    id: row.id,
    name: row.name,
    playerConfiguration: {
      name: row.player_name,
      tribe: row.player_tribe,
    },
    seed: row.seed,
    slug: typeof row.slug === 'string' && isValidSlug(row.slug) ? row.slug : fallbackSlug,
    version: row.version,
  });
};

const readServerMetadataFromSqlite = (
  filePath: string,
  fallbackSlug: string,
): WorldServerMetadata | null => {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(filePath, { readOnly: true });
    const row = db.prepare('SELECT * FROM servers LIMIT 1;').get() as
      | Record<string, unknown>
      | undefined;

    if (!row) {
      return null;
    }

    return parseServerRow(row, fallbackSlug);
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {}
  }
};

const makeError = (name: string, message: string): SerializedError => ({
  message,
  name,
});

const statusForSerializedError = (error: SerializedError): number => {
  switch (error.name) {
    case 'MissingGameWorldDatabaseError':
      return 404;
    case 'OutdatedAppVersionError':
    case 'OutdatedDatabaseSchemaError':
      return 409;
    default:
      return 500;
  }
};

export class WorldManager {
  readonly #worldsDir: string;
  readonly #indexPath: string;
  readonly #workerScriptPath: string;
  readonly #maxFileBytes: number;
  readonly #idleTimeoutMs: number;
  readonly #activeWorlds = new Map<string, ActiveWorld>();
  #indexCache: WorldIndexFile | null = null;

  public constructor({
    dataDir,
    idleTimeoutMs = defaultIdleTimeoutMs,
    maxFileBytes = 250 * 1024 * 1024,
    workerScriptPath,
  }: WorldManagerOptions) {
    this.#worldsDir = join(dataDir, 'worlds');
    this.#indexPath = join(this.#worldsDir, 'worlds-index.json');
    this.#workerScriptPath = workerScriptPath;
    this.#maxFileBytes = maxFileBytes;
    this.#idleTimeoutMs = idleTimeoutMs;
  }

  async #ensureWorldsDir(): Promise<void> {
    await mkdir(this.#worldsDir, { recursive: true });
  }

  #worldFilePath(slug: string): string {
    return join(this.#worldsDir, `${slug}.sqlite3`);
  }

  async #loadIndex(): Promise<WorldIndexFile> {
    if (this.#indexCache) {
      return this.#indexCache;
    }

    try {
      const raw = await readFile(this.#indexPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorldIndexFile>;
      if (parsed && isRecord(parsed.worlds)) {
        this.#indexCache = {
          worlds: parsed.worlds as Record<string, WorldIndexEntry>,
        };
        return this.#indexCache;
      }
    } catch {
      // Missing or corrupt index starts empty and self-heals from .sqlite3 files.
    }

    this.#indexCache = { worlds: {} };
    return this.#indexCache;
  }

  async #saveIndex(index: WorldIndexFile): Promise<void> {
    await this.#ensureWorldsDir();
    this.#indexCache = index;
    const tempPath = `${this.#indexPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(tempPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
    await rename(tempPath, this.#indexPath);
  }

  async #upsertIndexEntry(
    server: WorldServerMetadata,
    lastOpenedAt?: number,
  ): Promise<WorldServerMetadata> {
    const index = await this.#loadIndex();
    const existing = index.worlds[server.slug];
    const resolvedLastOpenedAt =
      lastOpenedAt ?? existing?.server.lastOpenedAt ?? server.lastOpenedAt;

    const merged: WorldServerMetadata = {
      ...server,
      ...(resolvedLastOpenedAt !== undefined
        ? { lastOpenedAt: resolvedLastOpenedAt }
        : {}),
    };

    let mtimeMs = Date.now();
    try {
      mtimeMs = (await stat(this.#worldFilePath(server.slug))).mtimeMs;
    } catch {}

    index.worlds[server.slug] = {
      mtimeMs,
      server: merged,
    };

    await this.#saveIndex(index);
    return merged;
  }

  async #removeIndexEntry(slug: string): Promise<void> {
    const index = await this.#loadIndex();
    if (slug in index.worlds) {
      delete index.worlds[slug];
      await this.#saveIndex(index);
    }
  }

  public async listWorlds(): Promise<WorldServerMetadata[]> {
    await this.#ensureWorldsDir();
    const index = await this.#loadIndex();
    const entries = await readdir(this.#worldsDir, { withFileTypes: true });
    const presentSlugs = new Set<string>();
    const results: WorldServerMetadata[] = [];
    let indexChanged = false;

    for (const entry of entries) {
      if (
        !entry.isFile() ||
        entry.name.startsWith('.') ||
        !entry.name.endsWith('.sqlite3')
      ) {
        continue;
      }

      const slug = entry.name.slice(0, -'.sqlite3'.length);
      if (!isValidSlug(slug)) {
        continue;
      }

      presentSlugs.add(slug);

      const active = this.#activeWorlds.get(slug);
      const cached = index.worlds[slug];

      if (active?.server) {
        const merged: WorldServerMetadata = {
          ...active.server,
          ...(cached?.server.lastOpenedAt !== undefined
            ? { lastOpenedAt: cached.server.lastOpenedAt }
            : {}),
        };
        results.push(merged);
        continue;
      }

      const filePath = this.#worldFilePath(slug);
      let fileStat;
      try {
        fileStat = await stat(filePath);
      } catch {
        continue;
      }

      if (cached && cached.mtimeMs === fileStat.mtimeMs) {
        results.push(cached.server);
        continue;
      }

      const parsed = readServerMetadataFromSqlite(filePath, slug);
      if (!parsed) {
        continue;
      }

      const merged: WorldServerMetadata = {
        ...parsed,
        slug,
        ...(cached?.server.lastOpenedAt !== undefined
          ? { lastOpenedAt: cached.server.lastOpenedAt }
          : {}),
      };

      index.worlds[slug] = {
        mtimeMs: fileStat.mtimeMs,
        server: merged,
      };
      indexChanged = true;
      results.push(merged);
    }

    for (const slug of Object.keys(index.worlds)) {
      if (!presentSlugs.has(slug)) {
        delete index.worlds[slug];
        indexChanged = true;
      }
    }

    if (indexChanged) {
      await this.#saveIndex(index);
    }

    return results;
  }

  public async getWorld(slug: string): Promise<WorldServerMetadata | null> {
    if (!isValidSlug(slug)) {
      return null;
    }

    const worlds = await this.listWorlds();
    return worlds.find((world) => world.slug === slug) ?? null;
  }

  #scheduleIdleClose(active: ActiveWorld): void {
    if (active.idleTimer) {
      clearTimeout(active.idleTimer);
      active.idleTimer = null;
    }

    if (
      active.closingPromise ||
      active.sseSubscribers.size > 0 ||
      active.pendingRpcs.size > 0 ||
      active.pendingExports.size > 0
    ) {
      return;
    }

    active.idleTimer = setTimeout(() => {
      active.idleTimer = null;
      void this.closeWorld(active.slug);
    }, this.#idleTimeoutMs);
    active.idleTimer.unref();
  }

  async #getOrOpenActiveWorld(slug: string): Promise<ActiveWorld> {
    if (!isValidSlug(slug)) {
      throw makeError(
        'MissingGameWorldDatabaseError',
        'Invalid game world slug.',
      );
    }

    const existing = this.#activeWorlds.get(slug);
    if (existing && !existing.closingPromise) {
      await existing.readyPromise;
      return existing;
    }

    if (existing?.closingPromise) {
      await existing.closingPromise;
    }

    const filePath = this.#worldFilePath(slug);
    try {
      await stat(filePath);
    } catch {
      throw makeError(
        'MissingGameWorldDatabaseError',
        'The database for this game world could not be found on the server.',
      );
    }

    const worker = new Worker(this.#workerScriptPath, {
      workerData: {
        filePath,
        mode: 'open',
        serverSlug: slug,
      },
    });

    let resolveReady!: (server: WorldServerMetadata) => void;
    let rejectReady!: (error: SerializedError) => void;
    const readyPromise = new Promise<WorldServerMetadata>((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });

    const active: ActiveWorld = {
      closingPromise: null,
      idleTimer: null,
      nextRequestId: 1,
      pendingExports: new Map(),
      pendingRpcs: new Map(),
      readyPromise,
      server: null,
      slug,
      sseSubscribers: new Set(),
      worker,
    };

    let isReady = false;

    const failAllPending = (error: SerializedError): void => {
      if (!isReady) {
        isReady = true;
        rejectReady(error);
      }

      for (const pending of active.pendingRpcs.values()) {
        clearTimeout(pending.timeout);
        pending.reject(error);
      }
      active.pendingRpcs.clear();

      for (const pending of active.pendingExports.values()) {
        clearTimeout(pending.timeout);
        pending.reject(error);
      }
      active.pendingExports.clear();
    };

    worker.on('message', (message: Record<string, unknown>) => {
      switch (message.type) {
        case 'ready': {
          isReady = true;
          const server = message.server as WorldServerMetadata;
          active.server = server;
          resolveReady(server);
          this.#scheduleIdleClose(active);
          break;
        }
        case 'init-error': {
          const error = (message.error as SerializedError) ??
            makeError('Error', 'Unable to open game world database.');
          if (this.#activeWorlds.get(slug) === active) {
            this.#activeWorlds.delete(slug);
          }
          failAllPending(error);
          break;
        }
        case 'rpc-result': {
          const id = message.id as number;
          const pending = active.pendingRpcs.get(id);
          if (pending) {
            clearTimeout(pending.timeout);
            active.pendingRpcs.delete(id);
            pending.resolve({
              binary: Boolean(message.binary),
              data: message.data,
            });
            this.#scheduleIdleClose(active);
          }
          break;
        }
        case 'rpc-error': {
          const id = message.id as number;
          const pending = active.pendingRpcs.get(id);
          if (pending) {
            clearTimeout(pending.timeout);
            active.pendingRpcs.delete(id);
            pending.reject(
              (message.error as SerializedError) ??
                makeError('Error', 'RPC request failed.'),
            );
            this.#scheduleIdleClose(active);
          }
          break;
        }
        case 'export-done': {
          const id = message.id as number;
          const pending = active.pendingExports.get(id);
          if (pending) {
            clearTimeout(pending.timeout);
            active.pendingExports.delete(id);
            pending.resolve();
            this.#scheduleIdleClose(active);
          }
          break;
        }
        case 'export-error': {
          const id = message.id as number;
          const pending = active.pendingExports.get(id);
          if (pending) {
            clearTimeout(pending.timeout);
            active.pendingExports.delete(id);
            pending.reject(
              (message.error as SerializedError) ??
                makeError('Error', 'Export failed.'),
            );
            this.#scheduleIdleClose(active);
          }
          break;
        }
        case 'notification': {
          for (const subscriber of active.sseSubscribers) {
            try {
              subscriber(message.event);
            } catch {
              // Individual subscriber failure does not affect others.
            }
          }
          break;
        }
      }
    });

    worker.on('error', (err) => {
      if (this.#activeWorlds.get(slug) === active) {
        this.#activeWorlds.delete(slug);
      }
      failAllPending(makeError(err.name || 'Error', err.message));
    });

    worker.on('exit', (code) => {
      if (active.idleTimer) {
        clearTimeout(active.idleTimer);
        active.idleTimer = null;
      }
      if (this.#activeWorlds.get(slug) === active) {
        this.#activeWorlds.delete(slug);
      }
      if (!active.closingPromise) {
        failAllPending(
          makeError(
            'Error',
            `Game world worker exited unexpectedly (code ${code}).`,
          ),
        );
      }
    });

    this.#activeWorlds.set(slug, active);

    try {
      await readyPromise;
      return active;
    } catch (error) {
      if (this.#activeWorlds.get(slug) === active) {
        this.#activeWorlds.delete(slug);
      }
      throw error;
    }
  }

  public async openWorld(slug: string): Promise<WorldServerMetadata> {
    const active = await this.#getOrOpenActiveWorld(slug);
    const server = await active.readyPromise;
    active.worker.postMessage({ type: 'wake' });
    return this.#upsertIndexEntry(server, Date.now());
  }

  public async rpc(
    slug: string,
    payload: {
      body: unknown;
      context: { playerId: number };
      method: string;
      url: string;
    },
  ): Promise<{ binary: boolean; data: unknown }> {
    const active = await this.#getOrOpenActiveWorld(slug);
    const id = active.nextRequestId++;

    if (active.idleTimer) {
      clearTimeout(active.idleTimer);
      active.idleTimer = null;
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        active.pendingRpcs.delete(id);
        this.#scheduleIdleClose(active);
        reject(
          makeError(
            'Error',
            `World request timed out: ${payload.method} ${payload.url}`,
          ),
        );
      }, rpcTimeoutMs);
      timeout.unref();

      active.pendingRpcs.set(id, { reject, resolve, timeout });
      active.worker.postMessage({
        body: payload.body,
        context: payload.context,
        id,
        method: payload.method,
        type: 'rpc',
        url: payload.url,
      });
    });
  }

  public async subscribeEvents(
    slug: string,
    listener: (event: unknown) => void,
  ): Promise<() => void> {
    const active = await this.#getOrOpenActiveWorld(slug);
    active.sseSubscribers.add(listener);

    if (active.idleTimer) {
      clearTimeout(active.idleTimer);
      active.idleTimer = null;
    }

    active.worker.postMessage({ type: 'wake' });

    return () => {
      active.sseSubscribers.delete(listener);
      this.#scheduleIdleClose(active);
    };
  }

  public async closeWorld(slug: string): Promise<void> {
    const active = this.#activeWorlds.get(slug);
    if (!active) {
      return;
    }

    if (active.closingPromise) {
      return active.closingPromise;
    }

    if (active.idleTimer) {
      clearTimeout(active.idleTimer);
      active.idleTimer = null;
    }

    active.closingPromise = new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timeout);
        if (this.#activeWorlds.get(slug) === active) {
          this.#activeWorlds.delete(slug);
        }
        resolve();
      };

      const timeout = setTimeout(() => {
        void active.worker.terminate().finally(finish);
      }, closeTimeoutMs);
      timeout.unref();

      active.worker.once('exit', finish);
      active.worker.postMessage({
        id: active.nextRequestId++,
        type: 'close',
      });
    });

    return active.closingPromise;
  }

  public async closeAll(): Promise<void> {
    const slugs = [...this.#activeWorlds.keys()];
    await Promise.allSettled(slugs.map((slug) => this.closeWorld(slug)));
  }

  public async createWorld(
    server: WorldServerMetadata,
    onProgress?: () => void,
  ): Promise<WorldServerMetadata> {
    await this.#ensureWorldsDir();
    const existingWorlds = await this.listWorlds();
    const existingSlugs = new Set(existingWorlds.map((world) => world.slug));

    let targetServer = server;
    if (existingSlugs.has(targetServer.slug)) {
      let nextId = randomUUID();
      let nextSlug = `s-${nextId.slice(0, 4)}`;
      while (existingSlugs.has(nextSlug)) {
        nextId = randomUUID();
        nextSlug = `s-${nextId.slice(0, 4)}`;
      }
      targetServer = {
        ...targetServer,
        id: nextId,
        slug: nextSlug,
      };
    }

    const filePath = this.#worldFilePath(targetServer.slug);

    const created = await new Promise<WorldServerMetadata>((resolve, reject) => {
      const worker = new Worker(this.#workerScriptPath, {
        workerData: {
          filePath,
          mode: 'create',
          server: targetServer,
        },
      });

      let settled = false;

      worker.on('message', (message: Record<string, unknown>) => {
        if (message.type === 'progress') {
          onProgress?.();
        } else if (message.type === 'result') {
          settled = true;
          resolve(message.server as WorldServerMetadata);
        } else if (message.type === 'error') {
          settled = true;
          reject(
            (message.error as SerializedError) ??
              makeError('Error', 'Failed to create game world.'),
          );
        }
      });

      worker.on('error', (err) => {
        if (!settled) {
          settled = true;
          reject(makeError(err.name || 'Error', err.message));
        }
      });

      worker.on('exit', (code) => {
        if (!settled) {
          settled = true;
          reject(
            makeError(
              'Error',
              `World creation worker exited unexpectedly (code ${code}).`,
            ),
          );
        }
      });
    });

    return this.#upsertIndexEntry(created, Date.now());
  }

  public async importStagedWorld(
    stagedPath: string,
    options: { lastOpenedAt?: number; preserveSlug: boolean },
  ): Promise<{ alreadyExisted: boolean; server: WorldServerMetadata }> {
    await this.#ensureWorldsDir();
    const existingWorlds = await this.listWorlds();

    if (options.preserveSlug) {
      const preview = readServerMetadataFromSqlite(stagedPath, 's-0000');
      if (preview) {
        const alreadyOnServer = existingWorlds.find(
          (world) => world.id === preview.id,
        );
        if (alreadyOnServer) {
          await rm(stagedPath, { force: true });
          return { alreadyExisted: true, server: alreadyOnServer };
        }
      }
    }

    const existingSlugs = existingWorlds.map((world) => world.slug);

    const imported = await new Promise<WorldServerMetadata>(
      (resolve, reject) => {
        const worker = new Worker(this.#workerScriptPath, {
          workerData: {
            existingSlugs,
            mode: 'import',
            preserveSlug: options.preserveSlug,
            stagedPath,
            worldsDir: this.#worldsDir,
          },
        });

        let settled = false;

        worker.on('message', (message: Record<string, unknown>) => {
          if (message.type === 'result') {
            settled = true;
            resolve(message.server as WorldServerMetadata);
          } else if (message.type === 'error') {
            settled = true;
            reject(
              (message.error as SerializedError) ??
                makeError(
                  'Error',
                  'Failed to import game world database. The file may be corrupted or incompatible.',
                ),
            );
          }
        });

        worker.on('error', (err) => {
          if (!settled) {
            settled = true;
            reject(makeError(err.name || 'Error', err.message));
          }
        });

        worker.on('exit', (code) => {
          if (!settled) {
            settled = true;
            reject(
              makeError(
                'Error',
                `World import worker exited unexpectedly (code ${code}).`,
              ),
            );
          }
        });
      },
    );

    const saved = await this.#upsertIndexEntry(imported, options.lastOpenedAt);
    return { alreadyExisted: false, server: saved };
  }

  public async exportWorldSnapshot(slug: string): Promise<{
    cleanup: () => Promise<void>;
    filename: string;
    size: number;
    tempPath: string;
  }> {
    if (!isValidSlug(slug)) {
      throw makeError(
        'MissingGameWorldDatabaseError',
        'Invalid game world slug.',
      );
    }

    const filePath = this.#worldFilePath(slug);
    try {
      await stat(filePath);
    } catch {
      throw makeError(
        'MissingGameWorldDatabaseError',
        'Game world not found.',
      );
    }

    await this.#ensureWorldsDir();
    const tempPath = join(
      this.#worldsDir,
      `.export-${slug}-${process.pid}-${randomBytes(4).toString('hex')}.sqlite3`,
    );

    const active = this.#activeWorlds.get(slug);
    if (active && !active.closingPromise) {
      await active.readyPromise;
      const id = active.nextRequestId++;
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          active.pendingExports.delete(id);
          reject(makeError('Error', 'Export timed out.'));
        }, rpcTimeoutMs);
        timeout.unref();

        active.pendingExports.set(id, { reject, resolve, timeout });
        active.worker.postMessage({
          destPath: tempPath,
          id,
          type: 'export',
        });
      });
    } else {
      let db: DatabaseSync | null = null;
      try {
        db = new DatabaseSync(filePath);
        db.prepare('VACUUM INTO $dest').run({ $dest: tempPath });
      } finally {
        try {
          db?.close();
        } catch {}
      }
    }

    const fileStat = await stat(tempPath);
    return {
      cleanup: () => rm(tempPath, { force: true }),
      filename: `${slug}.sqlite3`,
      size: fileStat.size,
      tempPath,
    };
  }

  public async duplicateWorld(slug: string): Promise<WorldServerMetadata> {
    const snapshot = await this.exportWorldSnapshot(slug);
    try {
      const { server } = await this.importStagedWorld(snapshot.tempPath, {
        preserveSlug: false,
      });
      return server;
    } catch (error) {
      await snapshot.cleanup();
      throw error;
    }
  }

  public async deleteWorld(slug: string): Promise<boolean> {
    if (!isValidSlug(slug)) {
      return false;
    }

    await this.closeWorld(slug);

    const filePath = this.#worldFilePath(slug);
    let existed = false;
    try {
      await stat(filePath);
      existed = true;
    } catch {}

    await Promise.all([
      rm(filePath, { force: true }),
      rm(`${filePath}-wal`, { force: true }),
      rm(`${filePath}-shm`, { force: true }),
    ]);
    await this.#removeIndexEntry(slug);

    return existed;
  }

  async #streamUploadToTempFile(
    request: Request,
  ): Promise<{ path: string } | { errorResponse: Response }> {
    const contentLength = Number(request.headers.get('content-length'));
    if (
      Number.isFinite(contentLength) &&
      contentLength > this.#maxFileBytes
    ) {
      return {
        errorResponse: jsonResponse(
          { error: 'The world file exceeds the maximum allowed size.' },
          413,
        ),
      };
    }

    if (!request.body) {
      return {
        errorResponse: jsonResponse({ error: 'Upload body is required.' }, 400),
      };
    }

    await this.#ensureWorldsDir();
    const stagedPath = join(
      this.#worldsDir,
      `.import-${process.pid}-${randomBytes(6).toString('hex')}.sqlite3`,
    );

    const writer = createWriteStream(stagedPath);
    const reader = request.body.getReader();
    let totalBytes = 0;
    const headerChunks: Buffer[] = [];
    let headerBytes = 0;

    const abortAndCleanup = async () => {
      try {
        await reader.cancel();
      } catch {}
      writer.destroy();
      await rm(stagedPath, { force: true });
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        totalBytes += value.byteLength;
        if (totalBytes > this.#maxFileBytes) {
          await abortAndCleanup();
          return {
            errorResponse: jsonResponse(
              { error: 'The world file exceeds the maximum allowed size.' },
              413,
            ),
          };
        }

        const buf = Buffer.from(
          value.buffer,
          value.byteOffset,
          value.byteLength,
        );

        if (headerBytes < sqliteSignature.length) {
          const needed = sqliteSignature.length - headerBytes;
          headerChunks.push(buf.subarray(0, needed));
          headerBytes += Math.min(needed, buf.length);
        }

        if (!writer.write(buf)) {
          await new Promise<void>((resolve, reject) => {
            writer.once('drain', resolve);
            writer.once('error', reject);
          });
        }
      }

      await new Promise<void>((resolve, reject) => {
        writer.once('error', reject);
        writer.end(() => resolve());
      });
    } catch {
      await abortAndCleanup();
      return {
        errorResponse: jsonResponse(
          { error: 'Failed to receive uploaded game world.' },
          500,
        ),
      };
    } finally {
      reader.releaseLock();
    }

    const header = Buffer.concat(headerChunks);
    if (
      totalBytes < sqliteSignature.length ||
      !header.subarray(0, sqliteSignature.length).equals(sqliteSignature)
    ) {
      await rm(stagedPath, { force: true });
      return {
        errorResponse: jsonResponse(
          { error: 'The uploaded file is not a valid SQLite 3 database.' },
          415,
        ),
      };
    }

    return { path: stagedPath };
  }

  public async handleRequest(request: Request, url: URL): Promise<Response> {
    const { pathname } = url;
    const method = request.method.toUpperCase();

    // GET /api/worlds
    if (pathname === '/api/worlds' && method === 'GET') {
      const worlds = await this.listWorlds();
      return jsonResponse({ worlds });
    }

    // POST /api/worlds — create a new world, streaming NDJSON progress events
    if (pathname === '/api/worlds' && method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Request body must be JSON.' }, 400);
      }

      const server = parseServerPayload(body);
      if (!server) {
        return jsonResponse({ error: 'Invalid game world configuration.' }, 400);
      }

      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        start: (controller) => {
          const sendLine = (payload: unknown) => {
            controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
          };

          void this.createWorld(server, () => {
            sendLine({ type: 'progress' });
          })
            .then((created) => {
              sendLine({ server: created, type: 'result' });
              controller.close();
            })
            .catch((error: unknown) => {
              const serialized =
                isRecord(error) && typeof error.message === 'string'
                  ? error
                  : makeError(
                      'Error',
                      error instanceof Error
                        ? error.message
                        : 'Failed to create game world.',
                    );
              sendLine({ error: serialized, type: 'error' });
              controller.close();
            });
        },
      });

      return new Response(stream, {
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        },
        status: 200,
      });
    }

    // POST /api/worlds/import — import raw .sqlite3 file
    if (pathname === '/api/worlds/import' && method === 'POST') {
      const uploadResult = await this.#streamUploadToTempFile(request);
      if ('errorResponse' in uploadResult) {
        return uploadResult.errorResponse;
      }

      const preserveSlug = url.searchParams.get('preserveSlug') === '1';
      const rawLastOpenedAt = Number(url.searchParams.get('lastOpenedAt'));
      const lastOpenedAt =
        Number.isSafeInteger(rawLastOpenedAt) && rawLastOpenedAt > 0
          ? rawLastOpenedAt
          : undefined;

      try {
        const result = await this.importStagedWorld(uploadResult.path, {
          lastOpenedAt,
          preserveSlug,
        });
        return jsonResponse(result, result.alreadyExisted ? 200 : 201);
      } catch (error) {
        const message =
          isRecord(error) && typeof error.message === 'string'
            ? error.message
            : 'Failed to import game world database.';
        return jsonResponse({ error: message }, 422);
      }
    }

    // Routes with :slug
    const slugMatch = /^\/api\/worlds\/([^/]+)(?:\/(open|rpc|events|export|duplicate))?$/u.exec(
      pathname,
    );
    if (!slugMatch) {
      return jsonResponse({ error: 'Not found.' }, 404);
    }

    const slug = decodeURIComponent(slugMatch[1]);
    const action = slugMatch[2];

    if (!isValidSlug(slug)) {
      return jsonResponse({ error: 'Invalid game world slug.' }, 400);
    }

    // GET /api/worlds/:slug
    if (!action && method === 'GET') {
      const world = await this.getWorld(slug);
      if (!world) {
        return jsonResponse({ error: 'Game world not found.', exists: false }, 404);
      }
      return jsonResponse({ exists: true, world });
    }

    // DELETE /api/worlds/:slug
    if (!action && method === 'DELETE') {
      const deleted = await this.deleteWorld(slug);
      return jsonResponse({ deleted, ok: true });
    }

    // POST /api/worlds/:slug/open
    if (action === 'open' && method === 'POST') {
      try {
        const server = await this.openWorld(slug);
        return jsonResponse({ server });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError(
                'Error',
                error instanceof Error ? error.message : 'Unable to open world.',
              );
        return jsonResponse(
          { error: serialized },
          statusForSerializedError(serialized),
        );
      }
    }

    // POST /api/worlds/:slug/rpc
    if (action === 'rpc' && method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Request body must be JSON.' }, 400);
      }

      if (
        !isRecord(body) ||
        typeof body.url !== 'string' ||
        typeof body.method !== 'string' ||
        !isRecord(body.context) ||
        typeof body.context.playerId !== 'number'
      ) {
        return jsonResponse({ error: 'Invalid RPC request payload.' }, 400);
      }

      try {
        const result = await this.rpc(slug, {
          body: body.body ?? null,
          context: { playerId: body.context.playerId },
          method: body.method,
          url: body.url,
        });

        if (result.binary && result.data instanceof Uint8Array) {
          return new Response(result.data, {
            headers: {
              'Cache-Control': 'no-store',
              'Content-Type': 'application/octet-stream',
              'X-Content-Type-Options': 'nosniff',
            },
            status: 200,
          });
        }

        return jsonResponse({ data: result.data });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError(
                'Error',
                error instanceof Error ? error.message : 'RPC error.',
              );
        return jsonResponse(
          {
            error: serialized,
            eventKey: 'event:error',
          },
          statusForSerializedError(serialized),
        );
      }
    }

    // GET /api/worlds/:slug/events (SSE)
    if (action === 'events' && method === 'GET') {
      const encoder = new TextEncoder();
      let unsubscribe: (() => void) | null = null;
      let keepaliveTimer: ReturnType<typeof setInterval> | null = null;

      try {
        // Ensure world is open before establishing SSE stream so errors return JSON status.
        await this.#getOrOpenActiveWorld(slug);
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError('Error', 'Unable to open world event stream.');
        return jsonResponse(
          { error: serialized },
          statusForSerializedError(serialized),
        );
      }

      const stream = new ReadableStream<Uint8Array>({
        start: async (controller) => {
          const closeStream = () => {
            if (keepaliveTimer) {
              clearInterval(keepaliveTimer);
              keepaliveTimer = null;
            }
            if (unsubscribe) {
              unsubscribe();
              unsubscribe = null;
            }
            try {
              controller.close();
            } catch {}
          };

          const send = (chunk: string) => {
            try {
              controller.enqueue(encoder.encode(chunk));
            } catch {
              closeStream();
            }
          };

          try {
            unsubscribe = await this.subscribeEvents(slug, (event) => {
              send(`data: ${JSON.stringify(event)}\n\n`);
            });
          } catch {
            closeStream();
            return;
          }

          send(': connected\n\n');

          keepaliveTimer = setInterval(() => {
            send(': keepalive\n\n');
          }, sseKeepaliveMs);
          keepaliveTimer.unref();

          request.signal.addEventListener('abort', closeStream, { once: true });
        },
        cancel: () => {
          if (keepaliveTimer) {
            clearInterval(keepaliveTimer);
            keepaliveTimer = null;
          }
          if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
          }
        },
      });

      return new Response(stream, {
        headers: {
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'Content-Type': 'text/event-stream; charset=utf-8',
          'X-Accel-Buffering': 'no',
          'X-Content-Type-Options': 'nosniff',
        },
        status: 200,
      });
    }

    // GET /api/worlds/:slug/export
    if (action === 'export' && method === 'GET') {
      try {
        const snapshot = await this.exportWorldSnapshot(slug);
        const fileStream = createReadStream(snapshot.tempPath);
        let cleaned = false;
        const cleanupOnce = () => {
          if (cleaned) {
            return;
          }
          cleaned = true;
          void snapshot.cleanup();
        };

        fileStream.once('close', cleanupOnce);
        fileStream.once('error', cleanupOnce);

        return new Response(Readable.toWeb(fileStream) as ReadableStream, {
          headers: {
            'Cache-Control': 'no-store',
            'Content-Disposition': `attachment; filename="${snapshot.filename}"`,
            'Content-Length': String(snapshot.size),
            'Content-Type': 'application/vnd.sqlite3',
            'X-Content-Type-Options': 'nosniff',
            'X-World-Size': String(snapshot.size),
          },
          status: 200,
        });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError('Error', 'Unable to export game world.');
        return jsonResponse(
          { error: serialized.message },
          statusForSerializedError(serialized),
        );
      }
    }

    // POST /api/worlds/:slug/duplicate
    if (action === 'duplicate' && method === 'POST') {
      try {
        const server = await this.duplicateWorld(slug);
        return jsonResponse({ server }, 201);
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError('Error', 'Unable to duplicate game world.');
        return jsonResponse(
          { error: serialized.message },
          statusForSerializedError(serialized),
        );
      }
    }

    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }
}
