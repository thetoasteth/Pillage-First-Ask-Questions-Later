import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import {
  appendVaryAcceptEncoding,
  createStaticCompressionCache,
  isCompressibleContentType,
  negotiateEncoding,
  type StaticCompressor,
} from './compression.ts';

type RedirectRule = {
  force: boolean;
  pattern: RegExp;
  status: number;
  target: string;
};

type HeaderRule = {
  headers: Array<[string, string]>;
  pattern: RegExp;
};

const mimeTypes: Record<string, string> = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

const blockedStaticFiles = new Set(['/_headers', '/_redirects']);

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

const compileRedirectPattern = (source: string): RegExp => {
  const normalized =
    source.length > 1 && source.endsWith('/') ? source.slice(0, -1) : source;

  if (normalized === '/*') {
    return /^\/.*$/u;
  }

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) {
    return /^\/$/u;
  }

  const regexParts = segments.map((segment, index) => {
    if (segment === '*' && index === segments.length - 1) {
      return '(?:/.*)?';
    }
    if (segment.startsWith(':')) {
      return '/[^/]+';
    }
    return `/${escapeRegex(segment)}`;
  });

  return new RegExp(`^${regexParts.join('')}/?$`, 'u');
};

export const parseRedirects = (content: string): RedirectRule[] => {
  const rules: RedirectRule[] = [];

  for (const rawLine of content.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const parts = line.split(/\s+/u);
    if (parts.length < 2) {
      continue;
    }

    const [source, target, rawStatus] = parts;
    const force = rawStatus?.endsWith('!') ?? false;
    const parsedStatus = rawStatus
      ? Number.parseInt(rawStatus.replace(/!$/u, ''), 10)
      : 301;
    const status = Number.isSafeInteger(parsedStatus) ? parsedStatus : 200;

    rules.push({
      force,
      pattern: compileRedirectPattern(source),
      status,
      target,
    });
  }

  return rules;
};

const compileHeaderPattern = (pattern: string): RegExp => {
  const escaped = escapeRegex(pattern).replaceAll('\\*', '.*');
  return new RegExp(`^${escaped}$`, 'u');
};

export const parseHeaders = (content: string): HeaderRule[] => {
  const rules: HeaderRule[] = [];
  let current: HeaderRule | undefined;

  for (const rawLine of content.split(/\r?\n/u)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    if (!/^\s/u.test(rawLine)) {
      current = {
        headers: [],
        pattern: compileHeaderPattern(trimmed),
      };
      rules.push(current);
      continue;
    }

    if (!current) {
      continue;
    }

    const colonIndex = trimmed.indexOf(':');
    if (colonIndex <= 0) {
      continue;
    }

    const name = trimmed.slice(0, colonIndex).trim();
    const value = trimmed.slice(colonIndex + 1).trim();

    if (name && value && !name.toLowerCase().startsWith('netlify-')) {
      current.headers.push([name, value]);
    }
  }

  return rules;
};

const resolveSafePath = (
  clientDir: string,
  requestPath: string,
): string | undefined => {
  if (
    requestPath.includes('\0') ||
    requestPath.includes('\\') ||
    requestPath.split('/').includes('..')
  ) {
    return undefined;
  }

  const normalized = normalize(requestPath);
  const relativePath = normalized.replace(/^[/\\]+/u, '');
  const absolutePath = resolve(clientDir, relativePath);

  if (
    absolutePath !== clientDir &&
    !absolutePath.startsWith(`${clientDir}${sep}`)
  ) {
    return undefined;
  }

  return absolutePath;
};

export type StaticHandler = (
  request: Request,
  pathname: string,
) => Promise<Response>;

export type StaticHandlerOptions = {
  /** Serve Brotli/gzip-compressed text assets when the client accepts them. */
  compression?: boolean;
};

export const createStaticHandler = (
  clientDir: string,
  { compression = true }: StaticHandlerOptions = {},
): StaticHandler => {
  const resolvedClientDir = resolve(clientDir);
  const compressStatic: StaticCompressor | undefined = compression
    ? createStaticCompressionCache()
    : undefined;
  const redirectsPath = join(resolvedClientDir, '_redirects');
  const headersPath = join(resolvedClientDir, '_headers');

  const redirectRules = existsSync(redirectsPath)
    ? parseRedirects(readFileSync(redirectsPath, 'utf8'))
    : [];
  const headerRules = existsSync(headersPath)
    ? parseHeaders(readFileSync(headersPath, 'utf8'))
    : [];

  const getFileStats = async (filePath: string) => {
    try {
      const info = await stat(filePath);
      return info.isFile() ? info : undefined;
    } catch {
      return undefined;
    }
  };

  const serveFile = async (
    request: Request,
    requestPath: string,
    targetPath: string,
    status: number,
  ): Promise<Response | undefined> => {
    if (blockedStaticFiles.has(targetPath)) {
      return undefined;
    }

    const absolutePath = resolveSafePath(resolvedClientDir, targetPath);
    if (!absolutePath) {
      return undefined;
    }

    const info = await getFileStats(absolutePath);
    if (!info) {
      return undefined;
    }

    const extension = extname(absolutePath).toLowerCase();
    const contentType = mimeTypes[extension] ?? 'application/octet-stream';
    const headers = new Headers({
      'Content-Length': String(info.size),
      'Content-Type': contentType,
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    });

    let hasCacheControl = false;
    for (const rule of headerRules) {
      if (rule.pattern.test(requestPath) || rule.pattern.test(targetPath)) {
        for (const [name, value] of rule.headers) {
          headers.set(name, value);
          if (name.toLowerCase() === 'cache-control') {
            hasCacheControl = true;
          }
        }
      }
    }

    if (!hasCacheControl && extension === '.html') {
      headers.set('Cache-Control', 'no-cache');
    }

    if (compressStatic && isCompressibleContentType(contentType)) {
      appendVaryAcceptEncoding(headers);

      const encoding = negotiateEncoding(request.headers.get('accept-encoding'));
      if (encoding && request.method !== 'HEAD') {
        const compressed = await compressStatic(absolutePath, info, encoding);
        if (compressed && compressed.byteLength < info.size) {
          headers.set('Content-Encoding', encoding);
          headers.set('Content-Length', String(compressed.byteLength));
          return new Response(new Uint8Array(compressed), { headers, status });
        }
      }
    }

    if (request.method === 'HEAD') {
      return new Response(null, { headers, status });
    }

    return new Response(
      Readable.toWeb(createReadStream(absolutePath)) as ReadableStream,
      { headers, status },
    );
  };

  return async (request: Request, rawPathname: string): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        headers: { Allow: 'GET, HEAD' },
        status: 405,
      });
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(rawPathname);
    } catch {
      return new Response('Bad Request', { status: 400 });
    }

    if (pathname.includes('\0')) {
      return new Response('Bad Request', { status: 400 });
    }

    // Check forced redirect rules (such as `/not-found /not-found/index.html 404!`) first.
    for (const rule of redirectRules) {
      if (rule.force && rule.pattern.test(pathname)) {
        const response = await serveFile(
          request,
          pathname,
          rule.target,
          rule.status,
        );
        if (response) {
          return response;
        }
      }
    }

    // Serve exact static files if present.
    if (!pathname.endsWith('/')) {
      const exactResponse = await serveFile(request, pathname, pathname, 200);
      if (exactResponse) {
        return exactResponse;
      }
    }

    // Serve pre-rendered directory index if present.
    const indexPath = pathname.endsWith('/')
      ? `${pathname}index.html`
      : `${pathname}/index.html`;
    const indexResponse = await serveFile(request, pathname, indexPath, 200);
    if (indexResponse) {
      return indexResponse;
    }

    // Evaluate non-forced _redirects rules in order.
    for (const rule of redirectRules) {
      if (!rule.force && rule.pattern.test(pathname)) {
        if (rule.status >= 300 && rule.status < 400) {
          return new Response(null, {
            headers: { Location: rule.target },
            status: rule.status,
          });
        }

        const response = await serveFile(
          request,
          pathname,
          rule.target,
          rule.status,
        );
        if (response) {
          return response;
        }
      }
    }

    // Final fallback to SPA shell or 404.
    const fallback = await serveFile(
      request,
      pathname,
      '/not-found/index.html',
      404,
    );
    if (fallback) {
      return fallback;
    }

    return new Response('Not Found', {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      },
      status: 404,
    });
  };
};
