import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { chromium } from 'playwright';

// Serve only the built app and a disposable DATA_DIR. Never target a running Pocket.
async function startPocket(t) {
  // The local build can be kept in dist to stay out of Pocket source snapshots.
  const clientDir = existsSync('apps/web/build/client/index.html')
    ? 'apps/web/build/client'
    : 'apps/web/dist/pocket/client';
  for (const file of [
    join(clientDir, 'index.html'),
    'pocket/build/game-engine-worker.mjs',
  ]) {
    assert.ok(
      existsSync(file),
      `Build the Pocket web and engine bundles first. Missing ${file}`,
    );
  }
  const host = '127.0.0.1';
  const probe = createServer().listen(0, host);
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const dataDir = await mkdtemp(join(tmpdir(), 'pocket-browser-'));
  const server = spawn(process.execPath, ['pocket/server.ts'], {
    env: {
      HOST: host,
      PORT: String(port),
      DATA_DIR: dataDir,
      POCKETS_CLIENT_DIR: clientDir,
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
    await rm(dataDir, { recursive: true, force: true });
  });
  const [startup] = await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(15000) }),
    once(server, 'exit').then(() => {
      throw new Error('Pocket failed to start');
    }),
  ]);
  const baseURL = `http://${host}:${port}`;
  assert.ok(String(startup).includes(baseURL));
  return baseURL;
}

const hud = (page, status = '') =>
  page.locator(`a[aria-label^="Pocket sync · ${status}"]:visible`).first();
const field = (page) => page.getByPlaceholder('Village name', { exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const setMode = (page, mode) =>
  page.evaluate(
    (value) => localStorage.setItem('pillage-first:pocket-play-mode', value),
    mode,
  );
const deviceId = (page) =>
  page.evaluate(() => localStorage.getItem('pillage-first:pocket-device-id'));

async function rename(page, value) {
  await field(page).fill(value);
  await button(page, 'Update village name').click();
  await page.getByText('Village renamed', { exact: true }).first().waitFor();
}

test('two browsers exchange real SQLite saves, take over, restore and reconnect', async (t) => {
  const baseURL = await startPocket(t);
  const browsers = [];
  const errors = [];
  async function session() {
    // Separate browser processes and temporary profiles give each device its own OPFS.
    const browser = await chromium.launch({
      channel: existsSync(chromium.executablePath()) ? 'chromium' : 'chrome',
    });
    browsers.push(browser);
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 1440, height: 960 },
      locale: 'en-US',
    });
    page.setDefaultTimeout(30000);
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('/game-worlds');
    await setMode(page, 'local');
    return page;
  }

  try {
    const a = await session();
    const b = await session();
    await a.goto('/game-worlds/create');
    await a
      .locator('input[name="playerConfiguration.name"]')
      .fill('Sync Scout');
    await a.locator('button[type="submit"]').click();
    await a.waitForURL(/\/game\/[^/]+\/v-1\/resources/u, { timeout: 60000 });
    await hud(a, 'Saved').waitFor({ timeout: 60000 });
    const game = a.url().split('/resources')[0];
    const slug = new URL(game).pathname.split('/')[2];
    const management = `${game}/village/38?tab=village-management`;
    let lastVersion = 0;
    async function open(page, expectedName, status = 'Saved') {
      await page.goto(management);
      await hud(page, status).waitFor({ timeout: 60000 });
      if (expectedName) {
        assert.equal(await field(page).inputValue(), expectedName);
      }
    }
    async function handoff(page) {
      await hud(page).click();
      await button(page, 'Save & switch device').click();
      await page.waitForURL(/\/game-worlds\/?$/u, { timeout: 55000 });
      const { world } = await (
        await page.request.get(`/api/worlds/${slug}`)
      ).json();
      assert.ok(!world.lease, 'Lease was not released');
      assert.ok(
        world.syncVersion > lastVersion,
        'Expected a new server version',
      );
      lastVersion = world.syncVersion;
    }

    await open(a);
    await rename(a, 'Amber Hill');
    await handoff(a);
    await open(b, 'Amber Hill');
    assert.ok(await deviceId(a));
    assert.ok(await deviceId(b));
    assert.notEqual(await deviceId(a), await deviceId(b));
    await rename(b, 'Silver Bay');
    await handoff(b);
    // A still has its older WAL database. Opening B's save must replace it safely.
    await open(a, 'Silver Bay');
    t.diagnostic('A → B → A preserved both village renames');

    // A makes an edit and leaves the tab open; B opens the world directly and
    // receives A's unsaved edit automatically via graceful handoff (0 clicks).
    await rename(a, 'Oak Ridge');
    await b.goto(management);
    await hud(b, 'Saved').waitFor();
    await a
      .getByText('Playing on another device', { exact: true })
      .first()
      .waitFor();
    assert.equal(await field(b).inputValue(), 'Oak Ridge');
    await rename(b, 'Cedar Fort');
    await handoff(b);
    await open(a, 'Cedar Fort');
    t.diagnostic(
      'Auto-handoff flushed A, paused A, and opened latest save in B with zero clicks',
    );

    await hud(a).click();
    await button(a, 'Recover a backup').click();
    const [download] = await Promise.all([
      a.waitForEvent('download'),
      a.getByRole('link', { name: 'Download', exact: true }).first().click(),
    ]);
    const database = new DatabaseSync(await download.path(), {
      readOnly: true,
    });
    try {
      assert.equal(
        database.prepare('PRAGMA quick_check').get().quick_check,
        'ok',
      );
      assert.equal(
        database.prepare('SELECT slug FROM servers LIMIT 1').get().slug,
        slug,
      );
    } finally {
      database.close();
    }
    a.once('dialog', (dialog) => dialog.accept());
    const [restore] = await Promise.all([
      a.waitForResponse((r) => r.url().endsWith('/restore')),
      a.waitForEvent('domcontentloaded'),
      button(a, 'Restore').first().click(),
    ]);
    assert.ok(restore.ok());
    await hud(a, 'Saved').waitFor();
    await open(a, 'Silver Bay');
    t.diagnostic(
      'Downloaded a valid server backup and restored the preceding save',
    );

    await a.context().setOffline(true);
    await rename(a, 'Offline Vale');
    await hud(a, 'Offline').waitFor();
    const retry = a.waitForResponse(
      (r) =>
        r.request().method() === 'PUT' &&
        r.url().endsWith('/snapshot') &&
        r.ok(),
    );
    await a.context().setOffline(false);
    await retry;
    await hud(a, 'Saved').waitFor();
    await handoff(a);
    await setMode(b, 'server');
    await open(b, 'Offline Vale', 'Server');
    await rename(b, 'Server Hill');
    await handoff(b);
    await open(a, 'Server Hill');
    t.diagnostic(
      'Offline edit retried on reconnect and survived local → server → local',
    );
    assert.deepEqual(errors, []);
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
  }
});
