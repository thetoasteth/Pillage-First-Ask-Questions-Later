import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import type { AppConfig } from '../apps/remote-api/src/config.ts';

const minimumSecretLength = 32;
export const sameOriginPlaceholderBaseUrl =
  'http://pockets-same-origin.invalid';

type PersistedSecrets = {
  apiToken: string;
  uploadUrlSecret: string;
};

export type PocketServerConfig = {
  apiConfig: AppConfig;
  clientDir: string;
  dataDir: string;
  host: string;
  port: number;
  rewriteSameOriginUrls: boolean;
  usedGeneratedApiToken: boolean;
  workerScriptPath: string;
};

const getPositiveInteger = (
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
): number => {
  const value = env[name]?.trim();

  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);

  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative integer.`);
  }

  return parsed;
};

const isPathInside = (parent: string, child: string): boolean => {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

const generateSecret = (): string => randomBytes(32).toString('base64url');

const isValidSecret = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length >= minimumSecretLength;

const loadOrCreateSecrets = async (
  dataDir: string,
): Promise<PersistedSecrets> => {
  const secretsPath = join(dataDir, 'pocket-secrets.json');

  try {
    const raw = await readFile(secretsPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedSecrets>;

    if (
      isValidSecret(parsed.apiToken) &&
      isValidSecret(parsed.uploadUrlSecret)
    ) {
      return {
        apiToken: parsed.apiToken.trim(),
        uploadUrlSecret: parsed.uploadUrlSecret.trim(),
      };
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code && code !== 'ENOENT') {
      throw error;
    }
  }

  const generated: PersistedSecrets = {
    apiToken: generateSecret(),
    uploadUrlSecret: generateSecret(),
  };

  await mkdir(dataDir, { recursive: true });
  const tempPath = `${secretsPath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(generated, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
  await rename(tempPath, secretsPath);

  return generated;
};

export const loadPocketConfig = async (
  env: NodeJS.ProcessEnv = process.env,
  options: {
    appDirectory?: string;
    clientDir?: string;
    workerScriptPath?: string;
  } = {},
): Promise<PocketServerConfig> => {
  const appDirectory = resolve(options.appDirectory ?? process.cwd());
  const clientDir = resolve(
    options.clientDir ??
      env.POCKETS_CLIENT_DIR ??
      join(appDirectory, 'apps/web/build/client'),
  );
  const workerScriptPath = resolve(
    options.workerScriptPath ??
      env.POCKETS_ENGINE_WORKER ??
      join(appDirectory, 'pocket/build/game-engine-worker.mjs'),
  );
  const dataDir = resolve(
    env.DATA_DIR?.trim() || env.APP_DATA_DIRECTORY?.trim() || '/data',
  );

  if (isPathInside(appDirectory, dataDir)) {
    throw new Error(
      'DATA_DIR must be outside the application directory so state persists across updates.',
    );
  }

  const host = env.HOST?.trim() || '0.0.0.0';
  const port = getPositiveInteger(env, 'PORT', 8080);

  if (port < 1 || port > 65_535) {
    throw new Error('PORT must be between 1 and 65535.');
  }

  const explicitApiToken = env.API_TOKEN?.trim();
  const explicitUploadSecret = env.UPLOAD_URL_SECRET?.trim();

  if (explicitApiToken && explicitApiToken.length < minimumSecretLength) {
    throw new Error('API_TOKEN must be at least 32 characters long.');
  }

  if (
    explicitUploadSecret &&
    explicitUploadSecret.length < minimumSecretLength
  ) {
    throw new Error('UPLOAD_URL_SECRET must be at least 32 characters long.');
  }

  const needsGeneratedSecrets = !explicitApiToken || !explicitUploadSecret;
  const persistedSecrets = needsGeneratedSecrets
    ? await loadOrCreateSecrets(dataDir)
    : undefined;

  const apiToken = explicitApiToken || persistedSecrets!.apiToken;
  const uploadUrlSecret =
    explicitUploadSecret || persistedSecrets!.uploadUrlSecret;

  const explicitPublicBaseUrl = env.PUBLIC_BASE_URL?.trim();
  let publicBaseUrl = sameOriginPlaceholderBaseUrl;
  let rewriteSameOriginUrls = true;

  if (explicitPublicBaseUrl) {
    let parsed: URL;
    try {
      parsed = new URL(explicitPublicBaseUrl);
    } catch (error) {
      throw new Error('PUBLIC_BASE_URL must be an absolute URL.', {
        cause: error,
      });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('PUBLIC_BASE_URL must use http or https.');
    }

    publicBaseUrl = parsed.toString();
    rewriteSameOriginUrls = false;
  }

  const maxFileBytes = getPositiveInteger(
    env,
    'MAX_FILE_BYTES',
    250 * 1024 * 1024,
  );
  const maxReportBytes = getPositiveInteger(
    env,
    'MAX_REPORT_BYTES',
    250 * 1024 * 1024,
  );
  const maxChunkBytes = getPositiveInteger(
    env,
    'MAX_CHUNK_BYTES',
    8 * 1024 * 1024,
  );

  if (
    maxFileBytes === 0 ||
    maxReportBytes === 0 ||
    maxChunkBytes === 0 ||
    maxChunkBytes > maxFileBytes ||
    maxFileBytes > maxReportBytes
  ) {
    throw new Error(
      'Upload limits must be positive and internally consistent.',
    );
  }

  const allowedOrigins = env.ALLOWED_ORIGIN?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    apiConfig: {
      apiToken,
      allowedOrigins: allowedOrigins?.length ? allowedOrigins : undefined,
      appDirectory,
      dataDirectory: dataDir,
      maxChunkBytes,
      maxFileBytes,
      maxReportBytes,
      publicBaseUrl,
      uploadLinkTtlMinutes: getPositiveInteger(
        env,
        'UPLOAD_LINK_TTL_MINUTES',
        24 * 60,
      ),
      uploadUrlSecret,
    },
    clientDir,
    dataDir,
    host,
    port,
    rewriteSameOriginUrls,
    usedGeneratedApiToken: !explicitApiToken,
    workerScriptPath,
  };
};
