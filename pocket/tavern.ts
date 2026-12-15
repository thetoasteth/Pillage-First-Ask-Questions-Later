import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isValidTavernPayload = (
  value: unknown,
): value is Record<string, unknown> => {
  if (!isRecord(value)) {
    return false;
  }
  return value.version === 1 && isRecord(value.villageMerge);
};

type State = Record<string, unknown>;
const revision = (state: State | null) =>
  `"${createHash('sha256').update(JSON.stringify(state)).digest('hex')}"`;
const number = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
const array = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

// Merge inside the same queue as the revision check and rename. Older clients
// can still contribute achievements and scores without replacing a newer board.
const mergeProgress = (saved: State, incoming: State): State => {
  const a = saved.villageMerge as State;
  const b = incoming.villageMerge as State;
  const newer = number(incoming.updatedAt) > number(saved.updatedAt);
  // Match pickNewerSavedGame in the browser. On an exact tie, keep the
  // committed board so every device converges on the same tile positions.
  const currentGame = isRecord(a.savedGame) ? a.savedGame : {};
  const incomingGame = isRecord(b.savedGame) ? b.savedGame : {};
  const boardOrder =
    number(b.boardUpdatedAt) - number(a.boardUpdatedAt) ||
    number(incomingGame.moveCount) - number(currentGame.moveCount) ||
    number(incomingGame.score) - number(currentGame.score);
  const preferIncoming = boardOrder > 0;
  const board = (
    Boolean(a.savedGame) === Boolean(b.savedGame)
      ? preferIncoming
      : Boolean(b.savedGame)
  )
    ? b
    : a;
  const achievements = new Map<string, string>();
  for (const source of [
    saved.unlockedAchievements,
    incoming.unlockedAchievements,
  ]) {
    if (!isRecord(source)) continue;
    for (const [id, date] of Object.entries(source)) {
      if (typeof date === 'string' && date <= (achievements.get(id) ?? date)) {
        achievements.set(id, date);
      }
    }
  }
  const stats = ['bestScore', 'highestTile', 'gamesPlayed', 'gamesWon'];
  return {
    version: 1,
    updatedAt: Math.max(number(saved.updatedAt), number(incoming.updatedAt)),
    unlockedAchievements: Object.fromEntries(achievements),
    seenAchievements: [
      ...new Set([
        ...array(saved.seenAchievements),
        ...array(incoming.seenAchievements),
      ]),
    ],
    villageMerge: {
      ...Object.fromEntries(
        stats.map((key) => [key, Math.max(number(a[key]), number(b[key]))]),
      ),
      discoveredTiles: [
        ...new Set([...array(a.discoveredTiles), ...array(b.discoveredTiles)]),
      ]
        .filter((v): v is number => typeof v === 'number')
        .sort((x, y) => x - y),
      showNumbers: (newer ? b.showNumbers : a.showNumbers) ?? true,
      boardUpdatedAt: board.boardUpdatedAt,
      savedGame: board.savedGame ?? null,
    },
  };
};

const stateResponse = (state: State | null, status = 200, write = false) => {
  const response = jsonResponse(
    { state, ...(write ? { ok: status === 200 } : {}) },
    status,
  );
  response.headers.set('ETag', revision(state));
  return response;
};

export const createTavernHandler = (dataDir: string) => {
  const filePath = join(dataDir, 'tavern.json');
  let writeChain: Promise<void> = Promise.resolve();

  const readState = async (): Promise<Record<string, unknown> | null> => {
    try {
      const raw = await readFile(filePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (!isValidTavernPayload(parsed))
        throw new Error('Invalid stored Tavern data.');
      return parsed;
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') return null;
      throw error;
    }
  };

  const writeState = (
    incoming: State,
    expected: string | null,
  ): Promise<Response> => {
    const run = async () => {
      const current = await readState();
      if (expected !== null && expected !== revision(current)) {
        return stateResponse(current, 409, true);
      }
      const state = current ? mergeProgress(current, incoming) : incoming;
      const serialized = `${JSON.stringify(state)}\n`;
      await mkdir(dataDir, { recursive: true });
      const tempPath = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
      await writeFile(tempPath, serialized, 'utf8');
      await rename(tempPath, filePath);
      return stateResponse(state, 200, true);
    };
    const next = writeChain.then(run, run);
    writeChain = next.then(
      () => {},
      () => {},
    );
    return next;
  };

  return async (request: Request): Promise<Response> => {
    if (request.method === 'GET') {
      const state = await readState();
      return stateResponse(state);
    }

    if (request.method === 'PUT') {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Request body must be JSON.' }, 400);
      }

      if (!isValidTavernPayload(body)) {
        return jsonResponse({ error: 'Invalid tavern state payload.' }, 400);
      }

      return writeState(body, request.headers.get('if-match'));
    }

    return jsonResponse({ error: 'Method not allowed.' }, 405);
  };
};
