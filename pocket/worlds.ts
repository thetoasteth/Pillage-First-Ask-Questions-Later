import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream } from 'node:fs';
import {
  copyFile,
  mkdir,
  open,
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
import {
  createBrotliCompress,
  createGunzip,
  createGzip,
  constants as zlibConstants,
} from 'node:zlib';
import { negotiateEncoding } from './compression.ts';

const slugPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/iu;
const sqliteSignature = Buffer.from('SQLite format 3\u0000', 'ascii');
const defaultIdleTimeoutMs = 5 * 60 * 1000;
const defaultLeaseTimeoutMs = 10 * 60 * 1000;
const defaultHandoffTimeoutMs = 2_500;
const defaultMaxSnapshotBackups = 5;
const backupPattern = /^v-(\d+)-(\d+)\.sqlite3$/u;
const rpcTimeoutMs = 30_000;
const closeTimeoutMs = 10_000;
const sseKeepaliveMs = 25_000;

export type LeaseMode = 'local' | 'server';

export type PublicWorldLease = {
  acquiredAt: number;
  deviceId: string;
  deviceName: string;
  expiresAt: number;
  lastSyncedAt?: number;
  mode?: LeaseMode;
};

export type LeaseChangeEvent = {
  lease: PublicWorldLease | null;
  leaseId: string | null;
  ownerDeviceName: string | null;
  ownerLeaseId: string | null;
  serverTime: number;
  type: 'lease-changed';
  version: number;
};

export type HandoffRequestEvent = {
  leaseId: string;
  requestedByDeviceId: string;
  requestedByDeviceName: string;
  serverTime: number;
  type: 'handoff-requested';
};

export type LeaseStreamEvent = LeaseChangeEvent | HandoffRequestEvent;

type StoredWorldLease = PublicWorldLease & {
  leaseId: string;
};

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
  lease?: PublicWorldLease;
  syncVersion?: number;
  savedAt?: number;
  lastUploadId?: string;
};

type SerializedError = {
  name: string;
  message: string;
  stack?: string;
  cause?: SerializedError | string;
  context?: Record<string, string>;
};

type WorldIndexEntry = {
  lease?: StoredWorldLease;
  mtimeMs: number;
  server: WorldServerMetadata;
  version?: number;
};

type WorldIndexFile = {
  worlds: Record<string, WorldIndexEntry>;
};

export type WorldManagerOptions = {
  dataDir: string;
  handoffTimeoutMs?: number;
  idleTimeoutMs?: number;
  leaseTimeoutMs?: number;
  maxFileBytes?: number;
  maxSnapshotBackups?: number;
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
    slug:
      typeof row.slug === 'string' && isValidSlug(row.slug)
        ? row.slug
        : fallbackSlug,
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

export type WorldVillage = {
  buildingFields: { buildingId: string; id: number; level: number }[];
  id: number;
  name: string;
};

/** Reads the village that a world opens on, without starting its engine. */
const readVillageFromSqlite = (filePath: string): WorldVillage | null => {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(filePath, { readOnly: true });
    const village = db
      .prepare("SELECT id, name FROM villages WHERE slug = 'v-1' LIMIT 1;")
      .get() as { id: number; name: string } | undefined;
    if (!village) {
      return null;
    }

    const buildingFields = db
      .prepare(`
        SELECT bf.field_id AS id, bi.building AS buildingId, bf.level AS level
        FROM building_fields bf
          JOIN building_ids bi ON bi.id = bf.building_id
        WHERE bf.village_id = ?
        ORDER BY bf.field_id;
      `)
      .all(village.id) as WorldVillage['buildingFields'];

    return { buildingFields, id: village.id, name: village.name };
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
    case 'WorldCheckedOutError':
      return 423;
    default:
      return 500;
  }
};

const validateSqliteSnapshot = (
  filePath: string,
  expectedSlug: string,
): WorldServerMetadata | null => {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(filePath, { readOnly: true });
    const check = db.prepare('PRAGMA quick_check(1);').get() as
      | Record<string, unknown>
      | undefined;
    const checkValue = check ? Object.values(check)[0] : undefined;
    if (checkValue !== 'ok') {
      return null;
    }

    const row = db.prepare('SELECT * FROM servers LIMIT 1;').get() as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      return null;
    }

    if (row.slug !== expectedSlug) {
      return null;
    }
    const parsed = parseServerRow(row, expectedSlug);
    if (!parsed) {
      return null;
    }

    return {
      ...parsed,
      slug: expectedSlug,
    };
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {}
  }
};

export class WorldManager {
  readonly #worldsDir: string;
  readonly #backupsDir: string;
  readonly #indexPath: string;
  readonly #workerScriptPath: string;
  readonly #maxFileBytes: number;
  readonly #handoffTimeoutMs: number;
  readonly #idleTimeoutMs: number;
  readonly #leaseTimeoutMs: number;
  readonly #maxSnapshotBackups: number;
  readonly #activeWorlds = new Map<string, ActiveWorld>();
  readonly #activeStreams = new Set<() => void>();
  readonly #leaseSubscribers = new Map<
    string,
    Set<(event: LeaseStreamEvent) => void>
  >();
  readonly #handoffWaiters = new Map<string, Set<() => void>>();
  #loadingIndex?: Promise<WorldIndexFile>;
  readonly #operations = new Map<string, Promise<void>>();

  // Hold the queue through worker shutdown, file replacement, index commit and
  // lease notification. Unrelated worlds can continue to run independently.
  #serialized<Args extends unknown[], Result>(
    operation: (slug: string, ...args: Args) => Promise<Result>,
  ) {
    return async (slug: string, ...args: Args): Promise<Result> => {
      const previous = this.#operations.get(slug) ?? Promise.resolve();
      const result = previous.then(() => operation.call(this, slug, ...args));
      const tail = result.then(
        () => {},
        () => {},
      );
      this.#operations.set(slug, tail);
      try {
        return await result;
      } finally {
        if (this.#operations.get(slug) === tail) {
          this.#operations.delete(slug);
        }
      }
    };
  }

  #indexWriteChain: Promise<void> = Promise.resolve();

  public constructor({
    dataDir,
    handoffTimeoutMs = defaultHandoffTimeoutMs,
    idleTimeoutMs = defaultIdleTimeoutMs,
    leaseTimeoutMs = defaultLeaseTimeoutMs,
    maxFileBytes = 250 * 1024 * 1024,
    maxSnapshotBackups = defaultMaxSnapshotBackups,
    workerScriptPath,
  }: WorldManagerOptions) {
    this.#worldsDir = join(dataDir, 'worlds');
    this.#backupsDir = join(this.#worldsDir, '.backups');
    this.#indexPath = join(this.#worldsDir, 'worlds-index.json');
    this.#workerScriptPath = workerScriptPath;
    this.#maxFileBytes = maxFileBytes;
    this.#handoffTimeoutMs = handoffTimeoutMs;
    this.#idleTimeoutMs = idleTimeoutMs;
    this.#leaseTimeoutMs = leaseTimeoutMs;
    this.#maxSnapshotBackups = maxSnapshotBackups;
  }

  #getActiveLease(
    entry?: WorldIndexEntry,
    now = Date.now(),
  ): StoredWorldLease | null {
    if (!entry?.lease || entry.lease.expiresAt <= now) {
      return null;
    }
    return entry.lease;
  }

  #toPublicLease(
    lease?: StoredWorldLease | null,
    now = Date.now(),
  ): PublicWorldLease | undefined {
    if (!lease || lease.expiresAt <= now) {
      return undefined;
    }
    return {
      acquiredAt: lease.acquiredAt,
      deviceId: lease.deviceId,
      deviceName: lease.deviceName,
      expiresAt: lease.expiresAt,
      ...(lease.lastSyncedAt !== undefined
        ? { lastSyncedAt: lease.lastSyncedAt }
        : {}),
      ...(lease.mode ? { mode: lease.mode } : {}),
    };
  }

  #buildLeaseChangeEvent(
    entry?: WorldIndexEntry,
    now = Date.now(),
  ): LeaseChangeEvent {
    const activeLease = this.#getActiveLease(entry, now);
    return {
      lease: this.#toPublicLease(activeLease, now) ?? null,
      leaseId: activeLease?.leaseId ?? null,
      ownerDeviceName: entry?.lease?.deviceName ?? null,
      ownerLeaseId: entry?.lease?.leaseId ?? null,
      serverTime: now,
      type: 'lease-changed',
      version: entry?.version ?? 1,
    };
  }

  #broadcastLeaseEvent(slug: string, event: LeaseStreamEvent): void {
    const subscribers = this.#leaseSubscribers.get(slug);
    if (!subscribers || subscribers.size === 0) {
      return;
    }
    for (const listener of subscribers) {
      try {
        listener(event);
      } catch {
        // Individual subscriber failure does not affect others.
      }
    }
  }

  #notifyLeaseChange(slug: string, entry?: WorldIndexEntry): void {
    const subscribers = this.#leaseSubscribers.get(slug);
    if (!subscribers || subscribers.size === 0) {
      return;
    }
    this.#broadcastLeaseEvent(slug, this.#buildLeaseChangeEvent(entry));
  }

  #resolveHandoffWaiters(leaseId?: string | null): void {
    if (!leaseId) {
      return;
    }
    const waiters = this.#handoffWaiters.get(leaseId);
    if (!waiters) {
      return;
    }
    this.#handoffWaiters.delete(leaseId);
    for (const resolve of waiters) {
      resolve();
    }
  }

  readonly #peekActiveLease = this.#serialized(async (slug: string) => {
    const entry = await this.#ensureIndexEntry(slug);
    if (!entry) {
      return null;
    }
    return this.#getActiveLease(entry);
  });

  async #requestHandoffAndWait(
    slug: string,
    options: { deviceId: string; deviceName: string },
  ): Promise<{ previousDeviceName?: string }> {
    const activeLease = await this.#peekActiveLease(slug);
    if (!activeLease || activeLease.deviceId === options.deviceId) {
      return {};
    }

    const previousDeviceName = activeLease.deviceName;
    if (activeLease.mode !== 'local') {
      return { previousDeviceName };
    }

    const subscribers = this.#leaseSubscribers.get(slug);
    if (!subscribers || subscribers.size === 0 || this.#handoffTimeoutMs <= 0) {
      return { previousDeviceName };
    }

    const targetLeaseId = activeLease.leaseId;
    let resolveWait!: () => void;
    const waitPromise = new Promise<void>((resolve) => {
      resolveWait = resolve;
    });

    let waiters = this.#handoffWaiters.get(targetLeaseId);
    if (!waiters) {
      waiters = new Set();
      this.#handoffWaiters.set(targetLeaseId, waiters);
    }
    waiters.add(resolveWait);

    this.#broadcastLeaseEvent(slug, {
      leaseId: targetLeaseId,
      requestedByDeviceId: options.deviceId,
      requestedByDeviceName: options.deviceName.slice(0, 80) || 'Browser',
      serverTime: Date.now(),
      type: 'handoff-requested',
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        waitPromise,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, this.#handoffTimeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
      const currentWaiters = this.#handoffWaiters.get(targetLeaseId);
      currentWaiters?.delete(resolveWait);
      if (currentWaiters && currentWaiters.size === 0) {
        this.#handoffWaiters.delete(targetLeaseId);
      }
    }

    return { previousDeviceName };
  }

  #attachSyncMetadata(
    server: WorldServerMetadata,
    entry?: WorldIndexEntry,
  ): WorldServerMetadata {
    const { lease: _oldLease, syncVersion: _oldVersion, ...base } = server;
    const lease = this.#toPublicLease(entry?.lease);
    return {
      ...base,
      syncVersion: entry?.version ?? 1,
      savedAt: entry?.server.savedAt ?? entry?.mtimeMs,
      ...(lease ? { lease } : {}),
    };
  }

  async #backupWorldBeforeSwap(slug: string, version: number): Promise<void> {
    if (this.#maxSnapshotBackups <= 0) {
      return;
    }

    const sourcePath = this.#worldFilePath(slug);
    try {
      await stat(sourcePath);
    } catch {
      return;
    }

    const worldBackupDir = join(this.#backupsDir, slug);
    await mkdir(worldBackupDir, { recursive: true });
    const backupName = `v-${String(version).padStart(6, '0')}-${Date.now()}.sqlite3`;
    await copyFile(sourcePath, join(worldBackupDir, backupName));

    try {
      const files = (await readdir(worldBackupDir))
        .filter((name) => name.endsWith('.sqlite3'))
        .sort();
      const excess = files.length - this.#maxSnapshotBackups;
      for (let i = 0; i < excess; i += 1) {
        const target = files[i];
        if (target) {
          await rm(join(worldBackupDir, target), { force: true });
        }
      }
    } catch {
      // Best-effort pruning.
    }
  }

  async #ensureWorldsDir(): Promise<void> {
    await mkdir(this.#worldsDir, { recursive: true });
  }

  #worldFilePath(slug: string): string {
    return join(this.#worldsDir, `${slug}.sqlite3`);
  }

  async #loadIndex(): Promise<WorldIndexFile> {
    this.#loadingIndex ??= this.#readIndex();
    return this.#loadingIndex;
  }

  async #readIndex(): Promise<WorldIndexFile> {
    try {
      const raw = await readFile(this.#indexPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorldIndexFile>;
      if (parsed && isRecord(parsed.worlds)) {
        return { worlds: parsed.worlds as Record<string, WorldIndexEntry> };
      }
    } catch {
      // Missing or corrupt index starts empty and self-heals from .sqlite3 files.
    }

    return { worlds: {} };
  }

  async #saveIndex(index: WorldIndexFile): Promise<void> {
    const serialized = `${JSON.stringify(index, null, 2)}\n`;
    const run = async () => {
      await this.#ensureWorldsDir();
      const tempPath = `${this.#indexPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
      await writeFile(tempPath, serialized, 'utf8');
      await rename(tempPath, this.#indexPath);
    };
    const next = this.#indexWriteChain.then(run, run);
    this.#indexWriteChain = next.catch(() => {});
    return next;
  }

  async #upsertIndexEntry(
    server: WorldServerMetadata,
    lastOpenedAt?: number,
  ): Promise<WorldServerMetadata> {
    const index = await this.#loadIndex();
    const existing = index.worlds[server.slug];
    const resolvedLastOpenedAt =
      lastOpenedAt ?? existing?.server.lastOpenedAt ?? server.lastOpenedAt;

    const {
      lease: _ignoredLease,
      syncVersion: _ignoredVersion,
      ...cleanServer
    } = server;
    const merged: WorldServerMetadata = {
      ...cleanServer,
      ...(resolvedLastOpenedAt !== undefined
        ? { lastOpenedAt: resolvedLastOpenedAt }
        : {}),
    };

    let mtimeMs = Date.now();
    try {
      mtimeMs = (await stat(this.#worldFilePath(server.slug))).mtimeMs;
    } catch {}

    const updatedEntry: WorldIndexEntry = {
      ...(existing?.lease ? { lease: existing.lease } : {}),
      mtimeMs,
      server: merged,
      version: existing?.version ?? 1,
    };

    index.worlds[server.slug] = updatedEntry;

    await this.#saveIndex(index);
    return this.#attachSyncMetadata(merged, updatedEntry);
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
        results.push(this.#attachSyncMetadata(merged, cached));
        continue;
      }

      const filePath = this.#worldFilePath(slug);
      let fileStat: Awaited<ReturnType<typeof stat>>;
      try {
        fileStat = await stat(filePath);
      } catch {
        continue;
      }

      if (cached && cached.mtimeMs === fileStat.mtimeMs) {
        results.push(this.#attachSyncMetadata(cached.server, cached));
        continue;
      }

      // A concurrent save may have replaced this entry during stat().
      if (index.worlds[slug] !== cached) {
        const latest = index.worlds[slug];
        if (latest) {
          results.push(this.#attachSyncMetadata(latest.server, latest));
        }
        continue;
      }
      if (this.#operations.has(slug)) {
        const world = await this.getWorld(slug);
        if (world) {
          results.push(world);
        }
        continue;
      }
      const parsed = readServerMetadataFromSqlite(filePath, slug);
      if (!parsed) {
        continue;
      }

      const merged: WorldServerMetadata = {
        ...parsed,
        slug,
        ...(cached?.server.savedAt ? { savedAt: cached.server.savedAt } : {}),
        ...(cached?.server.lastOpenedAt !== undefined
          ? { lastOpenedAt: cached.server.lastOpenedAt }
          : {}),
      };

      const updatedEntry: WorldIndexEntry = {
        ...(cached?.lease ? { lease: cached.lease } : {}),
        mtimeMs: fileStat.mtimeMs,
        server: merged,
        version: cached?.version ?? 1,
      };
      index.worlds[slug] = updatedEntry;
      indexChanged = true;
      results.push(this.#attachSyncMetadata(merged, updatedEntry));
    }

    for (const slug of Object.keys(index.worlds)) {
      if (
        !presentSlugs.has(slug) &&
        !this.#operations.has(slug) &&
        !(await stat(this.#worldFilePath(slug)).catch(() => null))
      ) {
        delete index.worlds[slug];
        indexChanged = true;
      }
    }

    if (indexChanged) {
      await this.#saveIndex(index);
    }

    return results;
  }

  public readonly getWorld = this.#serialized(this.#getWorld);

  // Queued with other operations so it never reads a file mid-replacement.
  public readonly getWorldVillage = this.#serialized(async (slug: string) =>
    readVillageFromSqlite(this.#worldFilePath(slug)),
  );

  async #getWorld(slug: string): Promise<WorldServerMetadata | null> {
    if (!isValidSlug(slug)) {
      return null;
    }

    const entry = await this.#ensureIndexEntry(slug);
    if (!entry) {
      return null;
    }

    const active = this.#activeWorlds.get(slug);
    if (active?.server) {
      const merged: WorldServerMetadata = {
        ...active.server,
        ...(entry.server.lastOpenedAt !== undefined
          ? { lastOpenedAt: entry.server.lastOpenedAt }
          : {}),
      };
      return this.#attachSyncMetadata(merged, entry);
    }

    return this.#attachSyncMetadata(entry.server, entry);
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

    if (existing && existing.closingPromise !== null) {
      await existing.closingPromise;
    }

    const filePath = this.#worldFilePath(slug);
    if (!(await stat(filePath).catch(() => null))) {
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
          const error =
            (message.error as SerializedError) ??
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
          if (
            isRecord(message.event) &&
            message.event.eventKey === 'event:success'
          ) {
            void this.#bumpVersionOnServerWrite(slug).catch(() => {});
          }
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

  async #ensureIndexEntry(slug: string): Promise<WorldIndexEntry | null> {
    if (!isValidSlug(slug)) {
      return null;
    }

    const filePath = this.#worldFilePath(slug);
    let fileStat: Awaited<ReturnType<typeof stat>>;
    try {
      fileStat = await stat(filePath);
    } catch {
      return null;
    }

    const index = await this.#loadIndex();
    const existing = index.worlds[slug];
    if (existing) {
      return existing;
    }

    const parsed = readServerMetadataFromSqlite(filePath, slug);
    if (!parsed) {
      return null;
    }

    const entry: WorldIndexEntry = {
      mtimeMs: fileStat.mtimeMs,
      server: { ...parsed, slug },
      version: 1,
    };
    index.worlds[slug] = entry;
    await this.#saveIndex(index);
    return entry;
  }

  async #assertLeaseAllowsServerAccess(
    slug: string,
    options: { force?: boolean; leaseId?: string } = {},
  ): Promise<void> {
    const index = await this.#loadIndex();
    const entry = index.worlds[slug];
    if (!entry) {
      return;
    }

    const now = Date.now();
    const activeLease = this.#getActiveLease(entry, now);

    if (activeLease) {
      if (
        options.leaseId &&
        activeLease.mode === 'server' &&
        activeLease.leaseId === options.leaseId
      ) {
        if (activeLease.expiresAt - now < this.#leaseTimeoutMs / 2) {
          activeLease.expiresAt = now + this.#leaseTimeoutMs;
          await this.#saveIndex(index);
        }
        return;
      }

      if (options.force) {
        delete entry.lease;
        await this.#saveIndex(index);
        this.#notifyLeaseChange(slug, entry);
        return;
      }

      throw {
        code: 'WORLD_CHECKED_OUT',
        lease: this.#toPublicLease(activeLease, now),
        message: `This game world is currently open on ${activeLease.deviceName}.`,
        name: 'WorldCheckedOutError',
        version: entry.version ?? 1,
      };
    }

    // No active lease currently. If the caller sent a server-mode leaseId,
    // allow renewing if it was still the most recent lease (expired while idle)
    // and nobody else took over or checked in; otherwise reject as displaced.
    if (options.leaseId) {
      if (
        entry.lease &&
        entry.lease.mode === 'server' &&
        entry.lease.leaseId === options.leaseId
      ) {
        entry.lease.expiresAt = now + this.#leaseTimeoutMs;
        await this.#saveIndex(index);
        return;
      }

      throw {
        code: 'LEASE_LOST',
        message: 'World session is no longer active on this device.',
        name: 'WorldCheckedOutError',
        version: entry.version ?? 1,
      };
    }

    if (entry.lease) {
      delete entry.lease;
      await this.#saveIndex(index);
      this.#notifyLeaseChange(slug, entry);
    }
  }

  async #bumpVersionOnServerWrite(slug: string): Promise<void> {
    const index = await this.#loadIndex();
    const entry = index.worlds[slug];
    if (!entry) {
      return;
    }
    entry.version = (entry.version ?? 1) + 1;
    delete entry.server.lastUploadId;
    entry.server.savedAt = Date.now();
    if (entry.lease) {
      entry.lease.lastSyncedAt = entry.server.savedAt;
    }
    await this.#saveIndex(index);
  }

  readonly #serializedOpenWorld = this.#serialized(this.#openWorld);

  public async openWorld(
    slug: string,
    options: {
      deviceId?: string;
      deviceName?: string;
      force?: boolean;
      handoff?: boolean;
    } = {},
  ): Promise<{
    handedOffFrom?: string;
    lease?: PublicWorldLease;
    leaseId?: string;
    server: WorldServerMetadata;
    serverTime: number;
    version: number;
  }> {
    let previousDeviceName: string | undefined;
    if (options.handoff && !options.force && options.deviceId) {
      const handoff = await this.#requestHandoffAndWait(slug, {
        deviceId: options.deviceId,
        deviceName: options.deviceName ?? 'Browser',
      });
      previousDeviceName = handoff.previousDeviceName;
    }
    const result = await this.#serializedOpenWorld(slug, {
      ...options,
      force: options.force === true || options.handoff === true,
    });
    const handedOffFrom = result.handedOffFrom ?? previousDeviceName;
    return {
      ...result,
      ...(handedOffFrom ? { handedOffFrom } : {}),
    };
  }

  async #openWorld(
    slug: string,
    options: { deviceId?: string; deviceName?: string; force?: boolean } = {},
  ): Promise<{
    handedOffFrom?: string;
    lease?: PublicWorldLease;
    leaseId?: string;
    server: WorldServerMetadata;
    serverTime: number;
    version: number;
  }> {
    const now = Date.now();

    if (options.deviceId) {
      const entry = await this.#ensureIndexEntry(slug);
      if (!entry) {
        throw makeError(
          'MissingGameWorldDatabaseError',
          'The database for this game world could not be found on the server.',
        );
      }

      const activeLease = this.#getActiveLease(entry, now);
      if (
        activeLease &&
        activeLease.deviceId !== options.deviceId &&
        !options.force
      ) {
        throw {
          code: 'WORLD_CHECKED_OUT',
          lease: this.#toPublicLease(activeLease, now),
          message: `This game world is currently open on ${activeLease.deviceName}.`,
          name: 'WorldCheckedOutError',
          version: entry.version ?? 1,
        };
      }
      const displacedDeviceName =
        activeLease && activeLease.deviceId !== options.deviceId
          ? activeLease.deviceName
          : undefined;
      const previousLeaseId = activeLease?.leaseId;

      const active = await this.#getOrOpenActiveWorld(slug);
      const server = await active.readyPromise;
      active.worker.postMessage({ type: 'wake' });

      const nextLease: StoredWorldLease = {
        acquiredAt: now,
        deviceId: options.deviceId,
        deviceName: (options.deviceName ?? 'Browser').slice(0, 80) || 'Browser',
        expiresAt: now + this.#leaseTimeoutMs,
        leaseId: randomUUID(),
        mode: 'server',
        lastSyncedAt: entry.server.savedAt ?? entry.mtimeMs,
      };

      const index = await this.#loadIndex();
      const current = index.worlds[slug] ?? entry;
      const {
        lease: _oldLease,
        syncVersion: _oldVersion,
        ...cleanServer
      } = server;
      current.lease = nextLease;
      current.version = current.version ?? 1;
      current.server = {
        ...cleanServer,
        savedAt: current.server.savedAt ?? current.mtimeMs,
        lastOpenedAt: now,
      };
      index.worlds[slug] = current;
      await this.#saveIndex(index);
      this.#resolveHandoffWaiters(previousLeaseId);
      this.#notifyLeaseChange(slug, current);

      return {
        ...(displacedDeviceName ? { handedOffFrom: displacedDeviceName } : {}),
        lease: this.#toPublicLease(nextLease, now)!,
        leaseId: nextLease.leaseId,
        server: this.#attachSyncMetadata(current.server, current),
        serverTime: now,
        version: current.version,
      };
    }

    await this.#assertLeaseAllowsServerAccess(slug, {
      force: options.force === true,
    });
    const active = await this.#getOrOpenActiveWorld(slug);
    const server = await active.readyPromise;
    active.worker.postMessage({ type: 'wake' });
    const saved = await this.#upsertIndexEntry(server, now);
    return {
      server: saved,
      serverTime: now,
      version: saved.syncVersion ?? 1,
    };
  }

  public readonly rpc = this.#serialized(this.#rpc);

  async #rpc(
    slug: string,
    payload: {
      body: unknown;
      context: { playerId: number };
      leaseId?: string;
      method: string;
      url: string;
    },
  ): Promise<{ binary: boolean; data: unknown }> {
    await this.#assertLeaseAllowsServerAccess(slug, {
      force: false,
      leaseId: payload.leaseId,
    });
    const active = await this.#getOrOpenActiveWorld(slug);
    const id = active.nextRequestId++;

    if (active.idleTimer) {
      clearTimeout(active.idleTimer);
      active.idleTimer = null;
    }

    const result = await new Promise<{ binary: boolean; data: unknown }>(
      (resolve, reject) => {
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
      },
    );

    const upperMethod = payload.method.toUpperCase();
    if (!['GET', 'HEAD', 'QUERY'].includes(upperMethod)) {
      await this.#bumpVersionOnServerWrite(slug);
    }

    return result;
  }

  readonly #serializedCheckoutWorld = this.#serialized(this.#checkoutWorld);

  public async checkoutWorld(
    slug: string,
    options: {
      deviceId: string;
      deviceName: string;
      force?: boolean;
      handoff?: boolean;
    },
  ): Promise<
    | {
        conflict: true;
        lease: PublicWorldLease;
        serverTime: number;
        version: number;
      }
    | {
        conflict: false;
        handedOffFrom?: string;
        lease: PublicWorldLease;
        leaseId: string;
        server: WorldServerMetadata;
        serverTime: number;
        version: number;
      }
  > {
    let previousDeviceName: string | undefined;
    if (options.handoff && !options.force) {
      const handoff = await this.#requestHandoffAndWait(slug, {
        deviceId: options.deviceId,
        deviceName: options.deviceName,
      });
      previousDeviceName = handoff.previousDeviceName;
    }
    const result = await this.#serializedCheckoutWorld(slug, {
      ...options,
      force: options.force === true || options.handoff === true,
    });
    if (result.conflict) {
      return result;
    }
    const handedOffFrom = result.handedOffFrom ?? previousDeviceName;
    return {
      ...result,
      ...(handedOffFrom ? { handedOffFrom } : {}),
    };
  }

  async #checkoutWorld(
    slug: string,
    options: { deviceId: string; deviceName: string; force?: boolean },
  ): Promise<
    | {
        conflict: true;
        lease: PublicWorldLease;
        serverTime: number;
        version: number;
      }
    | {
        conflict: false;
        handedOffFrom?: string;
        lease: PublicWorldLease;
        leaseId: string;
        server: WorldServerMetadata;
        serverTime: number;
        version: number;
      }
  > {
    const entry = await this.#ensureIndexEntry(slug);
    if (!entry) {
      throw makeError(
        'MissingGameWorldDatabaseError',
        'The database for this game world could not be found on the server.',
      );
    }

    const now = Date.now();
    const version = entry.version ?? 1;
    const activeLease = this.#getActiveLease(entry, now);

    if (
      activeLease &&
      activeLease.deviceId !== options.deviceId &&
      !options.force
    ) {
      return {
        conflict: true,
        lease: this.#toPublicLease(activeLease, now)!,
        serverTime: now,
        version,
      };
    }
    const displacedDeviceName =
      activeLease && activeLease.deviceId !== options.deviceId
        ? activeLease.deviceName
        : undefined;
    const previousLeaseId = activeLease?.leaseId;

    // Stop any server-side engine worker so SQLite WAL is checkpointed and
    // server mode cannot mutate the file while checked out.
    await this.closeWorld(slug);

    const nextLease: StoredWorldLease = {
      acquiredAt: now,
      deviceId: options.deviceId,
      deviceName: options.deviceName.slice(0, 80) || 'Browser',
      expiresAt: now + this.#leaseTimeoutMs,
      leaseId: randomUUID(),
      mode: 'local',
      lastSyncedAt: entry.server.savedAt ?? entry.mtimeMs,
    };

    const index = await this.#loadIndex();
    const current = index.worlds[slug] ?? entry;
    current.lease = nextLease;
    current.version = current.version ?? 1;
    current.server = {
      ...current.server,
      lastOpenedAt: now,
    };
    index.worlds[slug] = current;
    await this.#saveIndex(index);
    this.#resolveHandoffWaiters(previousLeaseId);
    this.#notifyLeaseChange(slug, current);

    return {
      conflict: false,
      ...(displacedDeviceName ? { handedOffFrom: displacedDeviceName } : {}),
      lease: this.#toPublicLease(nextLease, now)!,
      leaseId: nextLease.leaseId,
      server: this.#attachSyncMetadata(current.server, current),
      serverTime: now,
      version: current.version,
    };
  }

  public readonly heartbeatWorld = this.#serialized(this.#heartbeatWorld);

  async #heartbeatWorld(
    slug: string,
    leaseId: string,
    options?: { baseVersion?: number },
  ): Promise<
    | {
        expiresAt: number;
        ok: true;
        savedAt: number;
        serverTime: number;
        version: number;
      }
    | {
        code: 'LEASE_LOST' | 'VERSION_CONFLICT';
        lease?: PublicWorldLease;
        ok: false;
        ownerDeviceName?: string;
        serverTime: number;
        version: number;
      }
  > {
    const entry = await this.#ensureIndexEntry(slug);
    if (!entry) {
      throw makeError('MissingGameWorldDatabaseError', 'Game world not found.');
    }

    const now = Date.now();
    const version = entry.version ?? 1;
    const activeLease = this.#getActiveLease(entry, now);

    if (activeLease && activeLease.leaseId !== leaseId) {
      return {
        code: 'LEASE_LOST',
        lease: this.#toPublicLease(activeLease, now),
        ok: false,
        ownerDeviceName: activeLease.deviceName,
        serverTime: now,
        version,
      };
    }

    // Allow renewing our own lease even if it expired while this device slept,
    // as long as no other device checked out or cleared it and the version still matches.
    if (!entry.lease || entry.lease.leaseId !== leaseId) {
      return {
        code: 'LEASE_LOST',
        ...(activeLease
          ? { lease: this.#toPublicLease(activeLease, now) }
          : {}),
        ok: false,
        ...(entry.lease?.deviceName
          ? { ownerDeviceName: entry.lease.deviceName }
          : {}),
        serverTime: now,
        version,
      };
    }

    if (options?.baseVersion !== undefined && options.baseVersion !== version) {
      return {
        code: 'VERSION_CONFLICT',
        ...(activeLease
          ? { lease: this.#toPublicLease(activeLease, now) }
          : {}),
        ok: false,
        serverTime: now,
        version,
      };
    }

    const index = await this.#loadIndex();
    const current = index.worlds[slug] ?? entry;
    if (!current.lease || current.lease.leaseId !== leaseId) {
      return {
        code: 'LEASE_LOST',
        ...(current.lease
          ? { lease: this.#toPublicLease(current.lease, now) }
          : {}),
        ok: false,
        ...(current.lease?.deviceName
          ? { ownerDeviceName: current.lease.deviceName }
          : {}),
        serverTime: now,
        version: current.version ?? 1,
      };
    }

    current.lease.expiresAt = now + this.#leaseTimeoutMs;
    await this.#saveIndex(index);

    return {
      expiresAt: current.lease.expiresAt,
      savedAt: current.server.savedAt ?? current.mtimeMs,
      ok: true,
      serverTime: now,
      version: current.version ?? 1,
    };
  }

  public readonly checkinWorld = this.#serialized(this.#checkinWorld);

  async #checkinWorld(
    slug: string,
    leaseId: string,
  ): Promise<{ ok: boolean; version: number }> {
    const index = await this.#loadIndex();
    const entry = index.worlds[slug];
    if (!entry) {
      return { ok: true, version: 1 };
    }

    const now = Date.now();
    const version = entry.version ?? 1;
    const activeLease = this.#getActiveLease(entry, now);

    if (!activeLease) {
      if (entry.lease && entry.lease.leaseId !== leaseId) {
        return { ok: false, version };
      }
      if (entry.lease) {
        const releasedLeaseId = entry.lease.leaseId;
        delete entry.lease;
        await this.#saveIndex(index);
        this.#resolveHandoffWaiters(releasedLeaseId);
        this.#notifyLeaseChange(slug, entry);
      }
      return { ok: true, version };
    }

    if (activeLease.leaseId !== leaseId) {
      return { ok: false, version };
    }

    delete entry.lease;
    await this.#saveIndex(index);
    this.#resolveHandoffWaiters(leaseId);
    this.#notifyLeaseChange(slug, entry);
    return { ok: true, version };
  }

  public readonly uploadWorldSnapshot = this.#serialized(
    this.#uploadWorldSnapshot,
  );

  async #uploadWorldSnapshot(
    slug: string,
    stagedPath: string,
    options: {
      baseVersion: number;
      uploadId?: string;
      restore?: boolean;
      leaseId: string;
    },
  ): Promise<
    | {
        conflict: 'LEASE_LOST' | 'VERSION_CONFLICT';
        lease?: PublicWorldLease;
        version: number;
      }
    | {
        conflict: null;
        expiresAt: number;
        server: WorldServerMetadata;
        syncedAt: number;
        version: number;
      }
  > {
    try {
      const entry = await this.#ensureIndexEntry(slug);
      if (!entry) {
        throw makeError(
          'MissingGameWorldDatabaseError',
          'Game world not found.',
        );
      }

      const now = Date.now();
      const currentVersion = entry.version ?? 1;
      const conflict = (code: 'LEASE_LOST' | 'VERSION_CONFLICT') => ({
        conflict: code,
        lease: this.#toPublicLease(entry.lease, now),
        version: entry.version ?? 1,
      });
      // A takeover obtains a fresh lease first. No upload may bypass this
      // check, including a delayed overwrite or an expired former owner's save.
      if (
        !entry.lease ||
        entry.lease.leaseId !== options.leaseId ||
        (!options.restore && entry.lease.mode !== 'local')
      ) {
        return conflict('LEASE_LOST');
      }
      if (options.baseVersion !== currentVersion) {
        return conflict('VERSION_CONFLICT');
      }

      const parsed = validateSqliteSnapshot(stagedPath, slug);
      if (!parsed || parsed.id !== entry.server.id) {
        throw makeError(
          'InvalidSnapshotError',
          'The snapshot failed SQLite validation or belongs to a different world.',
        );
      }

      // Close any server worker defensively before swapping files.
      await this.closeWorld(slug);

      // An engine event can finish while the worker is shutting down.
      if ((entry.version ?? 1) !== currentVersion) {
        return conflict('VERSION_CONFLICT');
      }
      await this.#backupWorldBeforeSwap(slug, currentVersion);
      const index = await this.#loadIndex();
      const current = index.worlds[slug];
      if (current?.lease?.leaseId !== options.leaseId) {
        return conflict('LEASE_LOST');
      }
      if ((current.version ?? 1) !== currentVersion) {
        return conflict('VERSION_CONFLICT');
      }

      const targetPath = this.#worldFilePath(slug);
      await rename(stagedPath, targetPath);
      await Promise.all([
        rm(`${targetPath}-wal`, { force: true }),
        rm(`${targetPath}-shm`, { force: true }),
      ]);

      const nextVersion = currentVersion + 1;
      const syncedAt = Date.now();
      const expiresAt = syncedAt + this.#leaseTimeoutMs;
      const fileStat = await stat(targetPath);

      const updatedServer: WorldServerMetadata = {
        ...parsed,
        lastOpenedAt: syncedAt,
        savedAt: syncedAt,
        lastUploadId: options.uploadId,
        slug,
      };
      const updatedLease: StoredWorldLease = {
        ...current.lease,
        expiresAt,
        lastSyncedAt: syncedAt,
      };

      const nextEntry: WorldIndexEntry = {
        lease: options.restore ? undefined : updatedLease,
        mtimeMs: fileStat.mtimeMs,
        server: updatedServer,
        version: nextVersion,
      };
      index.worlds[slug] = nextEntry;
      await this.#saveIndex(index);
      this.#notifyLeaseChange(slug, nextEntry);

      return {
        conflict: null,
        expiresAt,
        server: this.#attachSyncMetadata(updatedServer, nextEntry),
        syncedAt,
        version: nextVersion,
      };
    } catch (error) {
      await rm(stagedPath, { force: true });
      throw error;
    }
  }

  public subscribeLeaseEvents(
    slug: string,
    listener: (event: LeaseStreamEvent) => void,
  ): () => void {
    let set = this.#leaseSubscribers.get(slug);
    if (!set) {
      set = new Set();
      this.#leaseSubscribers.set(slug, set);
    }
    set.add(listener);

    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.#leaseSubscribers.delete(slug);
      }
    };
  }

  public readonly subscribeEvents = this.#serialized(this.#subscribeEvents);

  async #subscribeEvents(
    slug: string,
    listener: (event: unknown) => void,
    leaseId?: string,
  ): Promise<() => void> {
    await this.#assertLeaseAllowsServerAccess(slug, { leaseId });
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

    if (active.closingPromise !== null) {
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

  public closeAllStreams(): void {
    for (const closeStream of [...this.#activeStreams]) {
      try {
        closeStream();
      } catch {
        // Best-effort stream close during shutdown.
      }
    }
    this.#activeStreams.clear();
  }

  public async closeAll(): Promise<void> {
    this.closeAllStreams();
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

    const created = await new Promise<WorldServerMetadata>(
      (resolve, reject) => {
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
      },
    );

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

  public readonly exportWorldSnapshot = this.#serialized(
    this.#exportWorldSnapshot,
  );

  async #exportWorldSnapshot(slug: string): Promise<{
    cleanup: () => Promise<void>;
    filename: string;
    size: number;
    tempPath: string;
    version: number;
  }> {
    if (!isValidSlug(slug)) {
      throw makeError(
        'MissingGameWorldDatabaseError',
        'Invalid game world slug.',
      );
    }

    const filePath = this.#worldFilePath(slug);
    if (!(await stat(filePath).catch(() => null))) {
      throw makeError('MissingGameWorldDatabaseError', 'Game world not found.');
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
    const entry = await this.#ensureIndexEntry(slug);
    return {
      version: entry?.version ?? 1,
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

  public readonly deleteWorld = this.#serialized(this.#deleteWorld);

  async #deleteWorld(slug: string): Promise<boolean> {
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
      rm(join(this.#backupsDir, slug), { force: true, recursive: true }),
    ]);
    await this.#removeIndexEntry(slug);

    return existed;
  }

  async #streamUploadToTempFile(
    request: Request,
    options: { allowGzip?: boolean } = {},
  ): Promise<{ path: string } | { errorResponse: Response }> {
    const contentEncoding =
      request.headers.get('content-encoding')?.trim().toLowerCase() ?? '';
    const isGzipped = options.allowGzip === true && contentEncoding === 'gzip';
    if (contentEncoding && contentEncoding !== 'identity' && !isGzipped) {
      return {
        errorResponse: jsonResponse(
          { error: `Unsupported Content-Encoding: ${contentEncoding}.` },
          415,
        ),
      };
    }

    const contentLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > this.#maxFileBytes) {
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
    const rawStream = Readable.fromWeb(
      request.body as Parameters<typeof Readable.fromWeb>[0],
    );
    const gunzip = isGzipped ? createGunzip() : null;
    const sourceStream: Readable = gunzip ? rawStream.pipe(gunzip) : rawStream;

    let writerError: Error | null = null;
    writer.on('error', (error) => {
      writerError = error instanceof Error ? error : new Error(String(error));
    });

    if (gunzip) {
      // `.pipe()` does not forward errors; without this listener an aborted
      // client upload emits an unhandled `'error'` event and crashes Node.
      rawStream.on('error', (error) => {
        gunzip.destroy(
          error instanceof Error ? error : new Error(String(error)),
        );
      });
    }

    let totalBytes = 0;
    const headerChunks: Buffer[] = [];
    let headerBytes = 0;
    let exceededLimit = false;

    const cleanup = async () => {
      if (gunzip) {
        rawStream.unpipe(gunzip);
        gunzip.on('error', () => {});
        gunzip.destroy();
      } else {
        rawStream.on('error', () => {});
      }
      rawStream.destroy();
      writer.destroy();
      await rm(stagedPath, { force: true });
    };

    try {
      for await (const chunk of sourceStream) {
        if (writerError) {
          throw writerError;
        }
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buf.byteLength;
        if (totalBytes > this.#maxFileBytes) {
          exceededLimit = true;
          break;
        }

        if (headerBytes < sqliteSignature.length) {
          const needed = sqliteSignature.length - headerBytes;
          headerChunks.push(buf.subarray(0, needed));
          headerBytes += Math.min(needed, buf.length);
        }

        if (!writer.write(buf)) {
          await once(writer, 'drain');
        }
      }

      if (writerError) {
        throw writerError;
      }

      if (exceededLimit) {
        await cleanup();
        return {
          errorResponse: jsonResponse(
            { error: 'The world file exceeds the maximum allowed size.' },
            413,
          ),
        };
      }

      await new Promise<void>((resolve, reject) => {
        if (writerError) {
          reject(writerError);
          return;
        }
        const onError = (error: Error) => {
          writer.off('finish', onFinish);
          reject(error);
        };
        const onFinish = () => {
          writer.off('error', onError);
          resolve();
        };
        writer.once('error', onError);
        writer.once('finish', onFinish);
        writer.end();
      });
    } catch {
      await cleanup();
      return {
        errorResponse: jsonResponse(
          {
            error: isGzipped
              ? 'Failed to decompress uploaded game world.'
              : 'Failed to receive uploaded game world.',
          },
          isGzipped ? 400 : 500,
        ),
      };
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
        return jsonResponse(
          { error: 'Invalid game world configuration.' },
          400,
        );
      }

      const encoder = new TextEncoder();
      let streamClosed = request.signal.aborted;
      const stream = new ReadableStream<Uint8Array>({
        start: (controller) => {
          const closeStream = () => {
            if (streamClosed) {
              return;
            }
            streamClosed = true;
            try {
              controller.close();
            } catch {}
          };

          const sendLine = (payload: unknown) => {
            if (streamClosed) {
              return;
            }
            try {
              controller.enqueue(
                encoder.encode(`${JSON.stringify(payload)}\n`),
              );
            } catch {
              streamClosed = true;
            }
          };

          if (streamClosed) {
            try {
              controller.close();
            } catch {}
          } else {
            request.signal.addEventListener('abort', closeStream, {
              once: true,
            });
          }

          void this.createWorld(server, () => {
            sendLine({ type: 'progress' });
          })
            .then((created) => {
              sendLine({ server: created, type: 'result' });
              closeStream();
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
              closeStream();
            })
            .finally(() => {
              request.signal.removeEventListener('abort', closeStream);
            });
        },
        cancel: () => {
          streamClosed = true;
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
    const slugMatch =
      /^\/api\/worlds\/([^/]+)(?:\/(open|rpc|events|lease-events|export|duplicate|checkout|heartbeat|checkin|snapshot|backups|restore|village))?$/u.exec(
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

    if (action === 'backups' && method === 'GET') {
      const world = await this.getWorld(slug);
      if (!world) {
        return jsonResponse({ error: 'Game world not found.' }, 404);
      }
      const dir = join(this.#backupsDir, slug);
      const id = url.searchParams.get('id');
      if (id !== null) {
        if (!backupPattern.test(id)) {
          return jsonResponse({ error: 'Invalid backup.' }, 400);
        }
        const file = await open(join(dir, id), 'r').catch(() => null);
        if (!file) {
          return jsonResponse({ error: 'Backup no longer available.' }, 404);
        }
        return new Response(
          Readable.toWeb(file.createReadStream()) as ReadableStream,
          {
            headers: {
              'Content-Type': 'application/vnd.sqlite3',
              'Content-Disposition': `attachment; filename="${slug}-${id}"`,
              'Cache-Control': 'no-store',
            },
          },
        );
      }
      const files = await readdir(dir).catch((error) => {
        if (error.code === 'ENOENT') {
          return [];
        }
        throw error;
      });
      const backups = files
        .flatMap((name) => {
          const match = backupPattern.exec(name);
          return match ? [{ id: name, createdAt: Number(match[2]) }] : [];
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      return jsonResponse({ backups, version: world.syncVersion });
    }

    if (action === 'restore' && method === 'POST') {
      const body: unknown = await request.json().catch(() => null);
      if (
        !isRecord(body) ||
        typeof body.id !== 'string' ||
        !backupPattern.test(body.id) ||
        typeof body.leaseId !== 'string' ||
        typeof body.baseVersion !== 'number' ||
        !Number.isSafeInteger(body.baseVersion)
      ) {
        return jsonResponse({ error: 'Invalid restore request.' }, 400);
      }
      // Copy first so rotating the oldest backup cannot remove our input.
      const stagedPath = join(
        this.#worldsDir,
        `.restore-${randomUUID()}.sqlite3`,
      );
      try {
        await copyFile(join(this.#backupsDir, slug, body.id), stagedPath);
        const result = await this.uploadWorldSnapshot(slug, stagedPath, {
          leaseId: body.leaseId,
          baseVersion: body.baseVersion,
          restore: true,
        });
        if (result.conflict) {
          return jsonResponse(
            { error: 'The world changed. Refresh backups and try again.' },
            409,
          );
        }
        return jsonResponse({
          version: result.version,
          syncedAt: result.syncedAt,
        });
      } catch (error) {
        if (isRecord(error) && error.code === 'ENOENT') {
          return jsonResponse({ error: 'Backup no longer available.' }, 404);
        }
        if (isRecord(error) && error.name === 'InvalidSnapshotError') {
          return jsonResponse({ error: error.message }, 422);
        }
        return jsonResponse({ error: 'Unable to restore the backup.' }, 500);
      } finally {
        await rm(stagedPath, { force: true });
      }
    }

    // GET /api/worlds/:slug
    if (!action && method === 'GET') {
      const world = await this.getWorld(slug);
      if (!world) {
        return jsonResponse(
          { error: 'Game world not found.', exists: false },
          404,
        );
      }
      return jsonResponse({ exists: true, world });
    }

    // GET /api/worlds/:slug/village — read-only preview for the world picker
    if (action === 'village' && method === 'GET') {
      const village = await this.getWorldVillage(slug);
      return village
        ? jsonResponse({ village })
        : jsonResponse({ error: 'Village not found.' }, 404);
    }

    // DELETE /api/worlds/:slug
    if (!action && method === 'DELETE') {
      const deleted = await this.deleteWorld(slug);
      return jsonResponse({ deleted, ok: true });
    }

    // POST /api/worlds/:slug/open
    if (action === 'open' && method === 'POST') {
      let body: Record<string, unknown> | null = null;
      const contentType = request.headers.get('content-type') ?? '';
      if (contentType.includes('application/json') && request.body) {
        try {
          const parsed = await request.json();
          if (isRecord(parsed)) {
            body = parsed;
          }
        } catch {
          return jsonResponse({ error: 'Request body must be JSON.' }, 400);
        }
      }

      const force =
        url.searchParams.get('force') === '1' || body?.force === true;
      const handoff =
        url.searchParams.get('handoff') === '1' || body?.handoff === true;
      const deviceId =
        typeof body?.deviceId === 'string' && body.deviceId.trim().length > 0
          ? body.deviceId.trim().slice(0, 128)
          : undefined;
      const deviceName =
        typeof body?.deviceName === 'string' &&
        body.deviceName.trim().length > 0
          ? body.deviceName.trim().slice(0, 80)
          : undefined;

      try {
        const result = await this.openWorld(slug, {
          ...(deviceId ? { deviceId } : {}),
          ...(deviceName ? { deviceName } : {}),
          force,
          handoff,
        });
        return jsonResponse({
          ...(result.handedOffFrom
            ? { handedOffFrom: result.handedOffFrom }
            : {}),
          ...(result.lease ? { lease: result.lease } : {}),
          ...(result.leaseId ? { leaseId: result.leaseId } : {}),
          server: result.server,
          serverTime: result.serverTime,
          version: result.version,
        });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError(
                'Error',
                error instanceof Error
                  ? error.message
                  : 'Unable to open world.',
              );
        const extra =
          isRecord(error) &&
          (error.code === 'WORLD_CHECKED_OUT' || error.code === 'LEASE_LOST')
            ? {
                code: error.code,
                lease: error.lease,
                version: error.version,
              }
            : {};
        return jsonResponse(
          { error: serialized, ...extra },
          statusForSerializedError(serialized),
        );
      }
    }

    // POST /api/worlds/:slug/checkout
    if (action === 'checkout' && method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Request body must be JSON.' }, 400);
      }

      if (
        !isRecord(body) ||
        typeof body.deviceId !== 'string' ||
        body.deviceId.trim().length === 0
      ) {
        return jsonResponse({ error: 'deviceId is required.' }, 400);
      }

      const deviceId = body.deviceId.trim().slice(0, 128);
      const deviceName =
        typeof body.deviceName === 'string' && body.deviceName.trim().length > 0
          ? body.deviceName.trim().slice(0, 80)
          : 'Browser';
      const force = body.force === true;
      const handoff = body.handoff === true;

      try {
        const result = await this.checkoutWorld(slug, {
          deviceId,
          deviceName,
          force,
          handoff,
        });
        if (result.conflict) {
          return jsonResponse(
            {
              code: 'WORLD_CHECKED_OUT',
              error: `This game world is currently open on ${result.lease.deviceName}.`,
              lease: result.lease,
              version: result.version,
            },
            409,
          );
        }
        return jsonResponse({
          ...(result.handedOffFrom
            ? { handedOffFrom: result.handedOffFrom }
            : {}),
          lease: result.lease,
          leaseId: result.leaseId,
          server: result.server,
          serverTime: result.serverTime,
          version: result.version,
        });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError(
                'Error',
                error instanceof Error
                  ? error.message
                  : 'Unable to check out world.',
              );
        return jsonResponse(
          { error: serialized },
          statusForSerializedError(serialized),
        );
      }
    }

    // POST /api/worlds/:slug/heartbeat
    if (action === 'heartbeat' && method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Request body must be JSON.' }, 400);
      }

      if (
        !isRecord(body) ||
        typeof body.leaseId !== 'string' ||
        body.leaseId.trim().length === 0
      ) {
        return jsonResponse({ error: 'leaseId is required.' }, 400);
      }

      const baseVersion =
        typeof body.baseVersion === 'number' &&
        Number.isInteger(body.baseVersion)
          ? body.baseVersion
          : undefined;

      try {
        const result = await this.heartbeatWorld(slug, body.leaseId.trim(), {
          baseVersion,
        });
        if (!result.ok) {
          return jsonResponse(
            {
              code: result.code,
              error:
                result.code === 'VERSION_CONFLICT'
                  ? 'A newer version of this world already exists on the Pocket server.'
                  : 'World lease is no longer active on this device.',
              lease: result.lease,
              ...(result.ownerDeviceName
                ? { ownerDeviceName: result.ownerDeviceName }
                : {}),
              serverTime: result.serverTime,
              version: result.version,
            },
            409,
          );
        }
        return jsonResponse({
          expiresAt: result.expiresAt,
          savedAt: result.savedAt,
          ok: true,
          serverTime: result.serverTime,
          version: result.version,
        });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError('Error', 'Unable to renew world lease.');
        return jsonResponse(
          { error: serialized },
          statusForSerializedError(serialized),
        );
      }
    }

    // POST /api/worlds/:slug/checkin
    if (action === 'checkin' && method === 'POST') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Request body must be JSON.' }, 400);
      }

      if (
        !isRecord(body) ||
        typeof body.leaseId !== 'string' ||
        body.leaseId.trim().length === 0
      ) {
        return jsonResponse({ error: 'leaseId is required.' }, 400);
      }

      const result = await this.checkinWorld(slug, body.leaseId.trim());
      return jsonResponse(result);
    }

    // GET /api/worlds/:slug/snapshot — compressed SQLite download for local play
    if (action === 'snapshot' && method === 'GET') {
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

        const encoding = negotiateEncoding(
          request.headers.get('accept-encoding'),
        );
        const headers: Record<string, string> = {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/vnd.sqlite3',
          Vary: 'Accept-Encoding',
          'X-Content-Type-Options': 'nosniff',
          'X-World-Uncompressed-Size': String(snapshot.size),
          'X-World-Version': String(snapshot.version),
        };

        const destroySource = () => {
          fileStream.destroy();
          cleanupOnce();
        };

        let bodyStream: Readable;
        if (encoding === 'br') {
          headers['Content-Encoding'] = 'br';
          const brotli = createBrotliCompress({
            params: {
              [zlibConstants.BROTLI_PARAM_QUALITY]: 4,
              [zlibConstants.BROTLI_PARAM_SIZE_HINT]: snapshot.size,
            },
          });
          fileStream.once('error', (err) => {
            brotli.destroy(err);
            cleanupOnce();
          });
          brotli.once('close', destroySource);
          brotli.once('error', destroySource);
          bodyStream = fileStream.pipe(brotli);
        } else if (encoding === 'gzip') {
          headers['Content-Encoding'] = 'gzip';
          const gz = createGzip({ level: 6 });
          fileStream.once('error', (err) => {
            gz.destroy(err);
            cleanupOnce();
          });
          gz.once('close', destroySource);
          gz.once('error', destroySource);
          bodyStream = fileStream.pipe(gz);
        } else {
          headers['Content-Length'] = String(snapshot.size);
          fileStream.once('close', cleanupOnce);
          fileStream.once('error', cleanupOnce);
          bodyStream = fileStream;
        }

        return new Response(Readable.toWeb(bodyStream) as ReadableStream, {
          headers,
          status: 200,
        });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError('Error', 'Unable to download world snapshot.');
        return jsonResponse(
          { error: serialized.message },
          statusForSerializedError(serialized),
        );
      }
    }

    // PUT /api/worlds/:slug/snapshot — upload updated SQLite snapshot (raw or gzip)
    if (action === 'snapshot' && method === 'PUT') {
      const leaseId = request.headers.get('x-lease-id')?.trim() ?? '';
      if (!leaseId) {
        return jsonResponse({ error: 'X-Lease-Id header is required.' }, 400);
      }

      const rawBaseVersion = request.headers.get('x-base-version')?.trim();
      const baseVersion =
        rawBaseVersion && /^\d+$/u.test(rawBaseVersion)
          ? Number(rawBaseVersion)
          : undefined;

      if (!Number.isSafeInteger(baseVersion) || !baseVersion) {
        return jsonResponse({ error: 'X-Base-Version is required.' }, 400);
      }
      const uploadId = request.headers.get('x-upload-id') ?? undefined;
      if (uploadId && !/^[a-f0-9-]{36}$/iu.test(uploadId)) {
        return jsonResponse({ error: 'Invalid upload ID.' }, 400);
      }

      const uploadResult = await this.#streamUploadToTempFile(request, {
        allowGzip: true,
      });
      if ('errorResponse' in uploadResult) {
        return uploadResult.errorResponse;
      }

      try {
        const result = await this.uploadWorldSnapshot(slug, uploadResult.path, {
          baseVersion,
          uploadId,
          leaseId,
        });
        if (result.conflict) {
          await rm(uploadResult.path, { force: true });
          return jsonResponse(
            {
              code: result.conflict,
              error:
                result.conflict === 'VERSION_CONFLICT'
                  ? 'A newer version of this world already exists on the Pocket server.'
                  : 'This device no longer holds the active lease for this world.',
              lease: result.lease,
              version: result.version,
            },
            409,
          );
        }

        return jsonResponse({
          expiresAt: result.expiresAt,
          server: result.server,
          syncedAt: result.syncedAt,
          version: result.version,
        });
      } catch (error) {
        const serialized =
          isRecord(error) && typeof error.name === 'string'
            ? (error as SerializedError)
            : makeError(
                'Error',
                error instanceof Error
                  ? error.message
                  : 'Unable to save world snapshot.',
              );
        const status =
          serialized.name === 'InvalidSnapshotError'
            ? 422
            : statusForSerializedError(serialized);
        return jsonResponse({ error: serialized.message }, status);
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

      const leaseId = request.headers.get('x-lease-id')?.trim() || undefined;

      try {
        const result = await this.rpc(slug, {
          body: body.body ?? null,
          context: { playerId: body.context.playerId },
          ...(leaseId ? { leaseId } : {}),
          method: body.method,
          url: body.url,
        });

        if (result.binary && result.data instanceof Uint8Array) {
          return new Response(new Uint8Array(result.data), {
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
        const extra =
          isRecord(error) &&
          (error.code === 'WORLD_CHECKED_OUT' || error.code === 'LEASE_LOST')
            ? {
                code: error.code,
                lease: error.lease,
                version: error.version,
              }
            : {};
        return jsonResponse(
          {
            error: serialized,
            eventKey: 'event:error',
            ...extra,
          },
          statusForSerializedError(serialized),
        );
      }
    }

    // GET /api/worlds/:slug/lease-events (SSE — lightweight active-device lease notifications)
    if (action === 'lease-events' && method === 'GET') {
      const entry = await this.#serialized(this.#ensureIndexEntry)(slug);
      if (!entry) {
        return jsonResponse({ error: 'Game world not found.' }, 404);
      }

      const encoder = new TextEncoder();
      let unsubscribe: (() => void) | null = null;
      let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
      let streamController: ReadableStreamDefaultController<Uint8Array> | null =
        null;
      let closed = false;

      const closeStream = () => {
        if (closed) {
          return;
        }
        closed = true;
        this.#activeStreams.delete(closeStream);
        request.signal.removeEventListener('abort', closeStream);
        if (keepaliveTimer) {
          clearInterval(keepaliveTimer);
          keepaliveTimer = null;
        }
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        try {
          streamController?.close();
        } catch {}
        streamController = null;
      };

      const stream = new ReadableStream<Uint8Array>({
        start: (controller) => {
          streamController = controller;
          this.#activeStreams.add(closeStream);

          if (request.signal.aborted) {
            closeStream();
            return;
          }

          const send = (chunk: string) => {
            if (closed) {
              return;
            }
            try {
              controller.enqueue(encoder.encode(chunk));
            } catch {
              closeStream();
            }
          };

          unsubscribe = this.subscribeLeaseEvents(slug, (event) => {
            send(`data: ${JSON.stringify(event)}\n\n`);
          });

          const initial = this.#buildLeaseChangeEvent(entry);
          send(`data: ${JSON.stringify(initial)}\n\n`);

          if (closed) {
            return;
          }

          keepaliveTimer = setInterval(() => {
            send(': keepalive\n\n');
          }, sseKeepaliveMs);
          keepaliveTimer.unref();

          request.signal.addEventListener('abort', closeStream, { once: true });
        },
        cancel: () => {
          closeStream();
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

    // GET /api/worlds/:slug/events (SSE)
    if (action === 'events' && method === 'GET') {
      const encoder = new TextEncoder();
      let unsubscribe: (() => void) | null = null;
      let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
      let streamController: ReadableStreamDefaultController<Uint8Array> | null =
        null;
      let closed = false;
      const leaseId = url.searchParams.get('leaseId')?.trim() || undefined;

      try {
        await this.#serialized(this.#assertLeaseAllowsServerAccess)(slug, {
          leaseId,
        });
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

      const closeStream = () => {
        if (closed) {
          return;
        }
        closed = true;
        this.#activeStreams.delete(closeStream);
        request.signal.removeEventListener('abort', closeStream);
        if (keepaliveTimer) {
          clearInterval(keepaliveTimer);
          keepaliveTimer = null;
        }
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        try {
          streamController?.close();
        } catch {}
        streamController = null;
      };

      const stream = new ReadableStream<Uint8Array>({
        start: async (controller) => {
          streamController = controller;
          this.#activeStreams.add(closeStream);

          if (request.signal.aborted) {
            closeStream();
            return;
          }

          const send = (chunk: string) => {
            if (closed) {
              return;
            }
            try {
              controller.enqueue(encoder.encode(chunk));
            } catch {
              closeStream();
            }
          };

          try {
            const sub = await this.subscribeEvents(
              slug,
              (event) => {
                send(`data: ${JSON.stringify(event)}\n\n`);
              },
              leaseId,
            );
            if (closed || request.signal.aborted) {
              sub();
              closeStream();
              return;
            }
            unsubscribe = sub;
          } catch {
            closeStream();
            return;
          }

          send(': connected\n\n');

          if (closed) {
            return;
          }

          keepaliveTimer = setInterval(() => {
            send(': keepalive\n\n');
          }, sseKeepaliveMs);
          keepaliveTimer.unref();

          request.signal.addEventListener('abort', closeStream, { once: true });
        },
        cancel: () => {
          closeStream();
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
