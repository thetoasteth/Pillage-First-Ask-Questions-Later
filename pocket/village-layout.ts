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

const VILLAGE_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,120}$/u;
const MAX_VILLAGES = 500;
const MIN_TOP_PCT = 18;
const MAX_TOP_PCT = 72;
const MIN_LEFT_PCT = 15;
const MAX_LEFT_PCT = 85;

export type VillageSlotLayout = {
  top?: number;
  left?: number;
  flipped?: boolean;
};

export type VillageCustomLayout = {
  slots: Record<string, VillageSlotLayout>;
  updatedAt: number;
};

export type VillageLayoutsState = {
  version: 1;
  updatedAt: number;
  villages: Record<string, VillageCustomLayout>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isMovableSlotKey = (key: string): boolean => {
  if (!/^\d{2}$/u.test(key)) {
    return false;
  }
  const id = Number(key);
  return id >= 19 && id <= 39 && id !== 38;
};

const roundTenth = (value: number): number => Math.round(value * 10) / 10;

const sanitizeSlotLayout = (value: unknown): VillageSlotLayout | null => {
  if (!isRecord(value)) {
    return null;
  }

  const slot: VillageSlotLayout = {};
  const hasTop = value.top !== undefined;
  const hasLeft = value.left !== undefined;

  // Position coordinates must come as a valid pair when present.
  if (hasTop !== hasLeft) {
    return null;
  }

  if (hasTop && hasLeft) {
    if (
      !isFiniteNumber(value.top) ||
      !isFiniteNumber(value.left) ||
      value.top < MIN_TOP_PCT ||
      value.top > MAX_TOP_PCT ||
      value.left < MIN_LEFT_PCT ||
      value.left > MAX_LEFT_PCT
    ) {
      return null;
    }
    slot.top = roundTenth(value.top);
    slot.left = roundTenth(value.left);
  }

  if (value.flipped !== undefined) {
    if (typeof value.flipped !== 'boolean') {
      return null;
    }
    if (value.flipped) {
      slot.flipped = true;
    }
  }

  return slot;
};

const sanitizeVillageLayout = (value: unknown): VillageCustomLayout | null => {
  if (!isRecord(value) || !isRecord(value.slots)) {
    return null;
  }
  if (!isFiniteNumber(value.updatedAt) || value.updatedAt < 0) {
    return null;
  }

  const slots: Record<string, VillageSlotLayout> = {};
  const entries = Object.entries(value.slots).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  for (const [slotKey, rawSlot] of entries) {
    if (!isMovableSlotKey(slotKey)) {
      return null;
    }
    const slot = sanitizeSlotLayout(rawSlot);
    if (!slot) {
      return null;
    }
    if (
      slot.top !== undefined ||
      slot.left !== undefined ||
      slot.flipped === true
    ) {
      slots[slotKey] = slot;
    }
  }

  return {
    slots,
    updatedAt: Math.trunc(value.updatedAt),
  };
};

export const sanitizeVillageLayoutsPayload = (
  value: unknown,
): VillageLayoutsState | null => {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.villages)) {
    return null;
  }
  if (!isFiniteNumber(value.updatedAt) || value.updatedAt < 0) {
    return null;
  }

  const entries = Object.entries(value.villages).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  if (entries.length > MAX_VILLAGES) {
    return null;
  }

  const villages: Record<string, VillageCustomLayout> = {};
  for (const [villageKey, rawVillage] of entries) {
    if (!VILLAGE_KEY_PATTERN.test(villageKey)) {
      return null;
    }
    const village = sanitizeVillageLayout(rawVillage);
    if (!village) {
      return null;
    }
    villages[villageKey] = village;
  }

  return {
    version: 1,
    updatedAt: Math.trunc(value.updatedAt),
    villages,
  };
};

const revision = (state: VillageLayoutsState | null): string =>
  `"${createHash('sha256').update(JSON.stringify(state)).digest('hex')}"`;

// Merge per village using each village's updatedAt so concurrent edits on two
// devices to different villages never overwrite each other, and ties keep the
// committed server layout so every device converges identically.
export const mergeVillageLayoutsStates = (
  saved: VillageLayoutsState,
  incoming: VillageLayoutsState,
): VillageLayoutsState => {
  const keys = Array.from(
    new Set([
      ...Object.keys(saved.villages),
      ...Object.keys(incoming.villages),
    ]),
  ).sort();

  const villages: Record<string, VillageCustomLayout> = {};
  let maxUpdatedAt = Math.max(saved.updatedAt, incoming.updatedAt);

  for (const key of keys.slice(0, MAX_VILLAGES)) {
    const a = saved.villages[key];
    const b = incoming.villages[key];
    if (!a && b) {
      villages[key] = b;
      maxUpdatedAt = Math.max(maxUpdatedAt, b.updatedAt);
    } else if (a && !b) {
      villages[key] = a;
      maxUpdatedAt = Math.max(maxUpdatedAt, a.updatedAt);
    } else if (a && b) {
      const chosen = b.updatedAt > a.updatedAt ? b : a;
      villages[key] = chosen;
      maxUpdatedAt = Math.max(maxUpdatedAt, chosen.updatedAt);
    }
  }

  return {
    version: 1,
    updatedAt: maxUpdatedAt,
    villages,
  };
};

const stateResponse = (
  state: VillageLayoutsState | null,
  status = 200,
  write = false,
): Response => {
  const response = jsonResponse(
    { state, ...(write ? { ok: status === 200 } : {}) },
    status,
  );
  response.headers.set('ETag', revision(state));
  return response;
};

export const createVillageLayoutHandler = (dataDir: string) => {
  const filePath = join(dataDir, 'village-layouts.json');
  let writeChain: Promise<void> = Promise.resolve();

  const readState = async (): Promise<VillageLayoutsState | null> => {
    try {
      const raw = await readFile(filePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      const sanitized = sanitizeVillageLayoutsPayload(parsed);
      if (!sanitized) {
        throw new Error('Invalid stored village layout data.');
      }
      return sanitized;
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  };

  const writeState = (
    incoming: VillageLayoutsState,
    expected: string | null,
  ): Promise<Response> => {
    const run = async () => {
      const current = await readState();
      if (expected !== null && expected !== revision(current)) {
        return stateResponse(current, 409, true);
      }
      const state = current
        ? mergeVillageLayoutsStates(current, incoming)
        : incoming;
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

      const sanitized = sanitizeVillageLayoutsPayload(body);
      if (!sanitized) {
        return jsonResponse({ error: 'Invalid village layout payload.' }, 400);
      }

      return writeState(sanitized, request.headers.get('if-match'));
    }

    return jsonResponse({ error: 'Method not allowed.' }, 405);
  };
};
