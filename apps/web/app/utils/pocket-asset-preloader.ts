import { useSyncExternalStore } from 'react';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { env } from '@pillage-first/utils/env';

export type AssetManifestEntry = {
  hash?: string;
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
export const POCKET_LOCAL_ASSETS_CACHE_NAME = 'pillage-first-local-assets-v3';
const LEGACY_LOCAL_ASSETS_CACHE_NAMES = [
  'pillage-first-local-assets-v1',
  'pillage-first-local-assets-v2',
];

const PRELOADED_BUILD_KEY = 'pillage-first:preloaded-build-id';
const PRELOADED_TRIBE_BUILD_KEY_PREFIX =
  'pillage-first:preloaded-tribe-build-id:';
const WORLD_TRIBE_KEY_PREFIX = 'pillage-first:world-tribe:';
const ILLUSTRATION_HASHES_KEY = 'pillage-first:illustration-hashes-v1';
const TRIBE_ILLUSTRATIONS_PREFIX = '/illustrations/tribes/';
const PRELOAD_CONCURRENCY = 12;

export const getCachedWorldTribe = (slug: string): Tribe | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    const raw = window.localStorage.getItem(`${WORLD_TRIBE_KEY_PREFIX}${slug}`);
    return raw ? (raw as Tribe) : undefined;
  } catch {
    return undefined;
  }
};

export const setCachedWorldTribe = (slug: string, tribe: Tribe): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(`${WORLD_TRIBE_KEY_PREFIX}${slug}`, tribe);
  } catch {
    // Ignore storage errors.
  }
};

const isFullResIllustrationPath = (path: string): boolean =>
  path.startsWith('/illustrations/') && path.includes('/full/');

const isBackdropIllustrationPath = (path: string): boolean => {
  if (!path.startsWith('/illustrations/') || isFullResIllustrationPath(path)) {
    return false;
  }
  const filename = path.slice(path.lastIndexOf('/') + 1);
  return (
    filename.startsWith('valley-backdrop') ||
    filename.startsWith('village-backdrop')
  );
};

const getAssetPreloadPriority = (path: string): number => {
  if (isBackdropIllustrationPath(path)) {
    return 0;
  }
  if (path.startsWith('/illustrations/') && !isFullResIllustrationPath(path)) {
    if (path.startsWith('/illustrations/resources/')) {
      return 1;
    }
    const filename = path.slice(path.lastIndexOf('/') + 1);
    return filename.startsWith('biome-') ? 1 : 2;
  }
  if (isFullResIllustrationPath(path)) {
    return 4;
  }
  return 3;
};

// Local blob: URLs backed by Cache Storage so <img> and SVG <image> render
// instantaneously (<1 ms) even on iOS Safari / WebViews before SW activation.
const cachedBlobUrls = new Map<string, string>();
const warmedBackdropImages = new Set<HTMLImageElement>();
const warmedMapTileImages = new Set<HTMLImageElement>();
const warmedMapTileSkins = new Set<string>();
const inFlightMapTilePreloads = new Map<string, Promise<void>>();
const cachedAssetListeners = new Set<() => void>();
let cachedAssetVersion = 0;
let hydratedDefaultFromCache = false;
const hydratedTribesFromCache = new Set<Tribe>();
let cachedManifest: AssetManifest | null = null;
const inFlightTribePreloads = new Map<Tribe, Promise<void>>();
let legacyCachesPruned = false;

const notifyCachedAssetListeners = (): void => {
  cachedAssetVersion += 1;
  for (const listener of cachedAssetListeners) {
    listener();
  }
};

const subscribeCachedAssets = (listener: () => void): (() => void) => {
  cachedAssetListeners.add(listener);
  return () => {
    cachedAssetListeners.delete(listener);
  };
};

const getCachedAssetVersion = (): number => cachedAssetVersion;

/**
 * Re-renders artwork components automatically if background preloading swaps in
 * updated illustration blobs after an app rebuild.
 */
export const useCachedAssetVersion = (): number =>
  useSyncExternalStore(
    subscribeCachedAssets,
    getCachedAssetVersion,
    getCachedAssetVersion,
  );

const readStoredIllustrationHashes = (): Record<string, string> => {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(ILLUSTRATION_HASHES_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
};

const writeStoredIllustrationHashes = (
  hashes: Record<string, string>,
): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      ILLUSTRATION_HASHES_KEY,
      JSON.stringify(hashes),
    );
  } catch {
    // Ignore storage errors.
  }
};

export const isCachedIllustrationFresh = (
  entry: AssetManifestEntry,
  cachedResponse: Response,
  storedHashes: Record<string, string>,
): boolean => {
  if (!isIllustrationPath(entry.path)) {
    return true;
  }
  if (entry.hash) {
    return storedHashes[entry.path] === entry.hash;
  }
  const contentLength = Number(cachedResponse.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > 0) {
    return contentLength === entry.size;
  }
  return true;
};

export const versionIllustrationUrl = (
  assetPath: string,
  buildId: string | undefined,
): string => {
  if (buildId && isIllustrationPath(assetPath) && !assetPath.includes('?')) {
    return `${assetPath}?b=${encodeURIComponent(buildId)}`;
  }
  return assetPath;
};

export const resolveCachedAssetUrl = (assetPath: string): string => {
  const blobUrl = cachedBlobUrls.get(assetPath);
  if (blobUrl) {
    return blobUrl;
  }
  return env.PROD ? versionIllustrationUrl(assetPath, env.BUILD_ID) : assetPath;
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
    (path.startsWith('/illustrations/resources/') ||
      filename.startsWith('valley-backdrop') ||
      filename.startsWith('village-backdrop') ||
      filename.startsWith('biome-'))
  );
};

const registerBlobUrl = async (
  path: string,
  response: Response,
  { force = false }: { force?: boolean } = {},
): Promise<void> => {
  if (!isIllustrationPath(path) || (!force && cachedBlobUrls.has(path))) {
    return;
  }

  try {
    const previousUrl = cachedBlobUrls.get(path);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    cachedBlobUrls.set(path, blobUrl);
    notifyCachedAssetListeners();

    if (previousUrl && previousUrl !== blobUrl) {
      setTimeout(() => URL.revokeObjectURL(previousUrl), 30_000);
    }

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
  if (typeof window === 'undefined' || !window.caches) {
    return null;
  }
  if (!legacyCachesPruned) {
    legacyCachesPruned = true;
    for (const legacyName of LEGACY_LOCAL_ASSETS_CACHE_NAMES) {
      void window.caches.delete(legacyName).catch(() => {});
    }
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
        const parsed = new URL(req.url);
        const pathname = parsed.pathname;
        if (
          parsed.search ||
          !isIllustrationPath(pathname) ||
          cachedBlobUrls.has(pathname)
        ) {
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
    window.localStorage.removeItem(ILLUSTRATION_HASHES_KEY);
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
  if (window.caches) {
    void window.caches.delete(POCKET_LOCAL_ASSETS_CACHE_NAME).catch(() => {});
    for (const legacyName of LEGACY_LOCAL_ASSETS_CACHE_NAMES) {
      void window.caches.delete(legacyName).catch(() => {});
    }
  }
  hydratedDefaultFromCache = false;
  hydratedTribesFromCache.clear();
  warmedMapTileSkins.clear();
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
  if (typeof window !== 'undefined' && window.caches) {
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
        const parsed = new URL(req.url);
        const pathname = parsed.pathname;
        const isBuildHashedAsset =
          pathname.startsWith('/assets/') ||
          pathname.startsWith('/react-icons-sprite-');
        const isStaleIllustrationQuery =
          isIllustrationPath(pathname) && parsed.search !== '';
        const isRemovedIllustration =
          isIllustrationPath(pathname) && !validPaths.has(pathname);
        if (
          (isBuildHashedAsset && !validPaths.has(pathname)) ||
          isStaleIllustrationQuery ||
          isRemovedIllustration
        ) {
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
  const storedHashes = readStoredIllustrationHashes();
  let hashesDirty = false;
  const missingEntries: Array<{ entry: AssetManifestEntry; stale: boolean }> =
    [];

  // Check which entries are already cached (including Workbox precache) before
  // reporting progress or issuing any network requests. Unhashed illustrations
  // also verify their content hash/size so replaced artwork always refreshes.
  await Promise.all(
    entries.map(async (entry) => {
      const url = toCacheMatchingUrl(entry.path);
      const cachedRes = await matchAnyLocalCache(cache, url);
      if (cachedRes) {
        if (isCachedIllustrationFresh(entry, cachedRes, storedHashes)) {
          if (isIllustrationPath(entry.path)) {
            await registerBlobUrl(entry.path, cachedRes);
          }
          return;
        }
        // Stale illustration at the same URL — purge before fetching fresh copy.
        if (cache) {
          await cache.delete(url, { ignoreSearch: true }).catch(() => {});
        }
        missingEntries.push({ entry, stale: true });
        return;
      }
      missingEntries.push({ entry, stale: false });
    }),
  );

  const totalFiles = missingEntries.length;
  if (totalFiles === 0) {
    return { failedFiles: 0, totalFiles: 0 };
  }

  // Always fetch visible map backdrops and resource biomes before buildings
  // and high-res modal images so the main view never renders black.
  missingEntries.sort(
    (a, b) =>
      getAssetPreloadPriority(a.entry.path) -
      getAssetPreloadPriority(b.entry.path),
  );

  let rawTotalBytes = 0;
  for (const item of missingEntries) {
    rawTotalBytes += item.entry.size;
  }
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

      const { entry, stale } = missingEntries[index]!;
      const url = toCacheMatchingUrl(entry.path);
      const isIllustration = isIllustrationPath(entry.path);
      const versionTag = entry.hash ?? String(entry.size);
      const fetchUrl =
        isIllustration && (stale || entry.hash)
          ? `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(versionTag)}`
          : url;
      try {
        const fetched = await fetch(fetchUrl, {
          cache: stale || isIllustration ? 'reload' : 'force-cache',
          credentials: 'same-origin',
          method: 'GET',
        });
        if (fetched.ok) {
          if (cache) {
            await cache.put(url, fetched.clone()).catch(() => {});
          }
          if (isIllustration) {
            if (entry.hash) {
              storedHashes[entry.path] = entry.hash;
              hashesDirty = true;
            }
            await registerBlobUrl(entry.path, fetched, { force: stale });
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

  if (hashesDirty) {
    writeStoredIllustrationHashes(storedHashes);
  }

  return {
    failedFiles,
    totalFiles,
  };
};

const hasPopulatedLocalAssetCache = async (): Promise<boolean> => {
  const cache = await openLocalAssetsCache();
  if (!cache) {
    return false;
  }
  try {
    const keys = await cache.keys();
    return keys.length > 0;
  } catch {
    return false;
  }
};

/**
 * Ensures the active tribe's valley & village backdrops (just 2–4 images) are
 * hydrated into memory before entering the game so the map renders completely
 * on frame 1 even on high-latency links or right after a Pocket update.
 */
export const ensureTribeBackdropsReady = async (
  tribe: Tribe,
): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  await hydrateIllustrationBlobUrlsFromCache(tribe);

  try {
    const manifest = await fetchAssetManifest();
    if (!manifest) {
      return;
    }

    const tribeBackdrops = manifest.files.filter(
      (entry) =>
        isIllustrationForTribe(entry.path, tribe) &&
        isBackdropIllustrationPath(entry.path),
    );
    if (tribeBackdrops.length === 0) {
      return;
    }

    await downloadManifestEntries(tribeBackdrops);
  } catch {
    // Best-effort; normal <img> loading falls back cleanly.
  }
};

/**
 * Downloads core static game assets (JS chunks, lazy building tabs, CSS, WASM,
 * graphic-packs, icon sprite, and default illustrations) into persistent Cache
 * Storage once per build, and binds illustrations to local blob: URLs so
 * switching views and expanding images are instantaneous.
 *
 * When `tribe` is provided, that tribe's valley & village backdrops are also
 * prioritized upfront so the main play area never flashes black on entry, while
 * large click-to-enlarge `/full/*` previews finish quietly in the background.
 */
export const preloadPocketAssetsIfNeeded = async (options?: {
  force?: boolean;
  onProgress?: (progress: AssetPreloadProgress) => void;
  tribe?: Tribe;
}): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  const alreadyLoaded = getPreloadedAssetsBuildId();
  const cacheHasEntries =
    alreadyLoaded !== null ? await hasPopulatedLocalAssetCache() : false;

  if (
    !options?.force &&
    alreadyLoaded &&
    cacheHasEntries &&
    env.BUILD_ID &&
    alreadyLoaded === env.BUILD_ID
  ) {
    await hydrateIllustrationBlobUrlsFromCache();
    if (options?.tribe) {
      await ensureTribeBackdropsReady(options.tribe);
    }
    return;
  }

  // Returning browser after a Pocket rebuild/update with an already-populated
  // cache: hydrate cached artwork immediately so startup is instant, while any
  // changed chunks or newly added illustrations warm up in the background.
  // If a cache-version bump emptied the cache, treat as a cold load so the
  // essential map artwork is ready before the splash fades.
  const runInBackground =
    !options?.force && alreadyLoaded !== null && cacheHasEntries;
  if (runInBackground) {
    await hydrateIllustrationBlobUrlsFromCache();
    if (options?.tribe) {
      await hydrateIllustrationBlobUrlsFromCache(options.tribe);
    }
  }

  const startPreload = () => {
    if (inFlightPreload !== null) {
      return inFlightPreload;
    }

    const run = async (): Promise<void> => {
      try {
        const manifest = await fetchAssetManifest();
        if (!manifest) {
          await hydrateIllustrationBlobUrlsFromCache();
          if (options?.tribe) {
            await hydrateIllustrationBlobUrlsFromCache(options.tribe);
          }
          return;
        }

        if (
          !options?.force &&
          cacheHasEntries &&
          alreadyLoaded === manifest.buildId
        ) {
          await hydrateIllustrationBlobUrlsFromCache();
          if (options?.tribe) {
            await ensureTribeBackdropsReady(options.tribe);
          }
          return;
        }

        const coreEntries = manifest.files.filter(
          (entry) => !isTribeIllustrationPath(entry.path),
        );
        const tribeBackdrops = options?.tribe
          ? manifest.files.filter(
              (entry) =>
                isIllustrationForTribe(entry.path, options.tribe!) &&
                isBackdropIllustrationPath(entry.path),
            )
          : [];

        const essentialEntries = [
          ...tribeBackdrops,
          ...coreEntries.filter(
            (entry) => !isFullResIllustrationPath(entry.path),
          ),
        ];
        const deferredFullEntries = coreEntries.filter((entry) =>
          isFullResIllustrationPath(entry.path),
        );

        const essentialResult = await downloadManifestEntries(
          essentialEntries,
          {
            onProgress: runInBackground ? undefined : options?.onProgress,
          },
        );

        const finishDeferred = async () => {
          const deferredResult =
            deferredFullEntries.length > 0
              ? await downloadManifestEntries(deferredFullEntries)
              : { failedFiles: 0, totalFiles: 0 };
          const totalFiles =
            essentialResult.totalFiles + deferredResult.totalFiles;
          const failedFiles =
            essentialResult.failedFiles + deferredResult.failedFiles;
          if (failedFiles <= Math.max(2, Math.floor(totalFiles * 0.02))) {
            setPreloadedAssetsBuildId(manifest.buildId);
            hydratedDefaultFromCache = true;
            void pruneStaleBuildAssets(manifest);
          }
        };

        if (runInBackground) {
          await finishDeferred();
        } else {
          // Unblock startup as soon as essential map/UI assets are ready;
          // high-res click-to-enlarge /full/* previews warm up in the background.
          void finishDeferred();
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

  // On a brand-new browser (or freshly bumped cache), await essential assets
  // unless the user clicks Skip (which unblocks startup while finishing in background).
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

  // Always hydrate any already-cached tribe blobs immediately so backdrops
  // render in <1 ms even right after an app update while hashes are verified.
  if (!options?.force) {
    await hydrateIllustrationBlobUrlsFromCache(tribe);
  }

  const alreadyLoaded = getPreloadedTribeBuildId(tribe);
  if (
    !options?.force &&
    alreadyLoaded &&
    env.BUILD_ID &&
    alreadyLoaded === env.BUILD_ID
  ) {
    return;
  }

  const existing = inFlightTribePreloads.get(tribe);
  if (existing !== undefined) {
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

      const essentialTribe = tribeEntries.filter(
        (entry) => !isFullResIllustrationPath(entry.path),
      );
      const fullResTribe = tribeEntries.filter((entry) =>
        isFullResIllustrationPath(entry.path),
      );

      const essentialResult = await downloadManifestEntries(essentialTribe);
      const fullResResult =
        fullResTribe.length > 0
          ? await downloadManifestEntries(fullResTribe)
          : { failedFiles: 0, totalFiles: 0 };

      const totalFiles = essentialResult.totalFiles + fullResResult.totalFiles;
      const failedFiles =
        essentialResult.failedFiles + fullResResult.failedFiles;
      if (failedFiles <= Math.max(1, Math.floor(totalFiles * 0.02))) {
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

const MAP_TILE_DECODE_CONCURRENCY = 6;

const preDecodeImageUrl = (url: string): Promise<void> => {
  if (typeof Image === 'undefined') {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    warmedMapTileImages.add(img);
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        void img
          .decode()
          .catch(() => {})
          .finally(done);
      } else {
        done();
      }
    };
    img.onerror = done;
    img.src = url;
    if (img.complete) {
      if (typeof img.decode === 'function') {
        void img
          .decode()
          .catch(() => {})
          .finally(done);
      } else {
        done();
      }
    }
  });
};

/**
 * Quietly caches and pre-decodes the world map's CSS background tile `.avif`
 * images (`/graphic-packs/<skin>/map/*`) in both Local and Server modes so
 * opening the Map view paints all villages, valleys, and oases on frame 1
 * without tile pop-in.
 */
export const preloadMapTileAssetsIfNeeded = async (
  skinVariant = 'default',
): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  const normalizedSkin = skinVariant.trim() || 'default';
  if (warmedMapTileSkins.has(normalizedSkin)) {
    return;
  }

  const existing = inFlightMapTilePreloads.get(normalizedSkin);
  if (existing !== undefined) {
    return existing;
  }

  const run = async (): Promise<void> => {
    try {
      const manifest = await fetchAssetManifest();
      if (!manifest) {
        return;
      }

      const skinPrefix = `/graphic-packs/${normalizedSkin}/map/`;
      let mapEntries = manifest.files.filter((entry) =>
        entry.path.startsWith(skinPrefix),
      );
      if (mapEntries.length === 0 && normalizedSkin !== 'default') {
        mapEntries = manifest.files.filter((entry) =>
          entry.path.startsWith('/graphic-packs/default/map/'),
        );
      }
      if (mapEntries.length === 0) {
        warmedMapTileSkins.add(normalizedSkin);
        return;
      }

      if (window.caches) {
        await downloadManifestEntries(mapEntries);
      }

      const urls = mapEntries.map((entry) => toCacheMatchingUrl(entry.path));
      let cursor = 0;
      const worker = async () => {
        while (true) {
          const index = cursor;
          cursor += 1;
          if (index >= urls.length) {
            return;
          }
          await preDecodeImageUrl(urls[index]!);
        }
      };

      const workerCount = Math.min(MAP_TILE_DECODE_CONCURRENCY, urls.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
      warmedMapTileSkins.add(normalizedSkin);
    } catch {
      // Best-effort warmup; CSS background-image loads tiles on demand as fallback.
    }
  };

  const promise = run().finally(() => {
    inFlightMapTilePreloads.delete(normalizedSkin);
  });
  inFlightMapTilePreloads.set(normalizedSkin, promise);

  return promise;
};
