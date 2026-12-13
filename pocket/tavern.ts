import { randomBytes } from 'node:crypto';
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

const isValidTavernPayload = (value: unknown): value is Record<string, unknown> => {
  if (!isRecord(value)) {
    return false;
  }
  return value.version === 1 && isRecord(value.villageMerge);
};

export const createTavernHandler = (dataDir: string) => {
  const filePath = join(dataDir, 'tavern.json');
  let writeChain: Promise<void> = Promise.resolve();

  const readState = async (): Promise<Record<string, unknown> | null> => {
    try {
      const raw = await readFile(filePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      return isValidTavernPayload(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  const writeState = async (state: Record<string, unknown>): Promise<void> => {
    const serialized = `${JSON.stringify(state)}\n`;
    const run = async () => {
      await mkdir(dataDir, { recursive: true });
      const tempPath = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
      await writeFile(tempPath, serialized, 'utf8');
      await rename(tempPath, filePath);
    };
    const next = writeChain.then(run, run);
    writeChain = next.catch(() => {});
    return next;
  };

  return async (request: Request): Promise<Response> => {
    if (request.method === 'GET') {
      const state = await readState();
      return jsonResponse({ state });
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

      await writeState(body);
      return jsonResponse({ ok: true, state: body });
    }

    return jsonResponse({ error: 'Method not allowed.' }, 405);
  };
};
