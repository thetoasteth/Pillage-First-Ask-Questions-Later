import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Store } from '../apps/remote-api/src/store.ts';
import { loadPocketConfig, sameOriginPlaceholderBaseUrl } from './config.ts';
import { createDiscordMembersHandler } from './discord.ts';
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
  await writeFile(join(clientDir, 'bugs', 'index.html'), '<h1>Bugs</h1>', 'utf8');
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
    assert.equal(configured.apiConfig.publicBaseUrl, 'https://pillage.example/');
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

    // /bugs/* route uses __spa-fallback.html
    const bugsDetail = await handler(
      new Request('http://127.0.0.1:8080/bugs/reports/123'),
    );
    assert.equal(bugsDetail.status, 200);
    assert.equal(await bugsDetail.text(), '<h1>SPA Fallback</h1>');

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

test('Discord members handler uses POCKETS_HTTPS_GATEWAY, caches under DATA_DIR, and falls back to stale cache', async () => {
  const { cleanup, dataDir } = await createTempFixture();

  try {
    let nowValue = 1_000_000;
    const seenUrls: string[] = [];
    let shouldFail = false;

    const handleDiscord = createDiscordMembersHandler({
      dataDir,
      fetchImpl: async (input) => {
        seenUrls.push(String(input));
        if (shouldFail) {
          throw new Error('offline');
        }
        return new Response(JSON.stringify({ approximate_member_count: 512 }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        });
      },
      gatewayUrl: 'http://127.0.0.1:9999',
      now: () => nowValue,
    });

    // Invalid invite code rejected
    const bad = await handleDiscord(
      new Request('http://localhost:8080/api/discord-members?code=../bad'),
      new URL('http://localhost:8080/api/discord-members?code=../bad'),
    );
    assert.equal(bad.status, 400);

    // First call hits gateway and persists cache
    const first = await handleDiscord(
      new Request('http://localhost:8080/api/discord-members?code=Ep7NKVXUZA'),
      new URL('http://localhost:8080/api/discord-members?code=Ep7NKVXUZA'),
    );
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { memberCount: 512 });
    assert.equal(seenUrls.length, 1);
    assert.equal(
      seenUrls[0],
      'http://127.0.0.1:9999/fetch?url=https%3A%2F%2Fdiscord.com%2Fapi%2Fv10%2Finvites%2FEp7NKVXUZA%3Fwith_counts%3Dtrue',
    );

    // Second call within TTL uses cache without calling upstream
    const second = await handleDiscord(
      new Request('http://localhost:8080/api/discord-members?code=Ep7NKVXUZA'),
      new URL('http://localhost:8080/api/discord-members?code=Ep7NKVXUZA'),
    );
    assert.deepEqual(await second.json(), { memberCount: 512 });
    assert.equal(seenUrls.length, 1);

    // After TTL expires, upstream error falls back to stale persisted cache
    nowValue += 20 * 60 * 1000;
    shouldFail = true;
    const stale = await handleDiscord(
      new Request('http://localhost:8080/api/discord-members?code=Ep7NKVXUZA'),
      new URL('http://localhost:8080/api/discord-members?code=Ep7NKVXUZA'),
    );
    assert.equal(stale.status, 200);
    assert.deepEqual(await stale.json(), { memberCount: 512 });
    assert.equal(seenUrls.length, 2);

    // Verify cache was persisted on disk under DATA_DIR
    const diskCache = JSON.parse(
      await readFile(join(dataDir, 'cache', 'discord-members.json'), 'utf8'),
    ) as Record<string, { memberCount: number }>;
    assert.equal(diskCache.Ep7NKVXUZA.memberCount, 512);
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
    response.headers.forEach((value, key) => res.setHeader(key, value));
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
      .map((line) => JSON.parse(line) as { type: string; server?: { slug: string } });
    assert.equal(lines.filter((l) => l.type === 'progress').length, 2);
    assert.equal(lines.at(-1)?.type, 'result');
    assert.equal(lines.at(-1)?.server?.slug, 's-1111');

    // 3. List worlds returns created world from /data/worlds
    const listRes = await handler(new Request('http://localhost:8080/api/worlds'));
    assert.equal(listRes.status, 200);
    const listed = (await listRes.json()) as { worlds: { slug: string; name: string }[] };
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
      new Request(
        'http://localhost:8080/api/worlds/import?preserveSlug=1',
        {
          body: exportedBytes,
          headers: { 'Content-Type': 'application/vnd.sqlite3' },
          method: 'POST',
        },
      ),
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
