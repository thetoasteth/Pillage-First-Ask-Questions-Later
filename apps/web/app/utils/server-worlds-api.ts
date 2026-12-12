import type { SerializedError } from '@pillage-first/types/api-events';
import type { RequestContext } from '@pillage-first/types/api-request';
import type { Server } from '@pillage-first/types/models/server';
import { deserializeError } from '@pillage-first/utils/errors';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';

const parseJsonSafe = async <T>(response: Response): Promise<T | null> => {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
};

const throwResponseError = async (response: Response): Promise<never> => {
  const payload = await parseJsonSafe<{
    error?: string | SerializedError;
  }>(response);

  if (payload?.error && typeof payload.error === 'object') {
    throw deserializeError(payload.error);
  }

  throw new Error(
    typeof payload?.error === 'string'
      ? payload.error
      : `Request failed (${response.status}).`,
  );
};

export const fetchServerWorlds = async (): Promise<GameWorldListingEntry[]> => {
  const response = await fetch('/api/worlds', {
    cache: 'no-store',
    method: 'GET',
  });

  if (!response.ok) {
    await throwResponseError(response);
  }

  const payload = (await response.json()) as {
    worlds: GameWorldListingEntry[];
  };
  return payload.worlds;
};

export const fetchServerWorld = async (
  slug: string,
): Promise<GameWorldListingEntry | null> => {
  const response = await fetch(`/api/worlds/${encodeURIComponent(slug)}`, {
    cache: 'no-store',
    method: 'GET',
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  const payload = (await response.json()) as {
    world: GameWorldListingEntry;
  };
  return payload.world;
};

export const fetchServerWorldExists = async (
  slug: string,
): Promise<boolean> => {
  try {
    const world = await fetchServerWorld(slug);
    return world !== null;
  } catch {
    return false;
  }
};

export const openServerWorld = async (
  slug: string,
): Promise<GameWorldListingEntry> => {
  const response = await fetch(`/api/worlds/${encodeURIComponent(slug)}/open`, {
    cache: 'no-store',
    method: 'POST',
  });

  if (!response.ok) {
    await throwResponseError(response);
  }

  const payload = (await response.json()) as {
    server: GameWorldListingEntry;
  };
  return payload.server;
};

export const rpcServerWorld = async (
  slug: string,
  request: {
    body?: unknown;
    context: RequestContext;
    method: string;
    url: string;
  },
): Promise<{ data: unknown }> => {
  const response = await fetch(`/api/worlds/${encodeURIComponent(slug)}/rpc`, {
    body: JSON.stringify({
      body: request.body ?? null,
      context: request.context,
      method: request.method,
      url: request.url,
    }),
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'POST',
  });

  if (!response.ok) {
    await throwResponseError(response);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/octet-stream')) {
    const buffer = await response.arrayBuffer();
    return { data: new Uint8Array(buffer) };
  }

  return (await response.json()) as { data: unknown };
};

export const createServerWorldEventsSource = (slug: string): EventSource => {
  return new EventSource(`/api/worlds/${encodeURIComponent(slug)}/events`);
};

export const createServerWorld = async (
  server: Server,
  onProgress: () => void,
): Promise<Server> => {
  const response = await fetch('/api/worlds', {
    body: JSON.stringify(server),
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'POST',
  });

  if (!response.ok) {
    await throwResponseError(response);
  }

  if (!response.body) {
    throw new Error('World creation stream was empty.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let createdServer: Server | null = null;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          continue;
        }

        const event = JSON.parse(line) as
          | { type: 'progress' }
          | { type: 'result'; server: Server }
          | { type: 'error'; error: SerializedError };

        if (event.type === 'progress') {
          onProgress();
        } else if (event.type === 'result') {
          createdServer = event.server;
        } else if (event.type === 'error') {
          throw deserializeError(event.error);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  const trailing = buffer.trim();
  if (trailing) {
    const event = JSON.parse(trailing) as
      | { type: 'progress' }
      | { type: 'result'; server: Server }
      | { type: 'error'; error: SerializedError };
    if (event.type === 'result') {
      createdServer = event.server;
    } else if (event.type === 'error') {
      throw deserializeError(event.error);
    }
  }

  if (!createdServer) {
    throw new Error('World creation finished without returning world metadata.');
  }

  return createdServer;
};

export const importServerWorld = async (
  databaseBuffer: ArrayBuffer,
  options?: {
    lastOpenedAt?: number;
    preserveSlug?: boolean;
  },
): Promise<{ alreadyExisted: boolean; server: Server }> => {
  const params = new URLSearchParams();
  if (options?.preserveSlug) {
    params.set('preserveSlug', '1');
  }
  if (options?.lastOpenedAt && Number.isSafeInteger(options.lastOpenedAt)) {
    params.set('lastOpenedAt', String(options.lastOpenedAt));
  }

  const query = params.toString();
  const path = query ? `/api/worlds/import?${query}` : '/api/worlds/import';

  const response = await fetch(path, {
    body: databaseBuffer,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/vnd.sqlite3',
    },
    method: 'POST',
  });

  if (!response.ok) {
    await throwResponseError(response);
  }

  return (await response.json()) as {
    alreadyExisted: boolean;
    server: Server;
  };
};

export const exportServerWorldDatabase = async (
  slug: string,
): Promise<ArrayBuffer> => {
  const response = await fetch(
    `/api/worlds/${encodeURIComponent(slug)}/export`,
    {
      cache: 'no-store',
      method: 'GET',
    },
  );

  if (!response.ok) {
    await throwResponseError(response);
  }

  return response.arrayBuffer();
};

export const duplicateServerWorld = async (slug: string): Promise<Server> => {
  const response = await fetch(
    `/api/worlds/${encodeURIComponent(slug)}/duplicate`,
    {
      cache: 'no-store',
      method: 'POST',
    },
  );

  if (!response.ok) {
    await throwResponseError(response);
  }

  const payload = (await response.json()) as { server: Server };
  return payload.server;
};

export const deleteServerWorld = async (slug: string): Promise<void> => {
  const response = await fetch(`/api/worlds/${encodeURIComponent(slug)}`, {
    cache: 'no-store',
    method: 'DELETE',
  });

  if (!response.ok) {
    await throwResponseError(response);
  }
};
