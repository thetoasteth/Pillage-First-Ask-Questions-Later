import type { SerializedError } from '@pillage-first/types/api-events';
import type { RequestContext } from '@pillage-first/types/api-request';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { Server } from '@pillage-first/types/models/server';
import { deserializeError } from '@pillage-first/utils/errors';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';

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

export class PocketNetworkError extends Error {
  public constructor(
    message = 'Unable to reach Pocket server.',
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'PocketNetworkError';
  }
}

export const isPocketNetworkError = (error: unknown): boolean => {
  if (error instanceof PocketNetworkError) {
    return true;
  }

  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  return false;
};

const fetchWithTimeout = async (
  input: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> => {
  const { signal: externalSignal, timeoutMs, ...rest } = init;
  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  let signal = externalSignal;
  if (timeoutMs && timeoutMs > 0) {
    controller = new AbortController();
    const onExternalAbort = () => controller?.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, {
          once: true,
        });
      }
    }
    timer = setTimeout(() => {
      timedOut = true;
      controller?.abort();
    }, timeoutMs);
    signal = controller.signal;
  }

  try {
    const response = await fetch(input, { ...rest, signal });
    if (
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504
    ) {
      throw new PocketNetworkError(
        `Pocket server is temporarily unreachable (${response.status}).`,
      );
    }
    return response;
  } catch (error) {
    if (error instanceof PocketNetworkError) {
      throw error;
    }
    if (timedOut) {
      throw new PocketNetworkError('Timed out contacting Pocket server.', {
        cause: error,
      });
    }
    if (error instanceof TypeError) {
      throw new PocketNetworkError('Unable to reach Pocket server.', {
        cause: error,
      });
    }
    throw error;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
};

export class WorldCheckedOutError extends Error {
  public readonly lease: PublicWorldLease;
  public readonly slug: string;
  public readonly version: number;

  public constructor(
    slug: string,
    lease: PublicWorldLease,
    version: number,
    message?: string,
  ) {
    super(
      message ?? `This game world is currently open on ${lease.deviceName}.`,
    );
    this.name = 'WorldCheckedOutError';
    this.slug = slug;
    this.lease = lease;
    this.version = version;
  }
}

export class WorldSyncConflictError extends Error {
  public readonly code: 'LEASE_LOST' | 'VERSION_CONFLICT';
  public readonly lease?: PublicWorldLease;
  public readonly ownerDeviceName?: string;
  public readonly slug: string;
  public readonly version: number;

  public constructor(
    slug: string,
    code: 'LEASE_LOST' | 'VERSION_CONFLICT',
    version: number,
    lease?: PublicWorldLease,
    message?: string,
    ownerDeviceName?: string,
  ) {
    super(
      message ??
        (code === 'VERSION_CONFLICT'
          ? 'A newer version of this world exists on the Pocket server.'
          : 'This device no longer holds the active lease for this world.'),
    );
    this.name = 'WorldSyncConflictError';
    this.slug = slug;
    this.code = code;
    this.version = version;
    this.lease = lease;
    this.ownerDeviceName = ownerDeviceName ?? lease?.deviceName;
  }
}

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
  options?: { timeoutMs?: number },
): Promise<GameWorldListingEntry | null> => {
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}`,
    {
      cache: 'no-store',
      method: 'GET',
      timeoutMs: options?.timeoutMs,
    },
  );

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

export type ServerWorldVillage = {
  buildingFields: BuildingField[];
  id: number;
  name: string;
};

export const fetchServerWorldVillage = async (
  slug: string,
): Promise<ServerWorldVillage> => {
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/village`,
    { cache: 'no-store', method: 'GET', timeoutMs: 8_000 },
  );

  if (!response.ok) {
    await throwResponseError(response);
  }

  const payload = (await response.json()) as { village: ServerWorldVillage };
  return payload.village;
};

export const checkServerWorldExists = async (
  slug: string,
): Promise<'exists' | 'missing' | 'unreachable'> => {
  try {
    const world = await fetchServerWorld(slug, { timeoutMs: 8_000 });
    return world !== null ? 'exists' : 'missing';
  } catch (error) {
    if (isPocketNetworkError(error)) {
      return 'unreachable';
    }
    return 'unreachable';
  }
};

export const fetchServerWorldExists = async (
  slug: string,
): Promise<boolean> => {
  return (await checkServerWorldExists(slug)) === 'exists';
};

export const openServerWorld = async (
  slug: string,
  options?: {
    deviceId?: string;
    deviceName?: string;
    force?: boolean;
    handoff?: boolean;
  },
): Promise<{
  handedOffFrom?: string;
  lease?: PublicWorldLease;
  leaseId?: string;
  server: GameWorldListingEntry;
  serverTime?: number;
  version: number;
}> => {
  const params = new URLSearchParams();
  if (options?.force) {
    params.set('force', '1');
  }
  if (options?.handoff) {
    params.set('handoff', '1');
  }
  const query = params.size > 0 ? `?${params.toString()}` : '';
  const hasDeviceBody = Boolean(options?.deviceId);
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/open${query}`,
    {
      timeoutMs: 45_000,
      ...(hasDeviceBody
        ? {
            body: JSON.stringify({
              deviceId: options?.deviceId,
              deviceName: options?.deviceName,
              force: options?.force === true,
              handoff: options?.handoff === true,
            }),
            headers: {
              'Content-Type': 'application/json',
            },
          }
        : {}),
      cache: 'no-store',
      method: 'POST',
    },
  );

  if (response.status === 423) {
    const payload = await parseJsonSafe<{
      code?: string;
      error?: string | SerializedError;
      lease?: PublicWorldLease;
      version?: number;
    }>(response);
    if (payload?.lease) {
      const message =
        typeof payload.error === 'string'
          ? payload.error
          : payload.error?.message;
      throw new WorldCheckedOutError(
        slug,
        payload.lease,
        payload.version ?? 1,
        message,
      );
    }
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  const payload = (await response.json()) as {
    handedOffFrom?: string;
    lease?: PublicWorldLease;
    leaseId?: string;
    server: GameWorldListingEntry;
    serverTime?: number;
    version?: number;
  };
  return {
    ...(payload.handedOffFrom ? { handedOffFrom: payload.handedOffFrom } : {}),
    lease: payload.lease,
    leaseId: payload.leaseId,
    server: payload.server,
    serverTime: payload.serverTime,
    version: payload.version ?? payload.server.syncVersion ?? 1,
  };
};

export const checkoutServerWorld = async (
  slug: string,
  options: {
    deviceId: string;
    deviceName: string;
    force?: boolean;
    handoff?: boolean;
    timeoutMs?: number;
  },
): Promise<{
  handedOffFrom?: string;
  lease: PublicWorldLease;
  leaseId: string;
  server: GameWorldListingEntry;
  version: number;
}> => {
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/checkout`,
    {
      body: JSON.stringify({
        deviceId: options.deviceId,
        deviceName: options.deviceName,
        force: options.force,
        handoff: options.handoff,
      }),
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
      timeoutMs: options.timeoutMs ?? 45_000,
    },
  );

  if (response.status === 409) {
    const payload = await parseJsonSafe<{
      code?: string;
      error?: string;
      lease?: PublicWorldLease;
      version?: number;
    }>(response);
    if (payload?.lease) {
      throw new WorldCheckedOutError(
        slug,
        payload.lease,
        payload.version ?? 1,
        payload.error,
      );
    }
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  return (await response.json()) as {
    handedOffFrom?: string;
    lease: PublicWorldLease;
    leaseId: string;
    server: GameWorldListingEntry;
    version: number;
  };
};

export const heartbeatServerWorld = async (
  slug: string,
  leaseId: string,
  options?: { baseVersion?: number; timeoutMs?: number },
): Promise<{
  expiresAt: number;
  savedAt?: number;
  serverTime?: number;
  version: number;
}> => {
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/heartbeat`,
    {
      body: JSON.stringify({
        ...(options?.baseVersion !== undefined
          ? { baseVersion: options.baseVersion }
          : {}),
        leaseId,
      }),
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
      timeoutMs: options?.timeoutMs ?? 12_000,
    },
  );

  if (response.status === 409) {
    const payload = await parseJsonSafe<{
      code?: 'LEASE_LOST' | 'VERSION_CONFLICT';
      error?: string;
      lease?: PublicWorldLease;
      ownerDeviceName?: string;
      version?: number;
    }>(response);
    throw new WorldSyncConflictError(
      slug,
      payload?.code === 'VERSION_CONFLICT' ? 'VERSION_CONFLICT' : 'LEASE_LOST',
      payload?.version ?? 1,
      payload?.lease,
      payload?.error,
      payload?.ownerDeviceName,
    );
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  const result = (await response.json()) as {
    expiresAt: number;
    savedAt?: number;
    serverTime?: number;
    version: number;
    ok?: boolean;
  };
  if (
    !result.ok ||
    !Number.isSafeInteger(result.version) ||
    (options?.baseVersion !== undefined &&
      result.version !== options.baseVersion)
  ) {
    throw new Error('The server did not confirm the current save.');
  }
  return result;
};

export const checkinServerWorld = async (
  slug: string,
  leaseId: string,
  options?: { keepalive?: boolean },
): Promise<void> => {
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/checkin`,
    {
      ...(options?.keepalive ? {} : { timeoutMs: 12_000 }),
      body: JSON.stringify({ leaseId }),
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
      keepalive: options?.keepalive,
      method: 'POST',
    },
  );

  if (!response.ok) {
    await throwResponseError(response);
  }
  const result = (await response.json()) as { ok?: boolean };
  if (!result.ok) {
    throw new Error('Another device took over before handoff.');
  }
};

export type WorldBackup = { id: string; createdAt: number };

export const backupUrl = (slug: string, id?: string) =>
  `/api/worlds/${encodeURIComponent(slug)}/backups${id ? `?id=${encodeURIComponent(id)}` : ''}`;

export const listWorldBackups = async (
  slug: string,
): Promise<{
  backups: WorldBackup[];
  version: number;
}> => {
  const response = await fetchWithTimeout(backupUrl(slug), {
    cache: 'no-store',
    timeoutMs: 12_000,
  });
  if (!response.ok) {
    await throwResponseError(response);
  }
  return response.json();
};

export const restoreWorldBackup = async (
  slug: string,
  leaseId: string,
  id: string,
  baseVersion: number,
): Promise<void> => {
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/restore`,
    {
      body: JSON.stringify({ leaseId, id, baseVersion }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      timeoutMs: 45_000,
    },
  );
  if (!response.ok) {
    await throwResponseError(response);
  }
  const result = (await response.json()) as { version?: number };
  if (result.version !== baseVersion + 1) {
    throw new Error('Restore was not confirmed.');
  }
};

export const downloadServerWorldSnapshot = async (
  slug: string,
  options?: {
    onProgress?: (progress: {
      loadedBytes: number;
      percent: number;
      totalBytes: number;
    }) => void;
  },
): Promise<{
  buffer: ArrayBuffer;
  uncompressedSize: number;
  version: number;
}> => {
  const response = await fetch(
    `/api/worlds/${encodeURIComponent(slug)}/snapshot`,
    {
      cache: 'no-store',
      method: 'GET',
    },
  );

  if (!response.ok) {
    await throwResponseError(response);
  }

  const versionHeader = Number(response.headers.get('x-world-version'));
  const sizeHeader = Number(response.headers.get('x-world-uncompressed-size'));
  const expectedBytes =
    Number.isFinite(sizeHeader) && sizeHeader > 0 ? sizeHeader : 0;

  let buffer: ArrayBuffer;
  if (response.body && options?.onProgress && expectedBytes > 0) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        chunks.push(value);
        loadedBytes += value.byteLength;
        options.onProgress({
          loadedBytes,
          percent: Math.min(
            100,
            Math.round((loadedBytes / expectedBytes) * 100),
          ),
          totalBytes: expectedBytes,
        });
      }
    } finally {
      reader.releaseLock();
    }

    const combined = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = combined.buffer;
  } else {
    buffer = await response.arrayBuffer();
  }

  return {
    buffer,
    uncompressedSize: expectedBytes || buffer.byteLength,
    version:
      Number.isSafeInteger(versionHeader) && versionHeader > 0
        ? versionHeader
        : 1,
  };
};

const gzipCompressBytes = async (
  bytes: Uint8Array,
): Promise<Uint8Array | null> => {
  if (typeof CompressionStream === 'undefined') {
    return null;
  }

  try {
    const stream = new Blob([
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
    ])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const compressed = await new Response(stream).arrayBuffer();
    return new Uint8Array(compressed);
  } catch {
    return null;
  }
};

export const uploadServerWorldSnapshot = async (
  slug: string,
  databaseBytes: Uint8Array,
  options: {
    baseVersion: number;
    leaseId: string;
    uploadId: string;
    timeoutMs: number;
  },
): Promise<{
  expiresAt: number;
  server: GameWorldListingEntry;
  syncedAt: number;
  version: number;
}> => {
  const compressed = await gzipCompressBytes(databaseBytes);
  const bodyBytes = compressed ?? databaseBytes;
  const headers: Record<string, string> = {
    'Content-Type': 'application/vnd.sqlite3',
    'X-Lease-Id': options.leaseId,
    'X-Upload-Id': options.uploadId,
  };

  if (compressed) {
    headers['Content-Encoding'] = 'gzip';
  }
  headers['X-Base-Version'] = String(options.baseVersion);
  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/snapshot`,
    {
      body: bodyBytes.buffer.slice(
        bodyBytes.byteOffset,
        bodyBytes.byteOffset + bodyBytes.byteLength,
      ) as ArrayBuffer,
      cache: 'no-store',
      headers,
      method: 'PUT',
      timeoutMs: options.timeoutMs,
    },
  );

  if (response.status === 409) {
    const payload = await parseJsonSafe<{
      code?: 'LEASE_LOST' | 'VERSION_CONFLICT';
      error?: string;
      lease?: PublicWorldLease;
      version?: number;
    }>(response);
    throw new WorldSyncConflictError(
      slug,
      payload?.code === 'VERSION_CONFLICT' ? 'VERSION_CONFLICT' : 'LEASE_LOST',
      payload?.version ?? 1,
      payload?.lease,
      payload?.error,
    );
  }

  if (!response.ok) {
    await throwResponseError(response);
  }

  const receipt = (await response.json()) as {
    expiresAt: number;
    server: GameWorldListingEntry;
    syncedAt: number;
    version: number;
  };
  if (
    receipt.version !== options.baseVersion + 1 ||
    !Number.isFinite(receipt.syncedAt) ||
    receipt.server?.lastUploadId !== options.uploadId
  ) {
    throw new Error('The server did not confirm the uploaded snapshot.');
  }
  return receipt;
};

let cachedLatencySample: { measuredAt: number; rttMs: number } | null = null;
const latencyCacheTtlMs = 5 * 60 * 1000;

export const getCachedServerLatencyMs = (): number | null => {
  if (!cachedLatencySample) {
    return null;
  }
  return cachedLatencySample.rttMs;
};

export const measureServerLatencyMs = async (options?: {
  force?: boolean;
}): Promise<number | null> => {
  const now = Date.now();
  if (
    !options?.force &&
    cachedLatencySample &&
    now - cachedLatencySample.measuredAt < latencyCacheTtlMs
  ) {
    return cachedLatencySample.rttMs;
  }

  const startedAt = performance.now();
  try {
    const response = await fetchWithTimeout('/health', {
      cache: 'no-store',
      method: 'GET',
      timeoutMs: 4_000,
    });
    if (!response.ok) {
      return cachedLatencySample?.rttMs ?? null;
    }
  } catch {
    return null;
  }

  const rttMs = Math.round(performance.now() - startedAt);
  cachedLatencySample = { measuredAt: Date.now(), rttMs };
  return rttMs;
};

export const rpcServerWorld = async (
  slug: string,
  request: {
    body?: unknown;
    context: RequestContext;
    leaseId?: string;
    method: string;
    url: string;
  },
): Promise<{ data: unknown }> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (request.leaseId) {
    headers['X-Lease-Id'] = request.leaseId;
  }

  const response = await fetchWithTimeout(
    `/api/worlds/${encodeURIComponent(slug)}/rpc`,
    {
      body: JSON.stringify({
        body: request.body ?? null,
        context: request.context,
        method: request.method,
        url: request.url,
      }),
      cache: 'no-store',
      headers,
      method: 'POST',
    },
  );

  if (response.status === 423) {
    const payload = await parseJsonSafe<{
      code?: string;
      error?: string | SerializedError;
      lease?: PublicWorldLease;
      version?: number;
    }>(response);
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : payload?.error?.message;
    throw new WorldSyncConflictError(
      slug,
      'LEASE_LOST',
      payload?.version ?? 1,
      payload?.lease,
      message,
    );
  }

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

export const createServerWorldEventsSource = (
  slug: string,
  leaseId?: string,
): EventSource => {
  const query = leaseId ? `?leaseId=${encodeURIComponent(leaseId)}` : '';
  return new EventSource(
    `/api/worlds/${encodeURIComponent(slug)}/events${query}`,
  );
};

export const createServerWorldLeaseEventsSource = (
  slug: string,
): EventSource => {
  return new EventSource(
    `/api/worlds/${encodeURIComponent(slug)}/lease-events`,
  );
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
    throw new Error(
      'World creation finished without returning world metadata.',
    );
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
