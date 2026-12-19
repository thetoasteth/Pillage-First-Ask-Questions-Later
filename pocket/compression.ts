import { readFile } from 'node:fs/promises';
import { Duplex } from 'node:stream';
import { promisify } from 'node:util';
import {
  brotliCompress,
  createBrotliCompress,
  createGzip,
  gzip,
  constants as zlibConstants,
} from 'node:zlib';

export type ContentEncoding = 'br' | 'gzip';

/** Responses smaller than this are sent as-is; compression would not pay off. */
export const minCompressibleBytes = 1024;

const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const compressibleMimeTypes = new Set([
  'application/javascript',
  'application/json',
  'application/manifest+json',
  'application/wasm',
  'application/xml',
  'font/otf',
  'font/ttf',
  'image/svg+xml',
  'image/vnd.microsoft.icon',
  'image/x-icon',
]);

const getMimeType = (contentType: string | null): string =>
  (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';

/**
 * Returns true for text-like payloads that benefit from compression. Already
 * compressed formats (PNG/JPEG/WebP/AVIF/WOFF2/audio), SQLite exports, and
 * Server-Sent Events streams (which must flush each event immediately) are
 * excluded.
 */
export const isCompressibleContentType = (
  contentType: string | null,
): boolean => {
  const mimeType = getMimeType(contentType);
  if (!mimeType || mimeType === 'text/event-stream') {
    return false;
  }

  return (
    mimeType.startsWith('text/') ||
    compressibleMimeTypes.has(mimeType) ||
    mimeType.endsWith('+json') ||
    mimeType.endsWith('+xml')
  );
};

/** Picks the best supported encoding from an `Accept-Encoding` header. */
export const negotiateEncoding = (
  acceptEncoding: string | null,
): ContentEncoding | null => {
  if (!acceptEncoding) {
    return null;
  }

  const qualities = new Map<string, number>();
  for (const part of acceptEncoding.split(',')) {
    const [rawName = '', ...params] = part.split(';');
    const name = rawName.trim().toLowerCase();
    if (!name) {
      continue;
    }

    let quality = 1;
    for (const param of params) {
      const match = /^\s*q\s*=\s*([0-9.]+)\s*$/iu.exec(param);
      if (match) {
        quality = Number(match[1]);
      }
    }

    if (Number.isFinite(quality)) {
      qualities.set(name, quality);
    }
  }

  const qualityFor = (name: string): number =>
    qualities.get(name) ?? qualities.get('*') ?? 0;

  const br = qualityFor('br');
  const gz = qualityFor('gzip');

  if (br > 0 && br >= gz) {
    return 'br';
  }
  if (gz > 0) {
    return 'gzip';
  }
  return null;
};

/** Adds `Accept-Encoding` to the `Vary` header so caches keep variants apart. */
export const appendVaryAcceptEncoding = (headers: Headers): void => {
  const existing = headers.get('vary');
  if (!existing) {
    headers.set('Vary', 'Accept-Encoding');
    return;
  }

  const values = existing.split(',').map((value) => value.trim().toLowerCase());
  if (values.includes('*') || values.includes('accept-encoding')) {
    return;
  }

  headers.set('Vary', `${existing}, Accept-Encoding`);
};

/** One-shot, high-ratio compression used for cacheable static assets. */
export const compressBuffer = async (
  input: Buffer,
  encoding: ContentEncoding,
): Promise<Buffer> => {
  if (encoding === 'br') {
    return brotliCompressAsync(input, {
      params: {
        [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
        [zlibConstants.BROTLI_PARAM_QUALITY]: 9,
        [zlibConstants.BROTLI_PARAM_SIZE_HINT]: input.byteLength,
      },
    });
  }

  return gzipAsync(input, { level: 9 });
};

type StaticFileInfo = {
  mtimeMs: number;
  size: number;
};

type CacheEntry = {
  promise: Promise<Buffer>;
  size: number;
  version: string;
};

export type StaticCompressionCacheOptions = {
  /** Upper bound for the sum of cached compressed bodies. */
  maxCacheBytes?: number;
  /** Files larger than this are streamed uncompressed. */
  maxFileBytes?: number;
};

export type StaticCompressor = (
  absolutePath: string,
  info: StaticFileInfo,
  encoding: ContentEncoding,
) => Promise<Buffer | undefined>;

/**
 * Compresses static files once and keeps the result in a small in-memory LRU,
 * keyed by path + encoding and invalidated when mtime/size change. Concurrent
 * requests for the same asset share a single compression job.
 */
export const createStaticCompressionCache = ({
  maxCacheBytes = 96 * 1024 * 1024,
  maxFileBytes = 16 * 1024 * 1024,
}: StaticCompressionCacheOptions = {}): StaticCompressor => {
  const entries = new Map<string, CacheEntry>();
  let totalBytes = 0;

  const evict = (keep: string): void => {
    for (const [key, entry] of entries) {
      if (totalBytes <= maxCacheBytes) {
        return;
      }
      if (key === keep) {
        continue;
      }
      entries.delete(key);
      totalBytes -= entry.size;
    }
  };

  return async (absolutePath, info, encoding) => {
    if (info.size < minCompressibleBytes || info.size > maxFileBytes) {
      return undefined;
    }

    const cacheKey = `${encoding}\u0000${absolutePath}`;
    const version = `${info.mtimeMs}:${info.size}`;
    const existing = entries.get(cacheKey);

    if (existing) {
      entries.delete(cacheKey);
      if (existing.version === version) {
        // Re-insert to mark as most recently used.
        entries.set(cacheKey, existing);
        try {
          return await existing.promise;
        } catch {
          return undefined;
        }
      }
      totalBytes -= existing.size;
    }

    const entry: CacheEntry = {
      promise: readFile(absolutePath).then((input) =>
        compressBuffer(input, encoding),
      ),
      size: 0,
      version,
    };
    entries.set(cacheKey, entry);

    try {
      const output = await entry.promise;
      if (entries.get(cacheKey) === entry && entry.size === 0) {
        entry.size = output.byteLength;
        totalBytes += entry.size;
        evict(cacheKey);
      }
      return output;
    } catch {
      if (entries.get(cacheKey) === entry) {
        entries.delete(cacheKey);
      }
      return undefined;
    }
  };
};

const createCompressionTransform = (
  encoding: ContentEncoding,
): ReadableWritablePair<Uint8Array, Uint8Array> => {
  const compressor =
    encoding === 'br'
      ? createBrotliCompress({
          params: {
            [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
            // Fast setting for per-request API payloads.
            [zlibConstants.BROTLI_PARAM_QUALITY]: 4,
          },
        })
      : createGzip({ level: 6 });

  return Duplex.toWeb(compressor) as unknown as ReadableWritablePair<
    Uint8Array,
    Uint8Array
  >;
};

/**
 * Streams a compressed copy of a dynamic (API) response when the client
 * supports it and the payload is worth compressing. Event streams, file
 * downloads (`Content-Disposition: attachment`), `no-transform` responses and
 * already-encoded bodies pass through untouched.
 */
export const compressResponse = async (
  request: Request,
  response: Response,
): Promise<Response> => {
  if (request.method === 'HEAD' || !response.body) {
    return response;
  }

  const { status } = response;
  if (status < 200 || status === 204 || status === 206 || status === 304) {
    return response;
  }

  const { headers } = response;
  if (headers.has('content-encoding')) {
    return response;
  }

  if (
    /\bno-transform\b/iu.test(headers.get('cache-control') ?? '') ||
    /^\s*attachment\b/iu.test(headers.get('content-disposition') ?? '') ||
    !isCompressibleContentType(headers.get('content-type'))
  ) {
    return response;
  }

  const contentLengthHeader = headers.get('content-length');
  if (
    contentLengthHeader !== null &&
    Number(contentLengthHeader) < minCompressibleBytes
  ) {
    return response;
  }

  const nextHeaders = new Headers(headers);
  appendVaryAcceptEncoding(nextHeaders);

  const encoding = negotiateEncoding(request.headers.get('accept-encoding'));
  if (!encoding) {
    return new Response(response.body, {
      headers: nextHeaders,
      status,
      statusText: response.statusText,
    });
  }

  // Bodies of unknown length: peek until we know the payload is worth
  // compressing, so small JSON replies are not inflated by framing overhead.
  const reader = response.body.getReader();
  const head: Uint8Array[] = [];
  let headBytes = 0;
  let finished = false;
  try {
    while (headBytes < minCompressibleBytes) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      head.push(value);
      headBytes += value.byteLength;
    }
  } catch (error) {
    reader.releaseLock();
    throw error;
  }

  const replayBody = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of head) {
        controller.enqueue(chunk);
      }
      if (finished) {
        reader.releaseLock();
        controller.close();
      }
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        reader.releaseLock();
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  if (finished && headBytes < minCompressibleBytes) {
    return new Response(replayBody, {
      headers: nextHeaders,
      status,
      statusText: response.statusText,
    });
  }

  nextHeaders.delete('content-length');
  nextHeaders.set('Content-Encoding', encoding);

  return new Response(
    replayBody.pipeThrough(createCompressionTransform(encoding)),
    {
      headers: nextHeaders,
      status,
      statusText: response.statusText,
    },
  );
};
