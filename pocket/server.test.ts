import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { Store } from '../apps/remote-api/src/store.ts';
import { loadPocketConfig, sameOriginPlaceholderBaseUrl } from './config.ts';
import { createPocketHandler } from './handler.ts';
import { parseHeaders, parseRedirects } from './static.ts';
import { WorldManager } from './worlds.ts';

const createTempFixture = async () => {
  const root = await mkdtemp(join(tmpdir(), 'pillage-first-pocket-test-'));
  const clientDir = join(root, 'client');
  const dataDir = join(root, 'data');

  await mkdir(join(clientDir, 'assets'), { recursive: true });
  await mkdir(join(clientDir, 'game-worlds'), { recursive: true });
  await mkdir(join(clientDir, 'not-found'), { recursive: true });
  await mkdir(join(clientDir, 'bugs'), { recursive: true });
  await mkdir(
    join(clientDir, 'game', 'server-slug', 'village-slug', 'resources'),
    { recursive: true },
  );
  await mkdir(dataDir, { recursive: true });

  await writeFile(join(clientDir, 'index.html'), '<h1>Home</h1>', 'utf8');
  await writeFile(
    join(clientDir, '__spa-fallback.html'),
    '<h1>SPA Fallback</h1>',
    'utf8',
  );
  await writeFile(
    join(clientDir, 'game-worlds', 'index.html'),
    '<h1>Worlds</h1>',
    'utf8',
  );
  await writeFile(
    join(clientDir, 'bugs', 'index.html'),
    '<h1>Bugs</h1>',
    'utf8',
  );
  await writeFile(
    join(clientDir, 'not-found', 'index.html'),
    '<h1>Not Found</h1>',
    'utf8',
  );
  await writeFile(
    join(
      clientDir,
      'game',
      'server-slug',
      'village-slug',
      'resources',
      'index.html',
    ),
    '<h1>Resources Page</h1>',
    'utf8',
  );
  await writeFile(
    join(clientDir, 'assets', 'sqlite3.wasm'),
    Buffer.from([0x00, 0x61, 0x73, 0x6d]),
  );
  await writeFile(
    join(clientDir, 'assets', 'app.js'),
    'console.log("ok");',
    'utf8',
  );
  await writeFile(join(clientDir, 'sw.js'), '// service worker', 'utf8');
  await writeFile(
    join(clientDir, 'build.json'),
    JSON.stringify({ buildId: 'test', version: '0.1.0' }),
    'utf8',
  );
  await writeFile(
    join(clientDir, '_headers'),
    await readFile(
      new URL('../apps/web/public/_headers', import.meta.url),
      'utf8',
    ),
    'utf8',
  );
  await writeFile(
    join(clientDir, '_redirects'),
    await readFile(
      new URL('../apps/web/public/_redirects', import.meta.url),
      'utf8',
    ),
    'utf8',
  );

  return {
    clientDir,
    cleanup: () => rm(root, { force: true, recursive: true }),
    dataDir,
    root,
  };
};

test('loadPocketConfig defaults to 0.0.0.0:8080 and persists generated secrets in DATA_DIR', async () => {
  const { cleanup, dataDir, clientDir } = await createTempFixture();

  try {
    const first = await loadPocketConfig(
      { DATA_DIR: dataDir },
      { appDirectory: '/app', clientDir },
    );

    assert.equal(first.host, '0.0.0.0');
    assert.equal(first.port, 8080);
    assert.equal(first.dataDir, dataDir);
    assert.equal(first.rewriteSameOriginUrls, true);
    assert.equal(first.usedGeneratedApiToken, true);
    assert.ok(first.apiConfig.apiToken.length >= 32);
    assert.ok(first.apiConfig.uploadUrlSecret.length >= 32);

    const second = await loadPocketConfig(
      { DATA_DIR: dataDir },
      { appDirectory: '/app', clientDir },
    );

    assert.equal(second.apiConfig.apiToken, first.apiConfig.apiToken);
    assert.equal(
      second.apiConfig.uploadUrlSecret,
      first.apiConfig.uploadUrlSecret,
    );
  } finally {
    await cleanup();
  }
});

test('loadPocketConfig rejects short secrets and honors explicit PUBLIC_BASE_URL', async () => {
  const { cleanup, dataDir, clientDir } = await createTempFixture();

  try {
    await assert.rejects(
      () =>
        loadPocketConfig(
          { API_TOKEN: 'too-short', DATA_DIR: dataDir },
          { appDirectory: '/app', clientDir },
        ),
      /at least 32 characters/u,
    );

    const validSecret = 'a'.repeat(40);
    const configured = await loadPocketConfig(
      {
        ALLOWED_ORIGIN: 'https://a.example, https://b.example',
        API_TOKEN: validSecret,
        DATA_DIR: dataDir,
        HOST: '127.0.0.1',
        PORT: '9090',
        PUBLIC_BASE_URL: 'https://pillage.example',
        UPLOAD_URL_SECRET: validSecret,
      },
      { appDirectory: '/app', clientDir },
    );

    assert.equal(configured.host, '127.0.0.1');
    assert.equal(configured.port, 9090);
    assert.equal(configured.rewriteSameOriginUrls, false);
    assert.equal(configured.usedGeneratedApiToken, false);
    assert.equal(
      configured.apiConfig.publicBaseUrl,
      'https://pillage.example/',
    );
    assert.deepEqual(configured.apiConfig.allowedOrigins, [
      'https://a.example',
      'https://b.example',
    ]);
  } finally {
    await cleanup();
  }
});

test('static handler serves assets, MIME types, _headers cache rules, _redirects SPA routes, and blocks traversal', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();

  try {
    const handler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: () =>
        new Response(JSON.stringify({ status: 'ok' }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        }),
      rewriteSameOriginUrls: true,
    });

    // Health endpoint
    const health = await handler(new Request('http://127.0.0.1:8080/health'));
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    // Root HTML
    const home = await handler(new Request('http://127.0.0.1:8080/'));
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type') ?? '', /text\/html/u);
    assert.equal(home.headers.get('cache-control'), 'no-cache');
    assert.equal(await home.text(), '<h1>Home</h1>');

    // WASM MIME type + immutable cache control from _headers
    const wasm = await handler(
      new Request('http://127.0.0.1:8080/assets/sqlite3.wasm'),
    );
    assert.equal(wasm.status, 200);
    assert.equal(wasm.headers.get('content-type'), 'application/wasm');
    assert.equal(
      wasm.headers.get('cache-control'),
      'public, max-age=31536000, immutable',
    );

    // /build.json no-store
    const buildJson = await handler(
      new Request('http://127.0.0.1:8080/build.json'),
    );
    assert.equal(buildJson.status, 200);
    assert.equal(buildJson.headers.get('cache-control'), 'no-store');

    // /sw.js no-cache
    const sw = await handler(new Request('http://127.0.0.1:8080/sw.js'));
    assert.equal(sw.status, 200);
    assert.equal(sw.headers.get('cache-control'), 'no-cache');

    // Dynamic game splat route matches pre-rendered template
    const gameResources = await handler(
      new Request('http://127.0.0.1:8080/game/my-world/capital/resources'),
    );
    assert.equal(gameResources.status, 200);
    assert.equal(await gameResources.text(), '<h1>Resources Page</h1>');

    // Unmatched /game/* route uses __spa-fallback.html
    const gameFallback = await handler(
      new Request('http://127.0.0.1:8080/game/my-world/some-new-route'),
    );
    assert.equal(gameFallback.status, 200);
    assert.equal(await gameFallback.text(), '<h1>SPA Fallback</h1>');

    // /not-found returns 404!
    const notFound = await handler(
      new Request('http://127.0.0.1:8080/not-found'),
    );
    assert.equal(notFound.status, 404);
    assert.equal(await notFound.text(), '<h1>Not Found</h1>');

    // Unknown public route returns 404
    const unknown = await handler(
      new Request('http://127.0.0.1:8080/does-not-exist'),
    );
    assert.equal(unknown.status, 404);

    // Direct access to _redirects and _headers is blocked
    const redirectsFile = await handler(
      new Request('http://127.0.0.1:8080/_redirects'),
    );
    assert.equal(redirectsFile.status, 404);

    // Path traversal is blocked
    const traversal = await handler(
      new Request('http://127.0.0.1:8080/%2e%2e/data/pocket-secrets.json'),
    );
    assert.equal(traversal.status, 404);

    // HEAD works without returning a body
    const headRes = await handler(
      new Request('http://127.0.0.1:8080/assets/app.js', { method: 'HEAD' }),
    );
    assert.equal(headRes.status, 200);
    assert.equal(await headRes.text(), '');
  } finally {
    await cleanup();
  }
});

test('API handler enforces same-origin CSRF protection, body size bounds, and rewrites signed upload URLs', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();

  try {
    const handler = createPocketHandler({
      allowedOrigins: ['https://trusted.example'],
      clientDir,
      dataDir,
      remoteApiFetch: async (request) => {
        const url = new URL(request.url);
        if (url.pathname === '/api/game-worlds' && request.method === 'POST') {
          return new Response(
            JSON.stringify({
              chunkUrlTemplate: `${sameOriginPlaceholderBaseUrl}/api/uploads/u1/chunks/{chunkIndex}?expires=999&signature=sig`,
              completeUrl: `${sameOriginPlaceholderBaseUrl}/api/uploads/u1/complete?expires=999&signature=sig`,
              worldId: 'w1',
            }),
            {
              headers: { 'Content-Type': 'application/json' },
              status: 201,
            },
          );
        }
        return new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        });
      },
      rewriteSameOriginUrls: true,
    });

    // Cross-origin POST rejected
    const blocked = await handler(
      new Request('http://localhost:8080/api/reports', {
        body: JSON.stringify({ description: 'x', title: 'y' }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        method: 'POST',
      }),
    );
    assert.equal(blocked.status, 403);

    // Explicitly allowed origin succeeds
    const allowed = await handler(
      new Request('http://localhost:8080/api/reports', {
        body: JSON.stringify({ description: 'x', title: 'y' }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://trusted.example',
        },
        method: 'POST',
      }),
    );
    assert.equal(allowed.status, 200);

    // Oversized JSON body rejected with 413
    const oversized = await handler(
      new Request('http://localhost:8080/api/reports', {
        body: 'x'.repeat(70 * 1024),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );
    assert.equal(oversized.status, 413);

    // Same-origin reservation rewrites placeholder origin to forwarded origin
    const reserved = await handler(
      new Request('http://127.0.0.1:8080/api/game-worlds', {
        body: JSON.stringify({ filename: 'world.sqlite3', size: 1024 }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://my-pocket.example',
          'X-Forwarded-Host': 'my-pocket.example',
          'X-Forwarded-Proto': 'https',
        },
        method: 'POST',
      }),
    );
    assert.equal(reserved.status, 201);
    const body = (await reserved.json()) as {
      chunkUrlTemplate: string;
      completeUrl: string;
    };
    assert.equal(
      body.chunkUrlTemplate,
      'https://my-pocket.example/api/uploads/u1/chunks/{chunkIndex}?expires=999&signature=sig',
    );
    assert.equal(
      body.completeUrl,
      'https://my-pocket.example/api/uploads/u1/complete?expires=999&signature=sig',
    );
  } finally {
    await cleanup();
  }
});

test('HTTP server binds to ephemeral port and serves /health and static routes', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();

  const handler = createPocketHandler({
    clientDir,
    dataDir,
    remoteApiFetch: () =>
      new Response(JSON.stringify({ status: 'ok' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    rewriteSameOriginUrls: true,
  });

  const server = createServer(async (req, res) => {
    const address = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${address.port}${req.url ?? '/'}`;
    const response = await handler(new Request(url, { method: req.method }));
    res.statusCode = response.status;
    for (const [key, value] of response.headers.entries()) {
      res.setHeader(key, value);
    }
    const body = Buffer.from(await response.arrayBuffer());
    res.end(body);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address() as AddressInfo;
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });

    const pageRes = await fetch(`http://127.0.0.1:${port}/game-worlds`);
    assert.equal(pageRes.status, 200);
    assert.equal(await pageRes.text(), '<h1>Worlds</h1>');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await cleanup();
  }
});

test('remote-api Store persists SQLite metadata and uploads under DATA_DIR across restarts', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();

  try {
    const config = await loadPocketConfig(
      { DATA_DIR: dataDir },
      { appDirectory: '/app', clientDir },
    );

    const store1 = await Store.create(config.apiConfig.dataDirectory);
    const report = store1.createReport({
      contact: null,
      description: 'Persisted across container restart',
      title: 'Pocket persistence check',
      uploadExpiresAt: null,
      writeTokenHash: 'hash-value',
    });
    const world = store1.createWorld(null, 'world-hash');
    store1.close();

    const store2 = await Store.create(config.apiConfig.dataDirectory);
    try {
      const persistedReport = store2.getReport(report.id);
      const persistedWorld = store2.getWorld(world.id);
      assert.equal(persistedReport?.title, 'Pocket persistence check');
      assert.equal(persistedWorld?.id, world.id);
    } finally {
      store2.close();
    }
  } finally {
    await cleanup();
  }
});

test('parseRedirects and parseHeaders parse upstream Netlify config cleanly', async () => {
  const redirects = parseRedirects(
    await readFile(
      new URL('../apps/web/public/_redirects', import.meta.url),
      'utf8',
    ),
  );
  const headers = parseHeaders(
    await readFile(
      new URL('../apps/web/public/_headers', import.meta.url),
      'utf8',
    ),
  );

  assert.ok(redirects.length > 20);
  assert.ok(headers.length > 10);
});

const createTestEngineWorkerScript = async (root: string): Promise<string> => {
  const scriptPath = join(root, 'mock-engine-worker.mjs');
  await writeFile(
    scriptPath,
    `
import { randomUUID } from 'node:crypto';
import { renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';

const createServersTable = (db) => {
  db.exec(\`
    CREATE TABLE IF NOT EXISTS servers (
      id TEXT PRIMARY KEY,
      version TEXT NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      seed TEXT NOT NULL,
      speed INTEGER NOT NULL,
      culture_points_requirement_speed INTEGER NOT NULL DEFAULT 1,
      map_size INTEGER NOT NULL,
      player_name TEXT NOT NULL,
      player_tribe TEXT NOT NULL
    ) STRICT;
  \`);
};

const readServer = (db) => {
  const row = db.prepare('SELECT * FROM servers LIMIT 1;').get();
  return {
    id: row.id,
    version: row.version,
    name: row.name,
    slug: row.slug,
    createdAt: row.created_at,
    seed: row.seed,
    configuration: {
      mapSize: row.map_size,
      speed: row.speed,
      culturePointsRequirementSpeed: row.culture_points_requirement_speed,
    },
    playerConfiguration: {
      name: row.player_name,
      tribe: row.player_tribe,
    },
  };
};

if (workerData.mode === 'create') {
  const tmp = workerData.filePath + '.tmp';
  const db = new DatabaseSync(tmp);
  createServersTable(db);
  parentPort.postMessage({ type: 'progress' });
  const s = workerData.server;
  db.prepare(
    'INSERT INTO servers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    s.id, s.version, s.name, s.slug, s.createdAt, s.seed,
    s.configuration.speed, s.configuration.culturePointsRequirementSpeed,
    s.configuration.mapSize, s.playerConfiguration.name, s.playerConfiguration.tribe
  );
  parentPort.postMessage({ type: 'progress' });
  db.close();
  renameSync(tmp, workerData.filePath);
  parentPort.postMessage({ type: 'result', server: s });
} else if (workerData.mode === 'import') {
  const db = new DatabaseSync(workerData.stagedPath);
  const existing = readServer(db);
  const existingSet = new Set(workerData.existingSlugs);
  if (!workerData.preserveSlug || existingSet.has(existing.slug)) {
    const id = randomUUID();
    const slug = 's-' + id.slice(0, 4);
    db.prepare('UPDATE servers SET id = ?, slug = ?').run(id, slug);
  }
  const server = readServer(db);
  const dest = join(workerData.worldsDir, server.slug + '.sqlite3');
  db.prepare('VACUUM INTO ?').run(dest);
  db.close();
  rmSync(workerData.stagedPath, { force: true });
  parentPort.postMessage({ type: 'result', server });
} else if (workerData.mode === 'open') {
  const db = new DatabaseSync(workerData.filePath);
  db.exec('PRAGMA journal_mode = WAL;');
  const server = readServer(db);
  let wakeCount = 0;
  parentPort.postMessage({ type: 'ready', server });
  parentPort.on('message', (msg) => {
    if (msg.type === 'wake') {
      wakeCount += 1;
    } else if (msg.type === 'rpc') {
      if (msg.url === '/server') {
        parentPort.postMessage({ type: 'rpc-result', id: msg.id, data: readServer(db) });
      } else if (msg.url === '/wake-count') {
        parentPort.postMessage({ type: 'rpc-result', id: msg.id, data: { wakeCount } });
      } else if (msg.url === '/server/database') {
        const bytes = new Uint8Array([1, 2, 3, 4]);
        parentPort.postMessage({ type: 'rpc-result', id: msg.id, data: bytes, binary: true }, [bytes.buffer]);
      } else if (msg.url === '/notify') {
        parentPort.postMessage({ type: 'notification', event: { eventKey: 'event:resolved', type: 'buildingUpgrade' } });
        parentPort.postMessage({ type: 'rpc-result', id: msg.id, data: { ok: true } });
      } else {
        parentPort.postMessage({ type: 'rpc-error', id: msg.id, error: { name: 'Error', message: 'Unknown route' } });
      }
    } else if (msg.type === 'export') {
      db.prepare('VACUUM INTO ?').run(msg.destPath);
      parentPort.postMessage({ type: 'export-done', id: msg.id });
    } else if (msg.type === 'close') {
      db.exec('PRAGMA main.wal_checkpoint(TRUNCATE);');
      db.close();
      parentPort.postMessage({ type: 'closed', id: msg.id });
      process.exit(0);
    }
  });
}
`,
    'utf8',
  );
  return scriptPath;
};

test('WorldManager persists worlds under DATA_DIR/worlds across restarts, supports RPC, SSE, export, duplicate, import migration, and CSRF protection', async () => {
  const { cleanup, clientDir, dataDir, root } = await createTempFixture();
  const workerScriptPath = await createTestEngineWorkerScript(root);
  const manager = new WorldManager({
    dataDir,
    idleTimeoutMs: 60_000,
    maxFileBytes: 10 * 1024 * 1024,
    workerScriptPath,
  });

  const handler = createPocketHandler({
    clientDir,
    dataDir,
    remoteApiFetch: () => new Response('not found', { status: 404 }),
    rewriteSameOriginUrls: true,
    worldsHandler: (req, url) => manager.handleRequest(req, url),
  });

  const sampleServer = {
    configuration: {
      culturePointsRequirementSpeed: 1,
      mapSize: 100,
      speed: 3,
    },
    createdAt: 1_700_000_000_000,
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Ironhold',
    playerConfiguration: {
      name: 'Chief',
      tribe: 'gauls',
    },
    seed: 'abc1234567',
    slug: 's-1111',
    version: '0.4.88',
  };

  try {
    // 1. Cross-origin POST to /api/worlds is blocked
    const csrfBlocked = await handler(
      new Request('http://localhost:8080/api/worlds', {
        body: JSON.stringify(sampleServer),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        method: 'POST',
      }),
    );
    assert.equal(csrfBlocked.status, 403);

    // 2. Create world streams NDJSON progress and result
    const createRes = await handler(
      new Request('http://localhost:8080/api/worlds', {
        body: JSON.stringify(sampleServer),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );
    assert.equal(createRes.status, 200);
    const lines = (await createRes.text())
      .trim()
      .split('\n')
      .map(
        (line) =>
          JSON.parse(line) as { type: string; server?: { slug: string } },
      );
    assert.equal(lines.filter((l) => l.type === 'progress').length, 2);
    assert.equal(lines.at(-1)?.type, 'result');
    assert.equal(lines.at(-1)?.server?.slug, 's-1111');

    // 3. List worlds returns created world from /data/worlds
    const listRes = await handler(
      new Request('http://localhost:8080/api/worlds'),
    );
    assert.equal(listRes.status, 200);
    const listed = (await listRes.json()) as {
      worlds: { slug: string; name: string }[];
    };
    assert.equal(listed.worlds.length, 1);
    assert.equal(listed.worlds[0].slug, 's-1111');
    assert.equal(listed.worlds[0].name, 'Ironhold');

    // 4. Open world & run JSON + binary RPC
    const openRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/open', {
        headers: { Origin: 'http://localhost:8080' },
        method: 'POST',
      }),
    );
    assert.equal(openRes.status, 200);

    const rpcRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/rpc', {
        body: JSON.stringify({
          body: null,
          context: { playerId: 1 },
          method: 'GET',
          url: '/server',
        }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );
    assert.equal(rpcRes.status, 200);
    const rpcBody = (await rpcRes.json()) as { data: { name: string } };
    assert.equal(rpcBody.data.name, 'Ironhold');

    const binaryRpcRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/rpc', {
        body: JSON.stringify({
          body: null,
          context: { playerId: 1 },
          method: 'GET',
          url: '/server/database',
        }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );
    assert.equal(binaryRpcRes.status, 200);
    assert.equal(
      binaryRpcRes.headers.get('content-type'),
      'application/octet-stream',
    );
    assert.deepEqual(
      new Uint8Array(await binaryRpcRes.arrayBuffer()),
      new Uint8Array([1, 2, 3, 4]),
    );

    // 5. SSE stream receives worker notifications
    const sseAbort = new AbortController();
    const sseRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/events', {
        signal: sseAbort.signal,
      }),
    );
    assert.equal(sseRes.status, 200);
    assert.match(
      sseRes.headers.get('content-type') ?? '',
      /text\/event-stream/u,
    );
    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    const firstChunk = decoder.decode((await reader.read()).value);
    assert.match(firstChunk, /: connected/u);

    // Trigger notification via RPC
    await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/rpc', {
        body: JSON.stringify({
          body: null,
          context: { playerId: 1 },
          method: 'POST',
          url: '/notify',
        }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );

    const eventChunk = decoder.decode((await reader.read()).value);
    assert.match(eventChunk, /"eventKey":"event:resolved"/u);
    sseAbort.abort();
    await reader.cancel();

    // Re-opening and subscribing sends wake signals to flush due events in an active worker
    const wakeCountRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/rpc', {
        body: JSON.stringify({
          body: null,
          context: { playerId: 1 },
          method: 'GET',
          url: '/wake-count',
        }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );
    assert.equal(wakeCountRes.status, 200);
    const wakeCountBody = (await wakeCountRes.json()) as {
      data: { wakeCount: number };
    };
    assert.ok(wakeCountBody.data.wakeCount >= 2);

    // 6. Export live open world via VACUUM INTO
    const exportRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/export'),
    );
    assert.equal(exportRes.status, 200);
    const exportedBytes = Buffer.from(await exportRes.arrayBuffer());
    assert.equal(
      exportedBytes.subarray(0, 15).toString('ascii'),
      'SQLite format 3',
    );

    // 7. Re-importing with preserveSlug=1 is idempotent (same ID does not duplicate)
    const idempotentImportRes = await handler(
      new Request(
        'http://localhost:8080/api/worlds/import?preserveSlug=1&lastOpenedAt=1700000001000',
        {
          body: exportedBytes,
          headers: {
            'Content-Type': 'application/vnd.sqlite3',
            Origin: 'http://localhost:8080',
          },
          method: 'POST',
        },
      ),
    );
    assert.equal(idempotentImportRes.status, 200);
    const idempotentBody = (await idempotentImportRes.json()) as {
      alreadyExisted: boolean;
      server: { slug: string };
    };
    assert.equal(idempotentBody.alreadyExisted, true);
    assert.equal(idempotentBody.server.slug, 's-1111');

    // 8. Non-SQLite import rejected with 415
    const badImport = await handler(
      new Request('http://localhost:8080/api/worlds/import', {
        body: Buffer.from('not a sqlite file at all'),
        headers: {
          'Content-Type': 'application/vnd.sqlite3',
          Origin: 'http://localhost:8080',
        },
        method: 'POST',
      }),
    );
    assert.equal(badImport.status, 415);

    // 9. Duplicate creates a fresh world with a new slug
    const dupRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111/duplicate', {
        headers: { Origin: 'http://localhost:8080' },
        method: 'POST',
      }),
    );
    assert.equal(dupRes.status, 201);
    const dupBody = (await dupRes.json()) as { server: { slug: string } };
    assert.notEqual(dupBody.server.slug, 's-1111');

    // 10. Delete original, then verify fresh WorldManager sees persisted duplicate after restart
    const delRes = await handler(
      new Request('http://localhost:8080/api/worlds/s-1111', {
        headers: { Origin: 'http://localhost:8080' },
        method: 'DELETE',
      }),
    );
    assert.equal(delRes.status, 200);
    await manager.closeAll();

    const restartedManager = new WorldManager({
      dataDir,
      workerScriptPath,
    });
    const afterRestart = await restartedManager.listWorlds();
    assert.equal(afterRestart.length, 1);
    assert.equal(afterRestart[0].slug, dupBody.server.slug);
    assert.equal(afterRestart[0].name, 'Ironhold');

    // 11. Importing exported backup with preserveSlug=1 restores original slug s-1111
    const restored = await restartedManager.handleRequest(
      new Request('http://localhost:8080/api/worlds/import?preserveSlug=1', {
        body: exportedBytes,
        headers: { 'Content-Type': 'application/vnd.sqlite3' },
        method: 'POST',
      }),
      new URL('http://localhost:8080/api/worlds/import?preserveSlug=1'),
    );
    assert.equal(restored.status, 201);
    const restoredBody = (await restored.json()) as {
      alreadyExisted: boolean;
      server: { slug: string };
    };
    assert.equal(restoredBody.alreadyExisted, false);
    assert.equal(restoredBody.server.slug, 's-1111');
    await restartedManager.closeAll();
  } finally {
    await manager.closeAll();
    await cleanup();
  }
});

test('compression negotiates Accept-Encoding and skips SSE, downloads and tiny bodies', async () => {
  const { negotiateEncoding, isCompressibleContentType } = await import(
    './compression.ts'
  );

  assert.equal(negotiateEncoding(null), null);
  assert.equal(negotiateEncoding('gzip, deflate, br, zstd'), 'br');
  assert.equal(negotiateEncoding('gzip'), 'gzip');
  assert.equal(negotiateEncoding('br;q=0, gzip'), 'gzip');
  assert.equal(negotiateEncoding('br;q=0.5, gzip;q=0.9'), 'gzip');
  assert.equal(negotiateEncoding('identity'), null);
  assert.equal(negotiateEncoding('*'), 'br');

  assert.equal(
    isCompressibleContentType('text/javascript; charset=utf-8'),
    true,
  );
  assert.equal(isCompressibleContentType('application/json'), true);
  assert.equal(isCompressibleContentType('application/wasm'), true);
  assert.equal(isCompressibleContentType('image/svg+xml'), true);
  assert.equal(isCompressibleContentType('text/event-stream'), false);
  assert.equal(isCompressibleContentType('image/png'), false);
  assert.equal(isCompressibleContentType('font/woff2'), false);
  assert.equal(isCompressibleContentType('application/vnd.sqlite3'), false);
});

test('pocket handler compresses static assets (cached) and API JSON with br/gzip', async () => {
  const { brotliDecompressSync, gunzipSync } = await import('node:zlib');
  const { cleanup, clientDir, dataDir } = await createTempFixture();
  const bigScript = `export const data = ${JSON.stringify(
    Array.from({ length: 2000 }, (_, index) => ({
      id: index,
      name: 'village',
    })),
  )};\n`;
  await writeFile(join(clientDir, 'assets', 'big.js'), bigScript, 'utf8');
  await writeFile(join(clientDir, 'assets', 'big.png'), Buffer.alloc(4096, 1));
  const bigJson = JSON.stringify({
    items: Array.from({ length: 1000 }, (_, index) => ({ id: index })),
  });

  try {
    const handler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: (request) => {
        const { pathname } = new URL(request.url);
        if (pathname === '/api/tiny') {
          return new Response('{"ok":true}', {
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(bigJson, {
          headers: { 'Content-Type': 'application/json' },
        });
      },
      rewriteSameOriginUrls: false,
      worldsHandler: (request) => {
        const { pathname } = new URL(request.url);
        if (pathname.endsWith('/events')) {
          return new Response(`data: ${'x'.repeat(4096)}\n\n`, {
            headers: {
              'Cache-Control': 'no-cache, no-transform',
              'Content-Type': 'text/event-stream; charset=utf-8',
            },
          });
        }
        return new Response(bigJson, {
          headers: {
            'Content-Disposition': 'attachment; filename="s-1.sqlite3"',
            'Content-Type': 'application/json',
          },
        });
      },
    });

    const get = (path: string, acceptEncoding?: string) =>
      handler(
        new Request(`http://127.0.0.1:8080${path}`, {
          headers: acceptEncoding ? { 'Accept-Encoding': acceptEncoding } : {},
        }),
      );

    // Static JS: brotli, cached, correct headers and identical payload.
    const brJs = await get('/assets/big.js', 'gzip, deflate, br');
    assert.equal(brJs.status, 200);
    assert.equal(brJs.headers.get('content-encoding'), 'br');
    assert.match(brJs.headers.get('vary') ?? '', /Accept-Encoding/u);
    assert.match(brJs.headers.get('cache-control') ?? '', /immutable/u);
    const brBytes = Buffer.from(await brJs.arrayBuffer());
    assert.equal(Number(brJs.headers.get('content-length')), brBytes.length);
    assert.ok(brBytes.length < bigScript.length / 4);
    assert.equal(brotliDecompressSync(brBytes).toString('utf8'), bigScript);

    const brJsAgain = await get('/assets/big.js', 'br');
    assert.deepEqual(Buffer.from(await brJsAgain.arrayBuffer()), brBytes);

    // Gzip fallback.
    const gzJs = await get('/assets/big.js', 'gzip');
    assert.equal(gzJs.headers.get('content-encoding'), 'gzip');
    assert.equal(
      gunzipSync(Buffer.from(await gzJs.arrayBuffer())).toString('utf8'),
      bigScript,
    );

    // No Accept-Encoding: identity, but still Vary.
    const plainJs = await get('/assets/big.js');
    assert.equal(plainJs.headers.get('content-encoding'), null);
    assert.match(plainJs.headers.get('vary') ?? '', /Accept-Encoding/u);
    assert.equal(await plainJs.text(), bigScript);

    // Images and tiny files are never compressed.
    const png = await get('/assets/big.png', 'br');
    assert.equal(png.headers.get('content-encoding'), null);
    const tinyJs = await get('/assets/app.js', 'br');
    assert.equal(tinyJs.headers.get('content-encoding'), null);
    assert.equal(await tinyJs.text(), 'console.log("ok");');

    // API JSON is stream-compressed.
    const api = await get('/api/game-worlds', 'br');
    assert.equal(api.headers.get('content-encoding'), 'br');
    assert.equal(api.headers.get('content-length'), null);
    assert.equal(
      brotliDecompressSync(Buffer.from(await api.arrayBuffer())).toString(
        'utf8',
      ),
      bigJson,
    );

    const tinyApi = await get('/api/tiny', 'br');
    assert.equal(await tinyApi.text(), '{"ok":true}');

    // SSE and attachments pass through untouched.
    const events = await get('/api/worlds/s-1/events', 'br');
    assert.equal(events.headers.get('content-encoding'), null);
    assert.match(await events.text(), /^data: x+/u);

    const download = await get('/api/worlds/s-1/export', 'br');
    assert.equal(download.headers.get('content-encoding'), null);
    assert.equal(await download.text(), bigJson);
  } finally {
    await cleanup();
  }
});

test('WorldManager supports checkout leases, compressed snapshot download, gzipped snapshot upload, backups, conflicts, and checkin', async () => {
  const { brotliDecompressSync, gzipSync } = await import('node:zlib');
  const { readdir } = await import('node:fs/promises');
  const { cleanup, clientDir, dataDir, root } = await createTempFixture();
  const workerScriptPath = join(root, 'mock-worker-sync.mjs');

  await writeFile(
    workerScriptPath,
    `
import { parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(workerData.filePath);
db.exec(\`
  CREATE TABLE IF NOT EXISTS servers (
    id TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    seed TEXT NOT NULL,
    map_size INTEGER NOT NULL,
    speed INTEGER NOT NULL,
    culture_points_requirement_speed INTEGER NOT NULL,
    player_name TEXT NOT NULL,
    player_tribe TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notes (k TEXT PRIMARY KEY, v TEXT NOT NULL);
\`);

if (workerData.mode === 'create') {
  const s = workerData.server;
  db.prepare(\`
    INSERT INTO servers (id, version, name, slug, created_at, seed, map_size, speed, culture_points_requirement_speed, player_name, player_tribe)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  \`).run(
    s.id, s.version, s.name, s.slug, s.createdAt, s.seed,
    s.configuration.mapSize, s.configuration.speed, s.configuration.culturePointsRequirementSpeed,
    s.playerConfiguration.name, s.playerConfiguration.tribe,
  );
  db.close();
  parentPort.postMessage({ type: 'result', server: s });
} else {

const row = db.prepare('SELECT * FROM servers LIMIT 1;').get();
const server = {
  id: row.id,
  version: row.version,
  name: row.name,
  slug: row.slug,
  createdAt: row.created_at,
  seed: row.seed,
  configuration: {
    mapSize: row.map_size,
    speed: row.speed,
    culturePointsRequirementSpeed: row.culture_points_requirement_speed,
  },
  playerConfiguration: { name: row.player_name, tribe: row.player_tribe },
};
parentPort.postMessage({ type: 'ready', server });

parentPort.on('message', (msg) => {
  if (msg.type === 'rpc') {
    if (msg.method === 'POST') {
      db.prepare('INSERT OR REPLACE INTO notes (k, v) VALUES (?, ?)').run('last', String(msg.body?.val ?? 'ok'));
    }
    parentPort.postMessage({ type: 'rpc-result', id: msg.id, binary: false, data: { ok: true } });
  } else if (msg.type === 'export') {
    db.prepare('VACUUM INTO $dest').run({ $dest: msg.destPath });
    parentPort.postMessage({ type: 'export-done', id: msg.id });
  } else if (msg.type === 'close') {
    db.close();
    parentPort.postMessage({ type: 'closed' });
    process.exit(0);
  }
});
}
`,
    'utf8',
  );

  const manager = new WorldManager({
    dataDir,
    idleTimeoutMs: 60_000,
    leaseTimeoutMs: 120,
    maxSnapshotBackups: 2,
    workerScriptPath,
  });

  const handler = createPocketHandler({
    clientDir,
    dataDir,
    remoteApiFetch: () => new Response('ok'),
    rewriteSameOriginUrls: false,
    worldsHandler: (req, url) => manager.handleRequest(req, url),
  });

  try {
    const server = await manager.createWorld(
      {
        configuration: {
          culturePointsRequirementSpeed: 1,
          mapSize: 100,
          speed: 3,
        },
        createdAt: 1700000000000,
        id: 'sync-world-1',
        name: 'Sync World',
        playerConfiguration: { name: 'Tester', tribe: 'romans' },
        seed: 'sync-seed',
        slug: 's-sync',
        version: '0.1.0',
      },
      () => {},
    );
    assert.equal(server.slug, 's-sync');

    // Device A checks out the world.
    const checkoutA = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/checkout', {
        body: JSON.stringify({ deviceId: 'dev-a', deviceName: 'Laptop A' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(checkoutA.status, 200);
    const bodyA = (await checkoutA.json()) as {
      lease: { deviceId: string; deviceName: string };
      leaseId: string;
      version: number;
    };
    assert.equal(bodyA.lease.deviceName, 'Laptop A');
    assert.equal(bodyA.version, 1);

    // Device B trying to check out without force gets 409 WORLD_CHECKED_OUT.
    const checkoutBConflict = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/checkout', {
        body: JSON.stringify({ deviceId: 'dev-b', deviceName: 'Desktop B' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(checkoutBConflict.status, 409);
    const conflictPayload = (await checkoutBConflict.json()) as {
      code: string;
      lease: { deviceName: string };
    };
    assert.equal(conflictPayload.code, 'WORLD_CHECKED_OUT');
    assert.equal(conflictPayload.lease.deviceName, 'Laptop A');

    // Server mode open & RPC are blocked with 423 while checked out.
    const openBlocked = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/open', {
        method: 'POST',
      }),
    );
    assert.equal(openBlocked.status, 423);

    // Download Brotli-compressed snapshot.
    const snapRes = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/snapshot', {
        headers: { 'Accept-Encoding': 'gzip, br' },
        method: 'GET',
      }),
    );
    assert.equal(snapRes.status, 200);
    assert.equal(snapRes.headers.get('content-encoding'), 'br');
    assert.equal(snapRes.headers.get('x-world-version'), '1');
    const compressedSnap = Buffer.from(await snapRes.arrayBuffer());
    const rawSnap = brotliDecompressSync(compressedSnap);
    assert.equal(
      rawSnap.subarray(0, 16).toString('ascii'),
      'SQLite format 3\u0000',
    );

    // Upload gzipped snapshot back twice to verify versioning & rolling backups.
    const gzSnap = gzipSync(rawSnap, { level: 6 });
    const upload1 = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/snapshot', {
        body: gzSnap,
        headers: {
          'Content-Encoding': 'gzip',
          'Content-Type': 'application/vnd.sqlite3',
          'X-Base-Version': '1',
          'X-Lease-Id': bodyA.leaseId,
        },
        method: 'PUT',
      }),
    );
    assert.equal(upload1.status, 200);
    const uploaded1 = (await upload1.json()) as { version: number };
    assert.equal(uploaded1.version, 2);

    // Stale base version returns 409 VERSION_CONFLICT.
    const staleUpload = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/snapshot', {
        body: gzSnap,
        headers: {
          'Content-Encoding': 'gzip',
          'Content-Type': 'application/vnd.sqlite3',
          'X-Base-Version': '1',
          'X-Lease-Id': bodyA.leaseId,
        },
        method: 'PUT',
      }),
    );
    assert.equal(staleUpload.status, 409);
    assert.equal(
      ((await staleUpload.json()) as { code: string }).code,
      'VERSION_CONFLICT',
    );

    // Invalid payload is rejected with 415 without touching version.
    const badUpload = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/snapshot', {
        body: gzipSync(Buffer.from('not a sqlite database')),
        headers: {
          'Content-Encoding': 'gzip',
          'Content-Type': 'application/vnd.sqlite3',
          'X-Base-Version': '2',
          'X-Lease-Id': bodyA.leaseId,
        },
        method: 'PUT',
      }),
    );
    assert.equal(badUpload.status, 415);

    // Upload v3 and v4, verify backup directory pruned to maxSnapshotBackups (2).
    for (const base of [2, 3]) {
      const res = await handler(
        new Request('http://127.0.0.1:8080/api/worlds/s-sync/snapshot', {
          body: gzSnap,
          headers: {
            'Content-Encoding': 'gzip',
            'Content-Type': 'application/vnd.sqlite3',
            'X-Base-Version': String(base),
            'X-Lease-Id': bodyA.leaseId,
          },
          method: 'PUT',
        }),
      );
      assert.equal(res.status, 200);
    }
    const backupFiles = await readdir(
      join(dataDir, 'worlds', '.backups', 's-sync'),
    );
    assert.equal(backupFiles.length, 2);

    // Heartbeat succeeds for Device A.
    const hbOk = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/heartbeat', {
        body: JSON.stringify({ leaseId: bodyA.leaseId }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(hbOk.status, 200);

    // Device B forces take-over; Device A heartbeat & upload then get 409 LEASE_LOST.
    const takeoverB = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/checkout', {
        body: JSON.stringify({
          deviceId: 'dev-b',
          deviceName: 'Desktop B',
          force: true,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(takeoverB.status, 200);
    const bodyB = (await takeoverB.json()) as {
      leaseId: string;
      version: number;
    };
    assert.equal(bodyB.version, 4);

    const hbLost = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/heartbeat', {
        body: JSON.stringify({ leaseId: bodyA.leaseId }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(hbLost.status, 409);

    // Device B checks in -> server mode open & mutating RPC succeed and bump version.
    const checkinB = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/checkin', {
        body: JSON.stringify({ leaseId: bodyB.leaseId }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(checkinB.status, 200);

    const openNow = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/open', {
        method: 'POST',
      }),
    );
    assert.equal(openNow.status, 200);

    const rpcMutate = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/rpc', {
        body: JSON.stringify({
          body: { val: 'server-edit' },
          context: { playerId: 1 },
          method: 'POST',
          url: '/note',
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(rpcMutate.status, 200);

    const worldMeta = await manager.getWorld('s-sync');
    assert.equal(worldMeta?.syncVersion, 5);
    assert.equal(worldMeta?.lease, undefined);

    // Server-mode single-device lease: Device A opens with deviceId, Device B
    // is blocked on /open and /checkout, lease-events SSE broadcasts takeover.
    const openA = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/open', {
        body: JSON.stringify({ deviceId: 'srv-a', deviceName: 'MacBook' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(openA.status, 200);
    const openBodyA = (await openA.json()) as {
      lease: { deviceName: string; mode: string };
      leaseId: string;
      serverTime: number;
      version: number;
    };
    assert.equal(openBodyA.lease.deviceName, 'MacBook');
    assert.equal(openBodyA.lease.mode, 'server');
    assert.equal(typeof openBodyA.serverTime, 'number');

    // Subscribe to lease-events SSE for Device A.
    const sseController = new AbortController();
    const leaseSseRes = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/lease-events', {
        signal: sseController.signal,
      }),
    );
    assert.equal(leaseSseRes.status, 200);
    assert.match(
      leaseSseRes.headers.get('content-type') ?? '',
      /text\/event-stream/u,
    );
    const sseReader = leaseSseRes.body!.getReader();
    const decoder = new TextDecoder();
    const firstChunk = await sseReader.read();
    const firstFrame = decoder.decode(firstChunk.value);
    assert.match(firstFrame, /"type":"lease-changed"/u);
    assert.match(firstFrame, /"deviceName":"MacBook"/u);

    // Device A RPC with its own X-Lease-Id succeeds.
    const rpcAOk = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/rpc', {
        body: JSON.stringify({
          body: { val: 'from-a' },
          context: { playerId: 1 },
          method: 'POST',
          url: '/note',
        }),
        headers: {
          'Content-Type': 'application/json',
          'X-Lease-Id': openBodyA.leaseId,
        },
        method: 'POST',
      }),
    );
    assert.equal(rpcAOk.status, 200);

    // Device B without force is blocked on both /open (423) and /checkout (409).
    const openBBlocked = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/open', {
        body: JSON.stringify({ deviceId: 'srv-b', deviceName: 'Phone' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(openBBlocked.status, 423);

    // Device B forces takeover via /checkout -> lease-events SSE immediately notifies Device A.
    const takeoverPhone = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/checkout', {
        body: JSON.stringify({
          deviceId: 'srv-b',
          deviceName: 'Phone',
          force: true,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(takeoverPhone.status, 200);
    const phoneCheckout = (await takeoverPhone.json()) as {
      leaseId: string;
      version: number;
    };

    const secondChunk = await sseReader.read();
    const secondFrame = decoder.decode(secondChunk.value);
    assert.match(secondFrame, /"deviceName":"Phone"/u);
    sseController.abort();
    await sseReader.cancel().catch(() => {});

    // Device A RPC now rejected with 423 and Phone's lease metadata.
    const rpcADisplaced = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/rpc', {
        body: JSON.stringify({
          body: null,
          context: { playerId: 1 },
          method: 'GET',
          url: '/note',
        }),
        headers: {
          'Content-Type': 'application/json',
          'X-Lease-Id': openBodyA.leaseId,
        },
        method: 'POST',
      }),
    );
    assert.equal(rpcADisplaced.status, 423);

    // Heartbeat with mismatched baseVersion returns 409 VERSION_CONFLICT.
    const hbStaleVersion = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/heartbeat', {
        body: JSON.stringify({
          baseVersion: 1,
          leaseId: phoneCheckout.leaseId,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(hbStaleVersion.status, 409);
    assert.equal(
      ((await hbStaleVersion.json()) as { code: string }).code,
      'VERSION_CONFLICT',
    );

    // Waiting past leaseTimeoutMs (120ms) still preserves ownerLeaseId on
    // /lease-events so the phone reconnecting after offline does NOT falsely
    // lock itself out, and lets Phone renew cleanly if nobody else took over.
    await new Promise((resolve) => setTimeout(resolve, 160));
    const expiredSseController = new AbortController();
    const expiredSseRes = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/lease-events', {
        signal: expiredSseController.signal,
      }),
    );
    assert.equal(expiredSseRes.status, 200);
    const expiredReader = expiredSseRes.body!.getReader();
    const expiredChunk = await expiredReader.read();
    const expiredFrame = decoder.decode(expiredChunk.value);
    assert.match(expiredFrame, /"leaseId":null/u);
    assert.match(
      expiredFrame,
      new RegExp(`"ownerLeaseId":"${phoneCheckout.leaseId}"`, 'u'),
    );
    assert.match(expiredFrame, /"ownerDeviceName":"Phone"/u);
    expiredSseController.abort();
    await expiredReader.cancel().catch(() => {});

    const hbRenewAfterIdle = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/heartbeat', {
        body: JSON.stringify({
          baseVersion: phoneCheckout.version,
          leaseId: phoneCheckout.leaseId,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(hbRenewAfterIdle.status, 200);

    // If MacBook takes over and then its lease also expires, Phone's heartbeat
    // still returns 409 LEASE_LOST with ownerDeviceName: 'MacBook'.
    const macTakeover = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/checkout', {
        body: JSON.stringify({
          deviceId: 'srv-a',
          deviceName: 'MacBook',
          force: true,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(macTakeover.status, 200);
    await new Promise((resolve) => setTimeout(resolve, 160));
    const phoneAfterMacExpired = await handler(
      new Request('http://127.0.0.1:8080/api/worlds/s-sync/heartbeat', {
        body: JSON.stringify({
          baseVersion: phoneCheckout.version,
          leaseId: phoneCheckout.leaseId,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );
    assert.equal(phoneAfterMacExpired.status, 409);
    const displacedPayload = (await phoneAfterMacExpired.json()) as {
      code: string;
      ownerDeviceName?: string;
    };
    assert.equal(displacedPayload.code, 'LEASE_LOST');
    assert.equal(displacedPayload.ownerDeviceName, 'MacBook');
  } finally {
    await manager.closeAll();
    await cleanup();
  }
});

test('GET /api/assets-manifest lists gameplay and full-res illustrations while excluding sourcemaps', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();
  await mkdir(join(clientDir, 'illustrations', 'full'), { recursive: true });
  await mkdir(join(clientDir, 'graphic-packs', 'default'), { recursive: true });
  await writeFile(
    join(clientDir, 'assets', 'app.js.map'),
    '{"version":3}',
    'utf8',
  );
  await writeFile(
    join(clientDir, 'illustrations', 'valley-backdrop.jpg'),
    Buffer.alloc(128, 1),
  );
  await writeFile(
    join(clientDir, 'illustrations', 'full', 'building-main.webp'),
    Buffer.alloc(256, 2),
  );
  await writeFile(
    join(clientDir, 'graphic-packs', 'default', 'tile.avif'),
    Buffer.alloc(64, 3),
  );
  await writeFile(
    join(clientDir, 'react-icons-sprite-abc.svg'),
    '<svg></svg>',
    'utf8',
  );

  try {
    const handler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: () => new Response('ok'),
      rewriteSameOriginUrls: false,
    });

    const res = await handler(
      new Request('http://127.0.0.1:8080/api/assets-manifest'),
    );
    assert.equal(res.status, 200);
    const manifest = (await res.json()) as {
      buildId: string;
      files: Array<{ path: string; size: number }>;
      totalBytes: number;
    };

    assert.equal(manifest.buildId, 'test');
    const paths = manifest.files.map((item) => item.path);
    assert.ok(paths.includes('/assets/app.js'));
    assert.ok(paths.includes('/assets/sqlite3.wasm'));
    assert.ok(paths.includes('/illustrations/valley-backdrop.jpg'));
    assert.ok(paths.includes('/graphic-packs/default/tile.avif'));
    assert.ok(paths.includes('/react-icons-sprite-abc.svg'));
    assert.ok(!paths.includes('/assets/app.js.map'));
    assert.ok(paths.includes('/illustrations/full/building-main.webp'));
    assert.ok(manifest.totalBytes > 0);
  } finally {
    await cleanup();
  }
});

test('GET/PUT /api/tavern persists tavern state in DATA_DIR/tavern.json with validation and CSRF protection', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();

  try {
    const handler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: () => new Response('ok'),
      rewriteSameOriginUrls: false,
    });

    // Initially empty -> returns { state: null }.
    const initialRes = await handler(
      new Request('http://127.0.0.1:8080/api/tavern'),
    );
    assert.equal(initialRes.status, 200);
    assert.deepEqual(await initialRes.json(), { state: null });

    // Cross-origin PUT is blocked by CSRF guard.
    const crossOriginPut = await handler(
      new Request('http://127.0.0.1:8080/api/tavern', {
        body: JSON.stringify({ version: 1, villageMerge: { bestScore: 42 } }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        method: 'PUT',
      }),
    );
    assert.equal(crossOriginPut.status, 403);

    // Invalid payload rejected with 400.
    const invalidPut = await handler(
      new Request('http://127.0.0.1:8080/api/tavern', {
        body: JSON.stringify({ version: 99 }),
        headers: { 'Content-Type': 'application/json' },
        method: 'PUT',
      }),
    );
    assert.equal(invalidPut.status, 400);

    // Valid PUT persists to DATA_DIR/tavern.json and survives handler recreation.
    const savedPayload = {
      version: 1,
      updatedAt: 1700000005000,
      unlockedAchievements: { 'first-foundations': '2026-12-13T00:00:00.000Z' },
      seenAchievements: ['first-foundations'],
      villageMerge: {
        bestScore: 2048,
        highestTile: 512,
        gamesPlayed: 3,
        gamesWon: 0,
        discoveredTiles: [2, 4, 512],
        showNumbers: true,
        boardUpdatedAt: 1700000004000,
        savedGame: null,
      },
    };
    const putRes = await handler(
      new Request('http://127.0.0.1:8080/api/tavern', {
        body: JSON.stringify(savedPayload),
        headers: { 'Content-Type': 'application/json' },
        method: 'PUT',
      }),
    );
    assert.equal(putRes.status, 200);
    const putBody = (await putRes.json()) as { ok: boolean; state: unknown };
    assert.equal(putBody.ok, true);
    assert.deepEqual(putBody.state, savedPayload);

    // Recreate handler against same dataDir to verify persistence on disk.
    const freshHandler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: () => new Response('ok'),
      rewriteSameOriginUrls: false,
    });
    const reloadedRes = await freshHandler(
      new Request('http://127.0.0.1:8080/api/tavern'),
    );
    assert.equal(reloadedRes.status, 200);
    assert.deepEqual(await reloadedRes.json(), { state: savedPayload });
  } finally {
    await cleanup();
  }
});

test('GET/PUT /api/village-layout persists custom layouts in DATA_DIR/village-layouts.json with ETag merge, validation, and CSRF protection', async () => {
  const { cleanup, clientDir, dataDir } = await createTempFixture();

  try {
    const handler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: () => new Response('ok'),
      rewriteSameOriginUrls: false,
    });

    // Initially empty -> returns { state: null } with ETag.
    const initialRes = await handler(
      new Request('http://127.0.0.1:8080/api/village-layout'),
    );
    assert.equal(initialRes.status, 200);
    const initialEtag = initialRes.headers.get('ETag');
    assert.ok(initialEtag);
    assert.deepEqual(await initialRes.json(), { state: null });

    // Cross-origin PUT blocked by CSRF guard.
    const crossOriginPut = await handler(
      new Request('http://127.0.0.1:8080/api/village-layout', {
        body: JSON.stringify({ version: 1, updatedAt: 1, villages: {} }),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        method: 'PUT',
      }),
    );
    assert.equal(crossOriginPut.status, 403);

    // Invalid slot (locked Main Building #38) rejected with 400.
    const invalidPut = await handler(
      new Request('http://127.0.0.1:8080/api/village-layout', {
        body: JSON.stringify({
          version: 1,
          updatedAt: 10,
          villages: {
            'w1:1': { updatedAt: 10, slots: { '38': { flipped: true } } },
          },
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'PUT',
      }),
    );
    assert.equal(invalidPut.status, 400);

    // Device A saves village 1 layout.
    const deviceAPayload = {
      version: 1,
      updatedAt: 1700000010000,
      villages: {
        'w1:1': {
          updatedAt: 1700000010000,
          slots: {
            '26': { top: 61.5, left: 63.2, flipped: true },
          },
        },
      },
    };
    const putA = await handler(
      new Request('http://127.0.0.1:8080/api/village-layout', {
        body: JSON.stringify(deviceAPayload),
        headers: {
          'Content-Type': 'application/json',
          'If-Match': initialEtag,
        },
        method: 'PUT',
      }),
    );
    assert.equal(putA.status, 200);
    const etagAfterA = putA.headers.get('ETag');
    assert.ok(etagAfterA && etagAfterA !== initialEtag);

    // Device B with stale ETag gets 409 conflict + latest state.
    const stalePut = await handler(
      new Request('http://127.0.0.1:8080/api/village-layout', {
        body: JSON.stringify({
          version: 1,
          updatedAt: 1700000020000,
          villages: {
            'w1:2': {
              updatedAt: 1700000020000,
              slots: { '19': { flipped: true } },
            },
          },
        }),
        headers: {
          'Content-Type': 'application/json',
          'If-Match': initialEtag,
        },
        method: 'PUT',
      }),
    );
    assert.equal(stalePut.status, 409);

    // Device B retries with latest ETag; server merges village 1 + village 2.
    const putB = await handler(
      new Request('http://127.0.0.1:8080/api/village-layout', {
        body: JSON.stringify({
          version: 1,
          updatedAt: 1700000020000,
          villages: {
            'w1:2': {
              updatedAt: 1700000020000,
              slots: { '19': { flipped: true } },
            },
          },
        }),
        headers: {
          'Content-Type': 'application/json',
          'If-Match': etagAfterA,
        },
        method: 'PUT',
      }),
    );
    assert.equal(putB.status, 200);
    const putBBody = (await putB.json()) as {
      ok: boolean;
      state: { villages: Record<string, unknown> };
    };
    assert.equal(putBBody.ok, true);
    assert.ok(putBBody.state.villages['w1:1']);
    assert.ok(putBBody.state.villages['w1:2']);

    // Recreate handler to verify persistence on disk in DATA_DIR/village-layouts.json.
    const freshHandler = createPocketHandler({
      clientDir,
      dataDir,
      remoteApiFetch: () => new Response('ok'),
      rewriteSameOriginUrls: false,
    });
    const reloadedRes = await freshHandler(
      new Request('http://127.0.0.1:8080/api/village-layout'),
    );
    assert.equal(reloadedRes.status, 200);
    assert.deepEqual(await reloadedRes.json(), { state: putBBody.state });
  } finally {
    await cleanup();
  }
});

test('server-mode open and local checkout race for an unleased running worker', async () => {
  const { cleanup, dataDir, root } = await createTempFixture();
  const manager = new WorldManager({
    dataDir,
    workerScriptPath: await createTestEngineWorkerScript(root),
  });
  const slug = 's-race';
  try {
    await manager.createWorld({
      slug,
      id: 'race',
      version: '1',
      name: 'Race',
      seed: 'seed',
      createdAt: Date.now(),
      configuration: {
        mapSize: 100,
        speed: 1,
        culturePointsRequirementSpeed: 1,
      },
      playerConfiguration: { name: 'Tester', tribe: 'romans' },
    });
    await manager.openWorld(slug);
    const phone = { deviceId: 'phone', deviceName: 'Phone' };
    const laptop = { deviceId: 'laptop', deviceName: 'Laptop' };
    const [opened, rejected] = await Promise.all([
      manager.openWorld(slug, laptop),
      manager.checkoutWorld(slug, phone),
    ]);
    assert.ok(opened.leaseId);
    assert.equal(rejected.conflict, true);
    await manager.checkinWorld(slug, opened.leaseId);
    const [first, second] = await Promise.all([
      manager.checkoutWorld(slug, phone),
      manager.checkoutWorld(slug, laptop),
    ]);
    assert.equal(first.conflict, false);
    assert.equal(second.conflict, true);
    await assert.rejects(manager.openWorld(slug, laptop), {
      code: 'WORLD_CHECKED_OUT',
    });
    assert.equal((await manager.getWorld(slug))?.lease?.deviceName, 'Phone');
  } finally {
    await manager.closeAll();
    await cleanup();
  }
});

test('server-mode lease hands off immediately to another device when handoff is requested', async () => {
  const { cleanup, dataDir, root } = await createTempFixture();
  const manager = new WorldManager({
    dataDir,
    workerScriptPath: await createTestEngineWorkerScript(root),
  });
  const slug = 's-handoff';
  try {
    await manager.createWorld({
      slug,
      id: 'handoff',
      version: '1',
      name: 'Handoff',
      seed: 'seed',
      createdAt: Date.now(),
      configuration: {
        mapSize: 100,
        speed: 1,
        culturePointsRequirementSpeed: 1,
      },
      playerConfiguration: { name: 'Tester', tribe: 'romans' },
    });
    const phone = { deviceId: 'phone', deviceName: 'Phone' };
    const laptop = { deviceId: 'laptop', deviceName: 'Laptop' };
    const opened = await manager.openWorld(slug, { ...phone, handoff: true });
    assert.equal(opened.lease?.mode, 'server');

    const localHandoff = await manager.checkoutWorld(slug, {
      ...laptop,
      handoff: true,
    });
    assert.equal(localHandoff.conflict, false);
    assert.equal(localHandoff.handedOffFrom, 'Phone');
    assert.equal(localHandoff.lease.deviceId, 'laptop');

    const serverHandoff = await manager.openWorld(slug, {
      ...phone,
      handoff: true,
    });
    assert.equal(serverHandoff.handedOffFrom, 'Laptop');
    assert.equal(serverHandoff.lease?.deviceId, 'phone');
  } finally {
    await manager.closeAll();
    await cleanup();
  }
});

test('WorldManager survives aborted gzipped snapshot uploads and disconnected creation streams', async () => {
  const { cleanup, dataDir, root } = await createTempFixture();
  const manager = new WorldManager({
    dataDir,
    workerScriptPath: await createTestEngineWorkerScript(root),
  });
  const slug = 's-abort-safe';

  try {
    await manager.createWorld({
      slug,
      id: 'abort-safe',
      version: '1',
      name: 'Abort Safe',
      seed: 'seed',
      createdAt: Date.now(),
      configuration: {
        mapSize: 100,
        speed: 1,
        culturePointsRequirementSpeed: 1,
      },
      playerConfiguration: { name: 'Tester', tribe: 'romans' },
    });

    const checkout = await manager.checkoutWorld(slug, {
      deviceId: 'phone-1',
      deviceName: 'Phone',
    });
    assert.equal(checkout.conflict, false);

    // Simulate a client disconnecting mid-upload while streaming gzipped data.
    const abortingBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0x1f, 0x8b, 0x08, 0x00]));
      },
      pull(controller) {
        controller.error(new Error('Client connection prematurely closed.'));
      },
    });
    const uploadUrl = new URL(
      `http://pocket.local/api/worlds/${slug}/snapshot`,
    );
    const uploadReq = new Request(uploadUrl, {
      body: abortingBody,
      duplex: 'half',
      headers: {
        'Content-Encoding': 'gzip',
        'X-Base-Version': String(checkout.version),
        'X-Lease-Id': checkout.leaseId,
      },
      method: 'PUT',
    } as RequestInit);
    const uploadRes = await manager.handleRequest(uploadReq, uploadUrl);
    assert.equal(uploadRes.status, 400);

    // Simulate a client cancelling the NDJSON world creation stream early.
    const createUrl = new URL('http://pocket.local/api/worlds');
    const createReq = new Request(createUrl, {
      body: JSON.stringify({
        configuration: {
          culturePointsRequirementSpeed: 1,
          mapSize: 100,
          speed: 1,
        },
        createdAt: Date.now(),
        id: 'cancel-create',
        name: 'Cancel Create',
        playerConfiguration: { name: 'Tester', tribe: 'gauls' },
        seed: 'seed-2',
        slug: 's-cancel',
        version: '1',
      }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
    const createRes = await manager.handleRequest(createReq, createUrl);
    assert.equal(createRes.status, 200);
    await createRes.body?.cancel();

    // Open both SSE streams and verify closeAllStreams() terminates them cleanly.
    const leaseEventsUrl = new URL(
      `http://pocket.local/api/worlds/${slug}/lease-events`,
    );
    const leaseRes = await manager.handleRequest(
      new Request(leaseEventsUrl),
      leaseEventsUrl,
    );
    assert.equal(leaseRes.status, 200);
    const leaseReader = leaseRes.body!.getReader();
    const firstLeaseChunk = await leaseReader.read();
    assert.equal(firstLeaseChunk.done, false);

    manager.closeAllStreams();
    const afterClose = await leaseReader.read();
    assert.equal(afterClose.done, true);
  } finally {
    await manager.closeAll();
    await cleanup();
  }
});

test('GET /api/worlds/:slug/village reads the opening village without a lease or engine', async () => {
  const { cleanup, dataDir, root } = await createTempFixture();
  const manager = new WorldManager({
    dataDir,
    workerScriptPath: join(root, 'missing-worker.mjs'),
  });
  const get = (slug: string, method = 'GET') => {
    const request = new Request(
      `http://localhost:8080/api/worlds/${slug}/village`,
      { method },
    );
    return manager.handleRequest(request, new URL(request.url));
  };

  try {
    await mkdir(join(dataDir, 'worlds'), { recursive: true });
    const filePath = join(dataDir, 'worlds', 's-1111.sqlite3');
    const db = new DatabaseSync(filePath);
    db.exec(`
      CREATE TABLE villages (id INTEGER PRIMARY KEY, name TEXT, slug TEXT);
      CREATE TABLE building_ids (id INTEGER PRIMARY KEY, building TEXT);
      CREATE TABLE building_fields (village_id INTEGER, field_id INTEGER, building_id INTEGER, level INTEGER);
      INSERT INTO villages VALUES (1, 'Home', 'v-1'), (2, 'Other', NULL);
      INSERT INTO building_ids VALUES (7, 'MAIN_BUILDING'), (8, 'GAUL_WALL');
      INSERT INTO building_fields VALUES (1, 40, 8, 0), (1, 38, 7, 3), (2, 38, 7, 9);
    `);
    db.close();
    const before = await readFile(filePath);

    const response = await get('s-1111');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      village: {
        buildingFields: [
          { buildingId: 'MAIN_BUILDING', id: 38, level: 3 },
          { buildingId: 'GAUL_WALL', id: 40, level: 0 },
        ],
        id: 1,
        name: 'Home',
      },
    });
    assert.deepEqual(await readFile(filePath), before);

    assert.equal((await get('s-2222')).status, 404);
    assert.equal((await get('s-1111', 'POST')).status, 405);
  } finally {
    await cleanup();
  }
});
