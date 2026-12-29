import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createTavernHandler } from './tavern.ts';
import { WorldManager } from './worlds.ts';

// Run the actual browser sync manager, API client and Tavern store in Node.
// Only substitute Vite imports, browser storage, rendering and the game worker.
const stubs = new Map([
  [
    '@pillage-first/utils/env',
    'export const env = { SERVER_WORLD_STORAGE: true, VERSION: "0.4.89" }',
  ],
  [
    '@pillage-first/utils/errors',
    'export const deserializeError = x => new Error(x.message)',
  ],
  ['@pillage-first/game-assets/player', 'export const PLAYER_ID = 1'],
  ['react', 'export const useSyncExternalStore = () => {}'],
  ['sonner', 'export const toast = { info() {}, success() {}, warning() {} }'],
  ['app/(game)/utils/timer', 'export const setServerClockOffsetMs = () => {}'],
  [
    'app/utils/pocket-asset-preloader',
    `
    export const preloadPocketAssetsIfNeeded = () => {};
    export const getCachedWorldTribe = () => 'romans';
    export const setCachedWorldTribe = () => {};
    export const ensureTribeBackdropsReady = () => {};
  `,
  ],
]);
const hooks = registerHooks({
  resolve(name, context, next) {
    const source = name.endsWith('?worker&url')
      ? `export default ${JSON.stringify(name)}`
      : stubs.get(name);
    if (source) {
      return {
        shortCircuit: true,
        url: `data:text/javascript,${encodeURIComponent(source)}`,
      };
    }
    if (name === '@pillage-first/utils/version') {
      return next(
        new URL('../packages/utils/src/version.ts', import.meta.url).href,
        context,
      );
    }
    if (name.startsWith('app/')) {
      return next(
        new URL(`../apps/web/${name}.ts`, import.meta.url).href,
        context,
      );
    }
    if (
      name.startsWith('./') &&
      !name.endsWith('.ts') &&
      context.parentURL?.includes('/tavern/')
    ) {
      return next(`${name}.ts`, context);
    }
    return next(name, context);
  },
});
const client = await import(
  '../apps/web/app/(game)/providers/utils/api-worker-manager.ts'
);
const sync = await import('../apps/web/app/utils/pocket-sync.ts');
const tavern = await import(
  '../apps/web/app/(game)/(village-slug)/components/tavern/tavern-storage.ts'
);
const { replaceWorldSnapshot } = await import(
  '../apps/web/app/(game)/workers/replace-world-snapshot.ts'
);
hooks.deregister();

const slug = 's-test';
const phone = { deviceId: 'phone', deviceName: 'Phone' };
const laptop = { deviceId: 'laptop', deviceName: 'Laptop' };
const sqlite = (file, run) => {
  const db = new DatabaseSync(file);
  try {
    return run(db);
  } finally {
    db.close();
  }
};
const storage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
};

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'pocket-sync-'));
  await mkdir(join(dir, 'worlds'));
  const server = join(dir, 'worlds', `${slug}.sqlite3`);
  let local = join(dir, 'phone.sqlite3');
  sqlite(server, (db) =>
    db.exec(`
    CREATE TABLE servers (id, version, name, slug, created_at, seed, speed,
      culture_points_requirement_speed, map_size, player_name, player_tribe);
    INSERT INTO servers VALUES ('world-id','1','Test','s-test',1,'seed',3,1,100,'Player','romans');
    CREATE TABLE actions (id INTEGER PRIMARY KEY);
  `),
  );
  const manager = new WorldManager({ dataDir: dir, workerScriptPath: '' });
  const handleTavern = createTavernHandler(dir);
  const timers = new Map();
  const api = {
    manager,
    get local() {
      return local;
    },
    server,
    timers,
    before: async () => {},
    after: async () => {},
    count: (file = server) =>
      sqlite(
        file,
        (db) => db.prepare('SELECT count(*) AS n FROM actions').get().n,
      ),
    checkout: (device, force = false) =>
      manager.checkoutWorld(slug, { ...device, force }),
    open: () => client.getApiWorkerHandle(slug),
    state: () => sync.getPocketSyncState(slug),
    meta: () => sync.getLocalWorldSyncMeta(slug),
    call: async (route, init = {}) => {
      const url = new URL(`http://localhost/api/worlds/${slug}/${route}`);
      const request = new Request(url, init);
      return manager.handleRequest(request, url);
    },
  };
  globalThis.fetch = async (path, init) => {
    const url = new URL(path, 'http://localhost');
    const req = new Request(url, init);
    const early = await api.before(req);
    if (early) {
      return early;
    }
    const response =
      url.pathname === '/api/tavern'
        ? await handleTavern(req)
        : await manager.handleRequest(req, url);
    await api.after(req, response);
    return response;
  };
  globalThis.window = Object.assign(new EventTarget(), {
    navigator,
    isSecureContext: true,
    crypto,
    localStorage: storage(),
    sessionStorage: storage(),
    setInterval: (fn, ms) => timers.set(ms, fn),
    clearInterval: () => {},
    setTimeout: (fn, ms) => {
      timers.set(ms, fn);
      return ms;
    },
    clearTimeout: (ms) => timers.delete(ms),
  });
  globalThis.document = new EventTarget();
  const folder = {
    getDirectoryHandle: async () => folder,
    async *entries() {
      if (existsSync(local)) {
        yield [slug];
      }
    },
  };
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: { getDirectory: async () => folder },
  });
  globalThis.EventSource = class extends EventTarget {
    unsubscribe = manager.subscribeLeaseEvents(slug, (event) => {
      this.dispatchEvent(
        new MessageEvent('message', { data: JSON.stringify(event) }),
      );
    });
    close() {
      this.unsubscribe();
    }
  };
  globalThis.Worker = class extends EventTarget {
    postMessage(message, [port] = []) {
      if (message.databaseBuffer) {
        writeFileSync(local, new Uint8Array(message.databaseBuffer));
        this.dispatchEvent(
          new MessageEvent('message', { data: { resolved: true } }),
        );
      } else if (message.type === 'WORKER_INIT') {
        this.port = port;
        port.postMessage({ eventKey: 'event:database-initialization-success' });
      } else if (message.type === 'WORKER_CLOSE') {
        this.port.postMessage({ type: 'WORKER_CLOSE_SUCCESS' });
      } else if (message.type === 'WORKER_MESSAGE') {
        if (message.method === 'POST') {
          sqlite(local, (db) => db.exec('INSERT INTO actions DEFAULT VALUES'));
        }
        const data =
          message.url === '/server/database'
            ? readFileSync(local)
            : sqlite(local, (db) =>
                db.prepare('SELECT id, slug FROM servers').get(),
              );
        port.postMessage({ data });
        port.close();
      }
    }
    terminate() {
      this.port?.close();
    }
  };
  const devices = new Map();
  api.switchTo = (device) => {
    assert.equal(client.hasActiveApiWorkerHandle(slug), false);
    local = join(dir, `${device.deviceId}.sqlite3`);
    if (!devices.has(device)) {
      devices.set(device, {
        localStorage: storage(),
        sessionStorage: storage(),
      });
    }
    Object.assign(window, devices.get(device));
    window.localStorage.setItem(
      'pillage-first:pocket-device-id',
      device.deviceId,
    );
    window.localStorage.setItem(
      'pillage-first:pocket-device-name',
      device.deviceName,
    );
    sync.setPocketPlayModePreference('local');
  };
  api.switchTo(phone);
  tavern.resetTavernStoreCacheForTests();
  t.after(async () => {
    await client.closeApiWorker(slug, { skipFinalSync: true });
    tavern.resetTavernStoreCacheForTests();
    await manager.closeAll();
    await rm(dir, { recursive: true, force: true });
  });
  return api;
}

const edit = (handle) =>
  handle.createFetcher({ playerId: 1 })('/action', { method: 'POST' });
const pause = () => {
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  return {
    entered: entered.promise,
    resume: release.resolve,
    wait: () => {
      entered.resolve();
      return release.promise;
    },
  };
};

test('two devices race for checkout, then two saves race from one version', async (t) => {
  const f = await fixture(t);
  const results = await Promise.all([f.checkout(phone), f.checkout(laptop)]);
  assert.equal(results.filter((x) => !x.conflict).length, 1);
  const winner = results.find((x) => !x.conflict);
  const upload = () =>
    f.call('snapshot', {
      method: 'PUT',
      body: readFileSync(f.server),
      headers: { 'X-Lease-Id': winner.leaseId, 'X-Base-Version': '1' },
    });
  const responses = await Promise.all([upload(), upload()]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await f.manager.getWorld(slug)).syncVersion, 2);
});

test('a concurrent takeover cannot be undone by an older upload, including force', async (t) => {
  const f = await fixture(t);
  const a = await f.checkout(phone);
  const stage = `${f.server}.stage`;
  writeFileSync(stage, readFileSync(f.server));
  const [uploaded, b] = await Promise.all([
    f.manager.uploadWorldSnapshot(slug, stage, {
      baseVersion: 1,
      leaseId: a.leaseId,
    }),
    f.checkout(laptop, true),
  ]);
  assert.equal(uploaded.version, b.version);
  const stale = await f.call('snapshot?force=1', {
    method: 'PUT',
    body: readFileSync(f.server),
    headers: { 'X-Lease-Id': a.leaseId, 'X-Base-Version': String(b.version) },
  });
  assert.equal(stale.status, 409);
  assert.equal((await f.manager.heartbeatWorld(slug, b.leaseId)).ok, true);
});

test('foreign IDs and slugs cannot replace a world', async (t) => {
  const f = await fixture(t);
  const a = await f.checkout(phone);
  for (const column of ['id', 'slug']) {
    writeFileSync(f.local, readFileSync(f.server));
    sqlite(f.local, (db) => db.exec(`UPDATE servers SET ${column}='s-other'`));
    const rejected = await f.call('snapshot', {
      method: 'PUT',
      body: readFileSync(f.local),
      headers: { 'X-Lease-Id': a.leaseId, 'X-Base-Version': '1' },
    });
    assert.equal(rejected.status, 422);
  }
  assert.equal((await f.manager.getWorld(slug)).syncVersion, 1);
});

test('heartbeat, debounced action, repeated sync and verified phone to laptop handoff', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  const heartbeat = pause();
  f.after = (req) => req.url.endsWith('/heartbeat') && heartbeat.wait();
  f.timers.get(120_000)();
  await heartbeat.entered;
  heartbeat.resume();
  await edit(a);
  const first = pause();
  f.after = (req) => req.method === 'PUT' && first.wait();
  f.timers.get(sync.POCKET_ACTION_SYNC_DEBOUNCE_MS)();
  await first.entered;
  first.resume();
  await edit(a);
  assert.equal(await a.syncNow(), true);
  assert.equal(f.count(), 2);
  await edit(a);
  await client.finishWorldSession(slug);
  assert.equal(f.count(), 3);
  assert.equal(f.meta().dirty, false);
  assert.equal(f.meta().worldId, 'world-id');
  assert.equal((await f.checkout(laptop)).conflict, false);
});

test('an edit during upload stays dirty and logout drains it', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  const upload = pause();
  f.after = (req) => req.method === 'PUT' && upload.wait();
  const first = a.syncNow();
  await upload.entered;
  await edit(a);
  const close = a.closeApiWorker();
  upload.resume();
  assert.equal(await first, false);
  await close;
  assert.equal(f.count(), 2);
  assert.equal(f.meta().dirty, false);
});

test('an edit during an unchanged hash heartbeat is not acknowledged', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  const hb = pause();
  f.after = (req) => req.url.endsWith('/heartbeat') && hb.wait();
  const first = a.syncNow();
  await hb.entered;
  await edit(a);
  hb.resume();
  assert.equal(await first, false);
  assert.equal(f.meta().dirty, true);
  assert.equal(await a.syncNow(), true);
  assert.equal(f.count(), 1);
});

test('offline and storage errors block switching, then retry succeeds', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  f.before = () => {
    throw new TypeError('network disconnected');
  };
  await assert.rejects(client.finishWorldSession(slug));
  assert.equal(f.state().status, 'offline');
  assert.equal(f.meta().dirty, true);
  f.before = () => Response.json({ error: 'Storage full' }, { status: 507 });
  assert.equal(await a.syncNow(), false);
  assert.equal(f.state().status, 'error');
  assert.equal(f.state().lastError, 'Storage full');
  assert.equal((await f.checkout(laptop)).conflict, true);
  f.before = () => {};
  assert.equal(await a.syncNow(), true);
  assert.equal(f.count(), 1);
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 25));
const fireTimer = async (f, ms) => {
  const run = f.timers.get(ms);
  assert.equal(typeof run, 'function', `expected a ${ms} ms timer`);
  f.timers.delete(ms);
  run();
  await settle();
};
const pendingRetries = (f) =>
  sync.POCKET_OFFLINE_RETRY_DELAYS_MS.filter((ms) => f.timers.has(ms));
const disconnect = () => {
  throw new TypeError('network disconnected');
};

test('an offline save retries with backoff until it lands, without another edit', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  f.before = disconnect;
  await fireTimer(f, sync.POCKET_ACTION_SYNC_DEBOUNCE_MS);
  assert.equal(f.state().status, 'offline');
  assert.deepEqual(pendingRetries(f), [5_000]);

  for (const [delay, next] of [
    [5_000, 10_000],
    [10_000, 20_000],
    [20_000, 40_000],
    [40_000, 60_000],
    [60_000, 60_000],
  ]) {
    await fireTimer(f, delay);
    assert.equal(f.state().status, 'offline');
    assert.deepEqual(pendingRetries(f), [next]);
  }

  f.before = () => {};
  await fireTimer(f, 60_000);
  assert.equal(f.state().status, 'synced');
  assert.equal(f.meta().dirty, false);
  assert.equal(f.count(), 1);
  assert.deepEqual(pendingRetries(f), []);

  // The next outage starts from the shortest delay again.
  f.before = disconnect;
  assert.equal(await a.syncNow(), false);
  assert.deepEqual(pendingRetries(f), [5_000]);
  await a.closeApiWorker({ skipFinalSync: true });
  assert.deepEqual(pendingRetries(f), []);
});

test('a world opened offline reconnects by itself', async (t) => {
  const f = await fixture(t);
  await (await f.open()).closeApiWorker();
  f.before = disconnect;
  await f.open();
  assert.equal(f.state().status, 'offline');
  f.before = () => {};
  await fireTimer(f, 5_000);
  assert.equal(f.state().status, 'synced');
  assert.deepEqual(pendingRetries(f), []);
});

test('server mode clears the offline status by itself after a dropped request', async (t) => {
  const f = await fixture(t);
  sync.setPocketPlayModePreference('server');
  // The fixture has no engine worker, so only lend the session its lease.
  f.before = async (req) =>
    new URL(req.url).pathname.endsWith('/open')
      ? Response.json(await f.checkout(phone))
      : undefined;
  const a = await f.open();
  assert.equal(a.playMode, 'server');
  f.before = disconnect;
  await assert.rejects(edit(a));
  assert.equal(f.state().status, 'offline');
  await fireTimer(f, 5_000);
  assert.equal(f.state().status, 'offline');
  f.before = () => {};
  await fireTimer(f, 10_000);
  assert.equal(f.state().status, 'server');
  assert.deepEqual(pendingRetries(f), []);
});

test('late upload response cannot dismiss takeover or hide unsynced edits', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  const upload = pause();
  f.after = (req) => req.method === 'PUT' && upload.wait();
  const saving = a.syncNow();
  await upload.entered;
  await edit(a);
  await f.checkout(laptop, true);
  upload.resume();
  assert.equal(await saving, false);
  assert.equal(f.state().status, 'conflict');
  assert.equal(f.state().hasUnsyncedLocalChanges, true);
  await assert.rejects(edit(a));
  assert.equal(f.count(), 1);
  assert.equal(f.count(f.local), 2);
  assert.equal(await a.syncNow({ force: true }), true);
  assert.equal(f.count(), 2);
});

test('dirty phone reopening while laptop holds lease requires explicit reconciliation', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  await a.closeApiWorker({ skipFinalSync: true });
  await f.checkout(laptop, true);
  sync.setPocketPlayModePreference('server');
  await assert.rejects(f.open(), sync.LocalDirtyConflictError);
  sync.setPendingWorldOpenAction(slug, {
    forceCheckout: true,
    resolution: 'use-server',
  });
  await assert.rejects(f.open(), sync.LocalDirtyConflictError);
  assert.equal(f.count(f.local), 1);
  sync.setPendingWorldOpenAction(slug, {
    forceCheckout: true,
    resolution: 'use-server',
    expectedVersion: 1,
  });
  await f.open();
  assert.equal(f.count(f.local), 0);
});

test('rolling backups can be downloaded and restored, with lease/version checks and rollback copy', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  await a.syncNow();
  const { backups, version } = await (await f.call('backups')).json();
  assert.equal(backups.length, 1);
  const id = backups[0].id;
  assert.equal((await f.call('backups?id=../x')).status, 400);
  const download = await f.call(`backups?id=${id}`);
  assert.equal(
    Buffer.from(await download.arrayBuffer())
      .subarray(0, 15)
      .toString(),
    'SQLite format 3',
  );
  const restore = (leaseId, baseVersion) =>
    f.call('restore', {
      method: 'POST',
      body: JSON.stringify({ id, leaseId, baseVersion }),
    });
  assert.equal((await restore('old', version)).status, 409);
  assert.equal((await restore(f.meta().leaseId, 1)).status, 409);
  await client.finishWorldSession(slug, { id, version });
  assert.equal(f.count(), 0);
  assert.equal((await (await f.call('backups')).json()).backups.length, 2);
  await f.open();
  assert.equal(f.count(f.local), 0);
});

test('Tavern refreshes repeatedly and reconciles stale device writes', async (t) => {
  const f = await fixture(t);
  let pulls = 0;
  f.before = (req) => {
    if (req.method === 'GET') {
      pulls++;
    }
  };
  await tavern.syncTavernStateFromServer();
  await tavern.syncTavernStateFromServer();
  assert.equal(pulls, 2);
  const remote = tavern.createDefaultTavernState();
  remote.unlockedAchievements['merchant-guild'] = '2026-01-01';
  remote.villageMerge.bestScore = 2048;
  const put = (state) =>
    fetch('/api/tavern', { method: 'PUT', body: JSON.stringify(state) });
  await put(remote);
  tavern.unlockTavernAchievements(['first-foundations']);
  assert.equal(await tavern.flushPendingTavernSync(), true);
  assert.equal(tavern.getTavernState().villageMerge.bestScore, 2048);
  const legacy = tavern.createDefaultTavernState();
  legacy.villageMerge.bestScore = 64;
  await put(legacy);
  const { state } = await (await fetch('/api/tavern')).json();
  assert.equal(state.villageMerge.bestScore, 2048);
  assert.equal(Object.keys(state.unlockedAchievements).length, 2);
});

test('a lost upload reply can be reconciled without losing subsequent edits', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  f.after = (req) => {
    if (req.method === 'PUT') {
      throw new TypeError('connection lost after commit');
    }
  };
  assert.equal(await a.syncNow(), false);
  assert.equal(f.count(), 1);
  assert.ok(f.meta().pendingUploadId);
  f.after = () => {};
  await edit(a);
  assert.equal(await a.syncNow(), true);
  assert.equal(f.count(), 2);
  assert.equal(f.meta().pendingUploadId, undefined);
});

test('a rejected checkin cannot complete handoff', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  f.before = (req) =>
    req.url.endsWith('/checkin') ? Response.json({ ok: false }) : undefined;
  await assert.rejects(client.finishWorldSession(slug), /took over/);
  assert.equal(client.hasActiveApiWorkerHandle(slug), true);
  await edit(a);
  f.before = () => {};
  await client.finishWorldSession(slug);
  assert.equal(f.count(), 1);
  assert.equal((await f.checkout(laptop)).conflict, false);
});

test('failed restore leaves the current copy playable and the lease intact', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  await assert.rejects(
    client.finishWorldSession(slug, { id: 'v-999999-1.sqlite3', version: 1 }),
  );
  assert.equal(f.count(), 1);
  assert.equal((await f.checkout(laptop)).conflict, true);
  await edit(a);
  assert.equal(await a.syncNow(), true);
  assert.equal(f.count(), 2);
});

test('same slug with a different cached world ID cannot silently load or overwrite', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  await a.closeApiWorker({ skipFinalSync: true });
  sync.setLocalWorldSyncMeta({ ...f.meta(), worldId: 'original-world' });
  await assert.rejects(f.open(), {
    name: 'LocalDirtyConflictError',
    identityMismatch: true,
  });
  assert.equal(f.count(f.local), 1);
  assert.equal(f.count(), 0);
});

test('a stale Tavern revision cannot replace a newer board, even with a later client clock', async (t) => {
  await fixture(t);
  const start = await fetch('/api/tavern');
  const etag = start.headers.get('etag');
  const board = (updatedAt) => ({
    version: 1,
    villageMerge: {
      boardUpdatedAt: updatedAt,
      savedGame: {
        score: updatedAt,
        moveCount: 2,
        nextTileId: 3,
        board: Array.from({ length: 4 }, () => [null, null, null, null]),
      },
    },
  });
  const put = (updatedAt) =>
    fetch('/api/tavern', {
      method: 'PUT',
      headers: { 'If-Match': etag },
      body: JSON.stringify(board(updatedAt)),
    });
  const [phoneSave, laptopSave] = await Promise.all([put(100), put(200)]);
  assert.deepEqual([phoneSave.status, laptopSave.status].sort(), [200, 409]);
  const winner = phoneSave.ok ? 100 : 200;
  const rejected = phoneSave.ok ? laptopSave : phoneSave;
  assert.equal(
    (await rejected.json()).state.villageMerge.boardUpdatedAt,
    winner,
  );
  const response = await fetch('/api/tavern');
  assert.equal(
    (await response.json()).state.villageMerge.savedGame.score,
    winner,
  );
});

test('round trip between independent phone and laptop stores refreshes the old cached database', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  await client.finishWorldSession(slug);
  const phoneDb = f.local;
  f.switchTo(laptop);
  assert.equal(f.meta(), null);
  const b = await f.open();
  assert.equal(f.count(f.local), 1);
  await edit(b);
  await client.finishWorldSession(slug);
  assert.equal(f.count(phoneDb), 1);
  f.switchTo(phone);
  await f.open();
  assert.equal(f.count(f.local), 2);
  assert.equal(f.meta().baseVersion, 3);
  assert.equal(f.state().status, 'synced');
});

test('browser storage failure blocks untracked edits before the worker mutates SQLite', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  window.localStorage.setItem = () => {
    throw new Error('quota exceeded');
  };
  await assert.rejects(edit(a), /browser storage/);
  assert.equal(f.count(f.local), 0);
  assert.equal(f.state().status, 'error');
});

test('takeover during a delayed heartbeat cannot clear the lock', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  const heartbeat = pause();
  f.after = (req) => req.url.endsWith('/heartbeat') && heartbeat.wait();
  const sync = a.syncNow();
  await heartbeat.entered;
  await f.checkout(laptop, true);
  heartbeat.resume();
  assert.equal(await sync, false);
  assert.equal(f.state().status, 'conflict');
});

test('staging validates before replacement and rolls back a failed local import', async (t) => {
  const f = await fixture(t);
  const files = new Map([
    [`/${slug}.sqlite3`, f.local],
    ['/.incoming.sqlite3', `${f.local}.candidate`],
  ]);
  writeFileSync(f.local, readFileSync(f.server));
  sqlite(f.local, (db) => db.exec('INSERT INTO actions DEFAULT VALUES'));
  let writes = 0;
  const pool = {
    getFileNames: () => [...files.keys()],
    exportFile: (name) => readFileSync(files.get(name)),
    importDb: (name, bytes) => {
      const file = files.get(name);
      writeFileSync(file, bytes);
      if (file === f.local && ++writes === 1) {
        throw new Error('Simulated import failure');
      }
    },
    unlink: () => {},
    OpfsSAHPoolDb: class {
      constructor(name) {
        this.db = new DatabaseSync(files.get(name));
      }
      selectValue(sql) {
        return Object.values(this.db.prepare(sql).get())[0];
      }
      close() {
        this.db.close();
      }
    },
  };
  const replace = (worldId = 'world-id') =>
    replaceWorldSnapshot(pool, {
      serverSlug: slug,
      worldId,
      databaseBuffer: Uint8Array.from(readFileSync(f.server)).buffer,
    });
  await assert.rejects(replace(), /different version/);
  sqlite(f.server, (db) => db.exec('PRAGMA user_version = 4089'));
  await assert.rejects(replace('wrong-world'), /different game world/);
  assert.equal(writes, 0);
  await assert.rejects(replace(), /Simulated import failure/);
  assert.equal(f.count(f.local), 1);
  await replace();
  assert.equal(f.count(f.local), 0);
});

test('Tavern handoff resolves legacy boards with equal timestamps and equal-score ties', async (t) => {
  await fixture(t);
  const game = (moveCount, tile) => ({
    board: Array.from({ length: 4 }, (_, row) => [
      row === 0 ? { id: 1, value: tile } : null,
      null,
      null,
      null,
    ]),
    score: 16,
    moveCount,
    nextTileId: 2,
    hasWon: false,
    keepPlaying: false,
    isGameOver: false,
  });
  const remote = tavern.createDefaultTavernState();
  remote.villageMerge.savedGame = game(3, 4);
  await fetch('/api/tavern', { method: 'PUT', body: JSON.stringify(remote) });
  const editBoard = (moveCount, tile) =>
    tavern.updateTavernState((state) => ({
      ...state,
      villageMerge: { ...state.villageMerge, savedGame: game(moveCount, tile) },
    }));
  editBoard(5, 8);
  assert.equal(await tavern.flushPendingTavernSync(), true);
  const { state } = await (await fetch('/api/tavern')).json();
  assert.equal(state.villageMerge.savedGame.moveCount, 5);
  editBoard(5, 4);
  assert.equal(await tavern.flushPendingTavernSync(), true);
  assert.equal(
    tavern.getTavernState().villageMerge.savedGame.board[0][0].value,
    8,
  );
});

test('auto-handoff flushes an active dirty local session before giving the new device the latest save', async (t) => {
  const f = await fixture(t);
  const a = await f.open();
  await edit(a);
  assert.equal(f.count(), 0);
  assert.equal(f.meta().dirty, true);

  const result = await f.manager.checkoutWorld(slug, {
    ...laptop,
    handoff: true,
  });
  assert.equal(result.conflict, false);
  assert.equal(result.handedOffFrom, phone.deviceName);
  assert.equal(result.version, 2);
  assert.equal(f.count(), 1);
  assert.equal(f.state().status, 'conflict');
  assert.equal(f.state().hasUnsyncedLocalChanges, false);
  assert.equal(f.meta().dirty, false);
});

test('hidden clean tab auto-yields its lease so another device can open with zero conflict', async (t) => {
  const f = await fixture(t);
  await f.open();
  assert.ok((await f.manager.getWorld(slug)).lease);

  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: 'hidden',
  });
  document.dispatchEvent(new Event('visibilitychange'));
  const yieldTimer = f.timers.get(sync.POCKET_HIDDEN_YIELD_DELAY_MS);
  assert.equal(typeof yieldTimer, 'function');
  yieldTimer();
  await new Promise((resolve) => setTimeout(resolve, 25));

  assert.equal((await f.manager.getWorld(slug)).lease, undefined);
  assert.equal(f.state().status, 'synced');
  const next = await f.checkout(laptop);
  assert.equal(next.conflict, false);

  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: 'visible',
  });
});

test('clean pagehide releases the lease immediately via keepalive checkin', async (t) => {
  const f = await fixture(t);
  await f.open();
  assert.ok((await f.manager.getWorld(slug)).lease);

  window.dispatchEvent(new Event('pagehide'));
  await new Promise((resolve) => setTimeout(resolve, 25));

  assert.equal((await f.manager.getWorld(slug)).lease, undefined);
  assert.equal((await f.checkout(laptop)).conflict, false);
});

test('clean laptop opening while phone is active triggers automatic handoff with zero conflict', async (t) => {
  const f = await fixture(t);
  await f.checkout(phone);
  f.switchTo(laptop);
  const b = await f.open();
  assert.equal(f.state().status, 'synced');
  assert.equal(
    (await f.manager.getWorld(slug)).lease?.deviceId,
    laptop.deviceId,
  );
  await b.closeApiWorker();
});

test('Tavern achievement checks wait for server hydration and accept weak ETags', async (t) => {
  const f = await fixture(t);
  const remote = tavern.createDefaultTavernState();
  remote.unlockedAchievements['first-foundations'] = '2026-12-13T00:00:00.000Z';
  remote.seenAchievements = ['first-foundations'];
  await fetch('/api/tavern', { method: 'PUT', body: JSON.stringify(remote) });

  // Fresh mobile session: localStorage is empty and server hasn't synced yet.
  assert.equal(tavern.isTavernReadyForAchievementChecks(), false);

  // If the initial pull fails, readiness stays false so existing progress does
  // not re-trigger unlock notifications against empty browser storage.
  f.before = (req) => {
    if (req.url.endsWith('/api/tavern')) {
      return new Response('unavailable', { status: 503 });
    }
  };
  await tavern.syncTavernStateFromServer();
  assert.equal(tavern.isTavernReadyForAchievementChecks(), false);
  f.before = () => {};

  // Once the pull succeeds, server achievements are hydrated before checks run.
  await tavern.syncTavernStateFromServer();
  assert.equal(tavern.isTavernReadyForAchievementChecks(), true);
  assert.equal(
    tavern.getTavernState().unlockedAchievements['first-foundations'],
    '2026-12-13T00:00:00.000Z',
  );

  // Proxies that weaken ETags (W/"...") must still allow conditional PUTs.
  const latest = await fetch('/api/tavern');
  const weakEtag = `W/${latest.headers.get('ETag')}`;
  const updated = {
    ...tavern.getTavernState(),
    unlockedAchievements: {
      ...tavern.getTavernState().unlockedAchievements,
      'merchant-guild': '2026-12-14T00:00:00.000Z',
    },
  };
  const putRes = await fetch('/api/tavern', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'If-Match': weakEtag,
    },
    body: JSON.stringify(updated),
  });
  assert.equal(putRes.status, 200);
});
