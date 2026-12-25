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
const normalizeRevision = (etag: string) => etag.trim().replace(/^W\//i, '');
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
    if (!isRecord(source)) {
      continue;
    }
    for (const [id, date] of Object.entries(source)) {
      if (typeof date === 'string' && date <= (achievements.get(id) ?? date)) {
        achievements.set(id, date);
      }
    }
  }
  const stats = ['bestScore', 'highestTile', 'gamesPlayed', 'gamesWon'];
  const diceA = isRecord(saved.tavernDice) ? saved.tavernDice : null;
  const diceB = isRecord(incoming.tavernDice) ? incoming.tavernDice : null;
  const mergeDice = (): State | undefined => {
    if (!diceA && !diceB) {
      return undefined;
    }
    const da = diceA ?? {};
    const db = diceB ?? {};
    const currentDiceGame = isRecord(da.savedGame) ? da.savedGame : {};
    const incomingDiceGame = isRecord(db.savedGame) ? db.savedGame : {};
    const diceOrder =
      number(db.gameUpdatedAt) - number(da.gameUpdatedAt) ||
      number(incomingDiceGame.rollNumber) -
        number(currentDiceGame.rollNumber) ||
      number(incomingDiceGame.playerScore) -
        number(currentDiceGame.playerScore);
    const chosenDice = (
      Boolean(da.savedGame) === Boolean(db.savedGame)
        ? diceOrder > 0
        : Boolean(db.savedGame)
    )
      ? db
      : da;
    const fewestCandidates = [da.fewestTurnsWin, db.fewestTurnsWin].filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1,
    );
    return {
      bestTurn: Math.max(number(da.bestTurn), number(db.bestTurn)),
      gamesPlayed: Math.max(number(da.gamesPlayed), number(db.gamesPlayed)),
      gamesWon: Math.max(number(da.gamesWon), number(db.gamesWon)),
      hotDiceTriggered: Math.max(
        number(da.hotDiceTriggered),
        number(db.hotDiceTriggered),
      ),
      fewestTurnsWin:
        fewestCandidates.length > 0 ? Math.min(...fewestCandidates) : null,
      ...(chosenDice.gameUpdatedAt !== undefined
        ? { gameUpdatedAt: chosenDice.gameUpdatedAt }
        : {}),
      savedGame: chosenDice.savedGame ?? null,
    };
  };
  const mergedDice = mergeDice();

  const vaultA = isRecord(saved.crackVault) ? saved.crackVault : null;
  const vaultB = isRecord(incoming.crackVault) ? incoming.crackVault : null;
  const mergeVault = (): State | undefined => {
    if (!vaultA && !vaultB) {
      return undefined;
    }
    const va = vaultA ?? {};
    const vb = vaultB ?? {};
    const currentVaultGame = isRecord(va.savedGame) ? va.savedGame : {};
    const incomingVaultGame = isRecord(vb.savedGame) ? vb.savedGame : {};
    const vaultOrder =
      number(vb.gameUpdatedAt) - number(va.gameUpdatedAt) ||
      array(incomingVaultGame.guesses).length -
        array(currentVaultGame.guesses).length ||
      array(incomingVaultGame.draft).length -
        array(currentVaultGame.draft).length;
    const preferIncomingVault =
      Boolean(va.savedGame) === Boolean(vb.savedGame)
        ? vaultOrder > 0
        : Boolean(vb.savedGame);
    const chosenVault = preferIncomingVault ? vb : va;
    const fewestCandidates = [va.fewestGuessesWin, vb.fewestGuessesWin].filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1,
    );
    return {
      gamesPlayed: Math.max(number(va.gamesPlayed), number(vb.gamesPlayed)),
      gamesWon: Math.max(number(va.gamesWon), number(vb.gamesWon)),
      currentStreak: number(chosenVault.currentStreak),
      bestStreak: Math.max(number(va.bestStreak), number(vb.bestStreak)),
      fewestGuessesWin:
        fewestCandidates.length > 0 ? Math.min(...fewestCandidates) : null,
      ...(chosenVault.gameUpdatedAt !== undefined
        ? { gameUpdatedAt: chosenVault.gameUpdatedAt }
        : {}),
      savedGame: chosenVault.savedGame ?? null,
    };
  };
  const mergedVault = mergeVault();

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
    ...(mergedDice ? { tavernDice: mergedDice } : {}),
    ...(mergedVault ? { crackVault: mergedVault } : {}),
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
      if (!isValidTavernPayload(parsed)) {
        throw new Error('Invalid stored Tavern data.');
      }
      return parsed;
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  };

  const writeState = (
    incoming: State,
    expected: string | null,
  ): Promise<Response> => {
    const run = async () => {
      const current = await readState();
      if (
        expected !== null &&
        normalizeRevision(expected) !== revision(current)
      ) {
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
