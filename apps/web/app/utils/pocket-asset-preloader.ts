import type { Tribe } from '@pillage-first/types/models/tribe';
import { env } from '@pillage-first/utils/env';

export type AssetManifestEntry = {
  path: string;
  size: number;
};

export type AssetManifest = {
  buildId: string;
  files: AssetManifestEntry[];
  totalBytes: number;
};

export type AssetPreloadProgress = {
  completedBytes: number;
  completedFiles: number;
  percent: number;
  totalBytes: number;
  totalFiles: number;
};

/** Shared with Workbox CacheFirst in vite.config.ts. */
export const POCKET_LOCAL_ASSETS_CACHE_NAME = 'pillage-first-local-assets-v1';

const PRELOADED_BUILD_KEY = 'pillage-first:preloaded-build-id';
const PRELOADED_TRIBE_BUILD_KEY_PREFIX =
  'pillage-first:preloaded-tribe-build-id:';
const TRIBE_ILLUSTRATIONS_PREFIX = '/illustrations/tribes/';
const PRELOAD_CONCURRENCY = 12;

// Local blob: URLs backed by Cache Storage so <img> and SVG <image> render
// instantaneously (<1 ms) even on iOS Safari / WebViews before SW activation.
const cachedBlobUrls = new Map<string, string>();
const warmedBackdropImages = new Set<HTMLImageElement>();
let hydratedDefaultFromCache = false;
const hydratedTribesFromCache = new Set<Tribe>();
let cachedManifest: AssetManifest | null = null;
const inFlightTribePreloads = new Map<Tribe, Promise<void>>();

export const resolveCachedAssetUrl = (assetPath: string): string => {
  return cachedBlobUrls.get(assetPath) ?? assetPath;
};

const isIllustrationPath = (path: string): boolean =>
  path.startsWith('/illustrations/');

/**
 * Cross-tribe pack fallback chain: tribes can share another tribe's themed
 * pack without duplicating files on disk (for example, Spartans share Roman
 * classical Mediterranean biomes & utility buildings alongside Spartan assets).
 */
export const TRIBE_ILLUSTRATION_FALLBACK_PACKS: Partial<
  Record<Tribe, readonly Tribe[]>
> = {
  spartans: ['romans'],
};

export const getTribeIllustrationPackChain = (
  tribe: Tribe,
): readonly Tribe[] => {
  const shared = TRIBE_ILLUSTRATION_FALLBACK_PACKS[tribe];
  return shared ? [tribe, ...shared] : [tribe];
};

export const isTribeIllustrationPath = (path: string): boolean =>
  path.startsWith(TRIBE_ILLUSTRATIONS_PREFIX);

export const isIllustrationForTribe = (path: string, tribe: Tribe): boolean =>
  getTribeIllustrationPackChain(tribe).some((packTribe) =>
    path.startsWith(`${TRIBE_ILLUSTRATIONS_PREFIX}${packTribe}/`),
  );

const shouldPreDecodeImage = (path: string): boolean => {
  const filename = path.slice(path.lastIndexOf('/') + 1);
  return (
    path.startsWith('/illustrations/') &&
    !path.includes('/full/') &&
    (filename.startsWith('valley-backdrop') ||
      filename.startsWith('village-backdrop') ||
      filename.startsWith('biome-'))
  );
};

const registerBlobUrl = async (
  path: string,
  response: Response,
): Promise<void> => {
  if (!isIllustrationPath(path) || cachedBlobUrls.has(path)) {
    return;
  }

  try {
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    cachedBlobUrls.set(path, blobUrl);

    if (shouldPreDecodeImage(path) && typeof Image !== 'undefined') {
      const img = new Image();
      img.decoding = 'async';
      img.src = blobUrl;
      warmedBackdropImages.add(img);
      void img.decode?.().catch(() => {});
    }
  } catch {
    // Ignore blob creation failures; normal URL fallback still works.
  }
};

const openLocalAssetsCache = async (): Promise<Cache | null> => {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }
  try {
    return await window.caches.open(POCKET_LOCAL_ASSETS_CACHE_NAME);
  } catch {
    return null;
  }
};

/**
 * Hydrates in-memory blob: URLs for cached /illustrations/* entries straight
 * from local Cache Storage (zero network requests). When `tribe` is omitted,
 * only default (non-tribe) illustrations are hydrated; when `tribe` is passed,
 * only that tribe's cached illustrations are hydrated so unused tribes never
 * occupy memory.
 */
export const hydrateIllustrationBlobUrlsFromCache = async (
  tribe?: Tribe,
): Promise<void> => {
  if (typeof window === 'undefined') {
    return;
  }
  if (tribe) {
    if (hydratedTribesFromCache.has(tribe)) {
      return;
    }
  } else if (hydratedDefaultFromCache) {
    return;
  }

  const cache = await openLocalAssetsCache();
  if (!cache) {
    return;
  }

  try {
    const requests = await cache.keys();
    await Promise.all(
      requests.map(async (req) => {
        const pathname = new URL(req.url).pathname;
        if (!isIllustrationPath(pathname) || cachedBlobUrls.has(pathname)) {
          return;
        }
        if (tribe) {
          if (!isIllustrationForTribe(pathname, tribe)) {
            return;
          }
        } else if (isTribeIllustrationPath(pathname)) {
          return;
        }
        const matched = await cache.match(req);
        if (matched) {
          await registerBlobUrl(pathname, matched);
        }
      }),
    );
    if (tribe) {
      hydratedTribesFromCache.add(tribe);
    } else {
      hydratedDefaultFromCache = true;
    }
  } catch {
    // Ignore cache read failures.
  }
};

export const getPreloadedAssetsBuildId = (): string | null => {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(PRELOADED_BUILD_KEY);
  } catch {
    return null;
  }
};

export const setPreloadedAssetsBuildId = (buildId: string): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(PRELOADED_BUILD_KEY, buildId);
  } catch {
    // Ignore storage errors.
  }
};

const getPreloadedTribeBuildId = (tribe: Tribe): string | null => {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(
      `${PRELOADED_TRIBE_BUILD_KEY_PREFIX}${tribe}`,
    );
  } catch {
    return null;
  }
};

const setPreloadedTribeBuildId = (tribe: Tribe, buildId: string): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      `${PRELOADED_TRIBE_BUILD_KEY_PREFIX}${tribe}`,
      buildId,
    );
  } catch {
    // Ignore storage errors.
  }
};

export const clearPreloadedAssetsMarker = (): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(PRELOADED_BUILD_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(PRELOADED_TRIBE_BUILD_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors.
  }
  if ('caches' in window) {
    void window.caches.delete(POCKET_LOCAL_ASSETS_CACHE_NAME).catch(() => {});
  }
  hydratedDefaultFromCache = false;
  hydratedTribesFromCache.clear();
  cachedManifest = null;
};

const fetchAssetManifest = async (
  signal?: AbortSignal,
): Promise<AssetManifest | null> => {
  if (cachedManifest) {
    return cachedManifest;
  }

  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let effectiveSignal = signal;

  if (typeof AbortController !== 'undefined') {
    controller = new AbortController();
    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', () => controller?.abort(), {
          once: true,
        });
      }
    }
    timer = setTimeout(() => controller?.abort(), 4_000);
    effectiveSignal = controller.signal;
  }

  try {
    const response = await fetch('/api/assets-manifest', {
      cache: 'no-cache',
      method: 'GET',
      signal: effectiveSignal,
    });
    if (!response.ok) {
      return null;
    }
    const manifest = (await response.json()) as AssetManifest;
    if (!manifest?.files || manifest.files.length === 0) {
      return null;
    }
    cachedManifest = manifest;
    return manifest;
  } catch {
    return null;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
};

const toCacheMatchingUrl = (assetPath: string): string => {
  // CSS background-image rules for graphic-packs append ?v=<GRAPHICS_VERSION>.
  if (
    assetPath.startsWith('/graphic-packs/') &&
    env.GRAPHICS_VERSION &&
    !assetPath.includes('?')
  ) {
    return `${assetPath}?v=${encodeURIComponent(env.GRAPHICS_VERSION)}`;
  }
  return assetPath;
};

const matchAnyLocalCache = async (
  localCache: Cache | null,
  url: string,
): Promise<Response | undefined> => {
  if (localCache) {
    const hit = await localCache.match(url, { ignoreSearch: true });
    if (hit) {
      return hit;
    }
  }
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const anyHit = await window.caches.match(url, { ignoreSearch: true });
      if (anyHit) {
        return anyHit;
      }
    } catch {
      // Ignore cache lookup failures.
    }
  }
  return undefined;
};

const pruneStaleBuildAssets = async (
  manifest: AssetManifest,
): Promise<void> => {
  const cache = await openLocalAssetsCache();
  if (!cache) {
    return;
  }
  try {
    const validPaths = new Set(manifest.files.map((item) => item.path));
    const keys = await cache.keys();
    await Promise.all(
      keys.map(async (req) => {
        const pathname = new URL(req.url).pathname;
        const isBuildHashedAsset =
          pathname.startsWith('/assets/') ||
          pathname.startsWith('/react-icons-sprite-');
        if (isBuildHashedAsset && !validPaths.has(pathname)) {
          await cache.delete(req).catch(() => {});
        }
      }),
    );
  } catch {
    // Best-effort pruning.
  }
};

let inFlightPreload: Promise<void> | null = null;
let releaseBlockingWait: (() => void) | null = null;

/**
 * Unblocks the startup splash immediately when the user clicks Skip, letting
 * any remaining asset downloads finish silently in the background instead of
 * aborting and re-downloading from scratch on the next visit.
 */
export const skipActiveAssetPreload = (): void => {
  const release = releaseBlockingWait;
  releaseBlockingWait = null;
  release?.();
};

const downloadManifestEntries = async (
  entries: AssetManifestEntry[],
  options: {
    onProgress?: (progress: AssetPreloadProgress) => void;
  } = {},
): Promise<{ failedFiles: number; totalFiles: number }> => {
  const cache = await openLocalAssetsCache();
  const missingEntries: AssetManifestEntry[] = [];

  // Check which entries are already cached (including Workbox precache) before
  // reporting progress or issuing any network requests.
  await Promise.all(
    entries.map(async (entry) => {
      const url = toCacheMatchingUrl(entry.path);
      const cachedRes = await matchAnyLocalCache(cache, url);
      if (cachedRes) {
        if (isIllustrationPath(entry.path)) {
          await registerBlobUrl(entry.path, cachedRes);
        }
        return;
      }
      missingEntries.push(entry);
    }),
  );

  const totalFiles = missingEntries.length;
  if (totalFiles === 0) {
    return { failedFiles: 0, totalFiles: 0 };
  }

  const rawTotalBytes = missingEntries.reduce((sum, item) => sum + item.size, 0);
  const totalBytes = Math.max(1, rawTotalBytes);
  let completedFiles = 0;
  let completedBytes = 0;
  let failedFiles = 0;
  let cursor = 0;

  const emit = () => {
    const percent = Math.min(
      100,
      Math.round((completedBytes / totalBytes) * 100),
    );
    options.onProgress?.({
      completedBytes,
      completedFiles,
      percent,
      totalBytes: rawTotalBytes,
      totalFiles,
    });
  };

  emit();

  const worker = async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= totalFiles) {
        return;
      }

      const entry = missingEntries[index]!;
      const url = toCacheMatchingUrl(entry.path);
      try {
        const fetched = await fetch(url, {
          cache: 'force-cache',
          credentials: 'same-origin',
          method: 'GET',
        });
        if (fetched.ok) {
          if (cache) {
            await cache.put(url, fetched.clone()).catch(() => {});
          }
          if (isIllustrationPath(entry.path)) {
            await registerBlobUrl(entry.path, fetched);
          } else {
            await fetched.arrayBuffer().catch(() => {});
          }
        } else {
          failedFiles += 1;
        }
      } catch {
        failedFiles += 1;
      }

      completedFiles += 1;
      completedBytes += entry.size;
      emit();
    }
  };

  const workerCount = Math.min(PRELOAD_CONCURRENCY, totalFiles);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return {
    failedFiles,
    totalFiles,
  };
};

/**
 * Downloads core static game assets (JS chunks, lazy building tabs, CSS, WASM,
 * graphic-packs, icon sprite, and default illustrations) into persistent Cache
 * Storage once per build, and binds illustrations to local blob: URLs so
 * switching views and expanding images are instantaneous.
 *
 * Tribe-specific packs under `/illustrations/tribes/<tribe>/` are intentionally
 * excluded here and loaded on demand via `preloadTribeIllustrationsIfNeeded`
 * only for tribes the player actually plays.
 */
export const preloadPocketAssetsIfNeeded = async (options?: {
  force?: boolean;
  onProgress?: (progress: AssetPreloadProgress) => void;
}): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  const alreadyLoaded = getPreloadedAssetsBuildId();
  if (
    !options?.force &&
    alreadyLoaded &&
    env.BUILD_ID &&
    alreadyLoaded === env.BUILD_ID
  ) {
    await hydrateIllustrationBlobUrlsFromCache();
    return;
  }

  // Returning browser after a Pocket rebuild/update: already-cached assets
  // hydrate immediately so startup is instant, while any changed chunks or
  // newly added illustrations warm up silently in the background.
  const runInBackground = !options?.force && alreadyLoaded !== null;
  if (runInBackground) {
    await hydrateIllustrationBlobUrlsFromCache();
  }

  const startPreload = () => {
    if (inFlightPreload) {
      return inFlightPreload;
    }

    const run = async (): Promise<void> => {
      try {
        const manifest = await fetchAssetManifest();
        if (!manifest) {
          await hydrateIllustrationBlobUrlsFromCache();
          return;
        }

        if (!options?.force && alreadyLoaded === manifest.buildId) {
          await hydrateIllustrationBlobUrlsFromCache();
          return;
        }

        const coreEntries = manifest.files.filter(
          (entry) => !isTribeIllustrationPath(entry.path),
        );
        const result = await downloadManifestEntries(coreEntries, {
          onProgress: runInBackground ? undefined : options?.onProgress,
        });

        if (
          result.failedFiles <=
          Math.max(2, Math.floor(result.totalFiles * 0.02))
        ) {
          setPreloadedAssetsBuildId(manifest.buildId);
          hydratedDefaultFromCache = true;
          void pruneStaleBuildAssets(manifest);
        }
      } catch {
        // Network hiccup — allow entering the game with cached/on-demand assets.
      }
    };

    inFlightPreload = run().finally(() => {
      inFlightPreload = null;
    });
    return inFlightPreload;
  };

  const task = startPreload();
  if (runInBackground) {
    return;
  }

  // On a brand-new browser (cold cache), await initial download unless the
  // user clicks Skip (which unblocks startup while finishing in background).
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      if (releaseBlockingWait === finish) {
        releaseBlockingWait = null;
      }
      resolve();
    };
    releaseBlockingWait = finish;
    void task.finally(finish);
  });
};

/**
 * Lazily downloads and caches only the specified tribe's illustration pack
 * (`/illustrations/tribes/<tribe>/*`) once per build so players never download
 * artwork for tribes they are not playing.
 */
export const preloadTribeIllustrationsIfNeeded = async (
  tribe: Tribe,
  options?: { force?: boolean },
): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  const alreadyLoaded = getPreloadedTribeBuildId(tribe);
  if (
    !options?.force &&
    alreadyLoaded &&
    env.BUILD_ID &&
    alreadyLoaded === env.BUILD_ID
  ) {
    await hydrateIllustrationBlobUrlsFromCache(tribe);
    return;
  }

  const existing = inFlightTribePreloads.get(tribe);
  if (existing) {
    return existing;
  }

  const run = async (): Promise<void> => {
    try {
      const manifest = await fetchAssetManifest();
      if (!manifest) {
        return;
      }

      if (!options?.force && alreadyLoaded === manifest.buildId) {
        await hydrateIllustrationBlobUrlsFromCache(tribe);
        return;
      }

      const tribeEntries = manifest.files.filter((entry) =>
        isIllustrationForTribe(entry.path, tribe),
      );

      if (tribeEntries.length === 0) {
        setPreloadedTribeBuildId(tribe, manifest.buildId);
        hydratedTribesFromCache.add(tribe);
        return;
      }

      const result = await downloadManifestEntries(tribeEntries);
      if (
        result.failedFiles <= Math.max(1, Math.floor(result.totalFiles * 0.02))
      ) {
        setPreloadedTribeBuildId(tribe, manifest.buildId);
        hydratedTribesFromCache.add(tribe);
      }
    } catch {
      // Network hiccup — normal <img> fetches still load individual files on demand.
    }
  };

  const promise = run().finally(() => {
    inFlightTribePreloads.delete(tribe);
  });
  inFlightTribePreloads.set(tribe, promise);

  return promise;
};
