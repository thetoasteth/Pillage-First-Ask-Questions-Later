import { compressResponse } from './compression.ts';
import { sameOriginPlaceholderBaseUrl } from './config.ts';
import {
  type AssetManifest,
  buildAssetManifest,
  createStaticHandler,
} from './static.ts';
import { createTavernHandler } from './tavern.ts';
import { createVillageLayoutHandler } from './village-layout.ts';

const mutatingMethods = new Set(['DELETE', 'PATCH', 'POST', 'PUT']);
const maxJsonRequestBytes = 64 * 1024;
const maxRpcRequestBytes = 1024 * 1024;
const hostHeaderPattern = /^[A-Za-z0-9.\-:[\]]+$/u;
const chunkUploadPathPattern = /^\/api\/uploads\/[^/]+\/chunks\/\d+$/u;
const worldImportPath = '/api/worlds/import';
const worldSnapshotPathPattern = /^\/api\/worlds\/[^/]+\/snapshot$/u;
const worldRpcPathPattern = /^\/api\/worlds\/[^/]+\/rpc$/u;

export type PocketHandlerOptions = {
  allowedOrigins?: string[];
  clientDir: string;
  /** Brotli/gzip-compress text responses for clients that accept it (default: true). */
  compression?: boolean;
  dataDir?: string;
  remoteApiFetch: (request: Request) => Response | Promise<Response>;
  rewriteSameOriginUrls: boolean;
  worldsHandler?: (request: Request, url: URL) => Response | Promise<Response>;
};

const getRequestOrigin = (request: Request, parsedUrl: URL): string => {
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  const proto =
    forwardedProto === 'http' || forwardedProto === 'https'
      ? forwardedProto
      : parsedUrl.protocol.replace(/:$/u, '');

  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const rawHost = forwardedHost || request.headers.get('host')?.trim();

  if (rawHost && hostHeaderPattern.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }

  return parsedUrl.origin;
};

const isCrossOriginMutationBlocked = (
  request: Request,
  requestOrigin: string,
  allowedOrigins: Set<string>,
): boolean => {
  if (!mutatingMethods.has(request.method)) {
    return false;
  }

  const origin = request.headers.get('origin')?.trim();
  const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();

  if (origin) {
    return origin !== requestOrigin && !allowedOrigins.has(origin);
  }

  if (fetchSite === 'cross-site') {
    return true;
  }

  return false;
};

const readBoundedBody = async (
  request: Request,
  limitBytes: number,
): Promise<Uint8Array | null> => {
  if (!request.body) {
    return new Uint8Array(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > limitBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
};

const rewriteSignedUrlsIfNeeded = async (
  response: Response,
  requestOrigin: string,
): Promise<Response> => {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return response;
  }

  const text = await response.text();
  if (!text.includes(sameOriginPlaceholderBaseUrl)) {
    return new Response(text, {
      headers: response.headers,
      status: response.status,
      statusText: response.statusText,
    });
  }

  const rewritten = text.replaceAll(
    sameOriginPlaceholderBaseUrl,
    requestOrigin,
  );
  const headers = new Headers(response.headers);
  headers.delete('content-length');

  return new Response(rewritten, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};

export const createPocketHandler = ({
  allowedOrigins = [],
  clientDir,
  compression = true,
  dataDir,
  remoteApiFetch,
  rewriteSameOriginUrls,
  worldsHandler,
}: PocketHandlerOptions) => {
  const allowedOriginSet = new Set(allowedOrigins);
  const handleStatic = createStaticHandler(clientDir, { compression });
  const handleTavern = dataDir ? createTavernHandler(dataDir) : null;
  const handleVillageLayout = dataDir
    ? createVillageLayoutHandler(dataDir)
    : null;
  let cachedAssetManifestPromise: Promise<AssetManifest> | null = null;

  const handleRequest = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/health') {
      return remoteApiFetch(request);
    }

    if (pathname === '/api/assets-manifest' && request.method === 'GET') {
      cachedAssetManifestPromise ??= buildAssetManifest(clientDir).catch(
        (error) => {
          cachedAssetManifestPromise = null;
          throw error;
        },
      );
      const manifest = await cachedAssetManifestPromise;
      return new Response(JSON.stringify(manifest), {
        headers: {
          'Cache-Control': 'no-cache',
          'Content-Type': 'application/json; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        },
        status: 200,
      });
    }

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const requestOrigin = getRequestOrigin(request, url);

      if (
        isCrossOriginMutationBlocked(request, requestOrigin, allowedOriginSet)
      ) {
        return new Response(
          JSON.stringify({ error: 'Cross-origin request blocked.' }),
          {
            headers: {
              'Cache-Control': 'no-store',
              'Content-Type': 'application/json; charset=utf-8',
              'X-Content-Type-Options': 'nosniff',
            },
            status: 403,
          },
        );
      }

      let apiRequest = request;

      const isStreamingBinaryUpload =
        chunkUploadPathPattern.test(pathname) ||
        pathname === worldImportPath ||
        worldSnapshotPathPattern.test(pathname);

      if (mutatingMethods.has(request.method) && !isStreamingBinaryUpload) {
        const bodyLimit = worldRpcPathPattern.test(pathname)
          ? maxRpcRequestBytes
          : maxJsonRequestBytes;
        const contentLength = Number(request.headers.get('content-length'));
        if (Number.isFinite(contentLength) && contentLength > bodyLimit) {
          return new Response(
            JSON.stringify({ error: 'Request body is too large.' }),
            {
              headers: {
                'Cache-Control': 'no-store',
                'Content-Type': 'application/json; charset=utf-8',
                'X-Content-Type-Options': 'nosniff',
              },
              status: 413,
            },
          );
        }

        if (request.body) {
          const boundedBody = await readBoundedBody(request, bodyLimit);
          if (boundedBody === null) {
            return new Response(
              JSON.stringify({ error: 'Request body is too large.' }),
              {
                headers: {
                  'Cache-Control': 'no-store',
                  'Content-Type': 'application/json; charset=utf-8',
                  'X-Content-Type-Options': 'nosniff',
                },
                status: 413,
              },
            );
          }

          apiRequest = new Request(request.url, {
            body: boundedBody,
            headers: request.headers,
            method: request.method,
          });
        }
      }

      if (handleTavern && pathname === '/api/tavern') {
        return handleTavern(apiRequest);
      }

      if (handleVillageLayout && pathname === '/api/village-layout') {
        return handleVillageLayout(apiRequest);
      }

      if (
        worldsHandler &&
        (pathname === '/api/worlds' || pathname.startsWith('/api/worlds/'))
      ) {
        return worldsHandler(apiRequest, url);
      }

      const response = await remoteApiFetch(apiRequest);

      if (
        rewriteSameOriginUrls &&
        (pathname.startsWith('/api/game-worlds') ||
          pathname.startsWith('/api/reports'))
      ) {
        return rewriteSignedUrlsIfNeeded(response, requestOrigin);
      }

      return response;
    }

    return handleStatic(request, pathname);
  };

  return async (request: Request): Promise<Response> => {
    const response = await handleRequest(request);
    // Static assets are compressed (and cached) inside the static handler;
    // this streams compression for API responses. Already-encoded bodies,
    // SSE streams and downloads are left untouched.
    return compression ? await compressResponse(request, response) : response;
  };
};
