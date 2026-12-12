import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const inviteCodePattern = /^[A-Za-z0-9_-]{2,32}$/u;
const cacheTtlMs = 15 * 60 * 1000;

type CachedDiscordEntry = {
  fetchedAt: number;
  memberCount: number;
};

type DiscordCacheStore = Record<string, CachedDiscordEntry>;

export type DiscordMembersOptions = {
  dataDir: string;
  fetchImpl?: typeof fetch;
  gatewayUrl?: string;
  now?: () => number;
};

const readCacheFile = async (cachePath: string): Promise<DiscordCacheStore> => {
  try {
    const raw = await readFile(cachePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as DiscordCacheStore;
    }
  } catch {
    // Missing or unreadable cache file starts empty.
  }

  return {};
};

const writeCacheFile = async (
  cacheDir: string,
  cachePath: string,
  entries: DiscordCacheStore,
): Promise<void> => {
  await mkdir(cacheDir, { recursive: true });
  const tempPath = `${cachePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
  await rename(tempPath, cachePath);
};

const jsonResponse = (
  body: unknown,
  status = 200,
  cacheControl = 'public, max-age=60',
): Response =>
  new Response(JSON.stringify(body), {
    headers: {
      'Cache-Control': cacheControl,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
    status,
  });

export const createDiscordMembersHandler = ({
  dataDir,
  fetchImpl = fetch,
  gatewayUrl,
  now = Date.now,
}: DiscordMembersOptions) => {
  const cacheDir = join(dataDir, 'cache');
  const cachePath = join(cacheDir, 'discord-members.json');
  const memoryCache = new Map<string, CachedDiscordEntry>();
  let loadedFromDisk = false;

  const ensureLoaded = async (): Promise<void> => {
    if (loadedFromDisk) {
      return;
    }

    loadedFromDisk = true;
    const diskEntries = await readCacheFile(cachePath);
    for (const [code, entry] of Object.entries(diskEntries)) {
      if (
        typeof entry?.memberCount === 'number' &&
        Number.isSafeInteger(entry.memberCount) &&
        entry.memberCount >= 0 &&
        typeof entry.fetchedAt === 'number'
      ) {
        memoryCache.set(code, entry);
      }
    }
  };

  return async (request: Request, url: URL): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
        headers: {
          Allow: 'GET, HEAD',
          'Content-Type': 'application/json; charset=utf-8',
        },
        status: 405,
      });
    }

    const inviteCode = url.searchParams.get('code')?.trim() ?? '';
    if (!inviteCodePattern.test(inviteCode)) {
      return jsonResponse({ error: 'Invalid invite code.' }, 400, 'no-store');
    }

    await ensureLoaded();

    const cached = memoryCache.get(inviteCode);
    const currentTime = now();

    if (cached && currentTime - cached.fetchedAt < cacheTtlMs) {
      return request.method === 'HEAD'
        ? new Response(null, {
            headers: {
              'Cache-Control': 'public, max-age=60',
              'Content-Type': 'application/json; charset=utf-8',
            },
            status: 200,
          })
        : jsonResponse({ memberCount: cached.memberCount });
    }

    const endpoint = `https://discord.com/api/v10/invites/${encodeURIComponent(inviteCode)}?with_counts=true`;
    const activeGateway = gatewayUrl ?? process.env.POCKETS_HTTPS_GATEWAY;
    const upstreamUrl = activeGateway
      ? new URL('/fetch', activeGateway)
      : new URL(endpoint);

    if (activeGateway) {
      upstreamUrl.searchParams.set('url', endpoint);
    }

    try {
      const upstreamResponse = await fetchImpl(upstreamUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Pillage-First-Pocket',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(5_000),
      });

      if (!upstreamResponse.ok) {
        throw new Error(`Discord API returned ${upstreamResponse.status}`);
      }

      const payload = (await upstreamResponse.json()) as {
        approximate_member_count?: unknown;
      };
      const memberCount = payload.approximate_member_count;

      if (
        typeof memberCount !== 'number' ||
        !Number.isSafeInteger(memberCount) ||
        memberCount < 0
      ) {
        throw new Error('Unexpected Discord API response.');
      }

      const entry: CachedDiscordEntry = {
        fetchedAt: currentTime,
        memberCount,
      };
      memoryCache.set(inviteCode, entry);

      try {
        await writeCacheFile(
          cacheDir,
          cachePath,
          Object.fromEntries(memoryCache.entries()),
        );
      } catch {
        // Cache persistence failure should not break the response.
      }

      return request.method === 'HEAD'
        ? new Response(null, {
            headers: {
              'Cache-Control': 'public, max-age=60',
              'Content-Type': 'application/json; charset=utf-8',
            },
            status: 200,
          })
        : jsonResponse({ memberCount });
    } catch {
      if (cached) {
        return request.method === 'HEAD'
          ? new Response(null, {
              headers: {
                'Cache-Control': 'public, max-age=60',
                'Content-Type': 'application/json; charset=utf-8',
              },
              status: 200,
            })
          : jsonResponse({ memberCount: cached.memberCount });
      }

      return jsonResponse(
        { error: 'Failed to fetch Discord data.' },
        502,
        'no-store',
      );
    }
  };
};
