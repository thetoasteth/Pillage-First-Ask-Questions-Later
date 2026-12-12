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
const PRELOAD_CONCURRENCY = 12;

// Local blob: URLs backed by Cache Storage so <img> and SVG <image> render
// instantaneously (<1 ms) even on iOS Safari / WebViews before SW activation.
const cachedBlobUrls = new Map<string, string>();
const warmedBackdropImages = new Set<HTMLImageElement>();
let hydratedFromCache = false;

export const resolveCachedAssetUrl = (assetPath: string): string => {
  return cachedBlobUrls.get(assetPath) ?? assetPath;
};

const isIllustrationPath = (path: string): boolean =>
  path.startsWith('/illustrations/');

const shouldPreDecodeImage = (path: string): boolean =>
  path.startsWith('/illustrations/valley-backdrop') ||
  path.startsWith('/illustrations/village-backdrop') ||
  path.startsWith('/illustrations/biome-');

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
 * Hydrates in-memory blob: URLs for all cached /illustrations/* entries straight
 * from local Cache Storage (zero network requests).
 */
export const hydrateIllustrationBlobUrlsFromCache = async (): Promise<void> => {
  if (hydratedFromCache || typeof window === 'undefined') {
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
        const matched = await cache.match(req);
        if (matched) {
          await registerBlobUrl(pathname, matched);
        }
      }),
    );
    hydratedFromCache = true;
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

export const clearPreloadedAssetsMarker = (): void => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(PRELOADED_BUILD_KEY);
  } catch {
    // Ignore storage errors.
  }
  if ('caches' in window) {
    void window.caches.delete(POCKET_LOCAL_ASSETS_CACHE_NAME).catch(() => {});
  }
  hydratedFromCache = false;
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

let inFlightPreload: Promise<void> | null = null;
let activeAbortController: AbortController | null = null;

export const skipActiveAssetPreload = (): void => {
  activeAbortController?.abort();
};

/**
 * Downloads all static game assets (JS chunks, lazy building tabs, CSS, WASM,
 * graphic-packs, icon sprite, and all regular + full-res illustrations) into
 * persistent Cache Storage once per build, and binds illustrations to local
 * blob: URLs so switching views and expanding images are instantaneous.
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

  if (inFlightPreload) {
    return inFlightPreload;
  }

  const run = async (): Promise<void> => {
    const controller = new AbortController();
    activeAbortController = controller;

    try {
      const response = await fetch('/api/assets-manifest', {
        cache: 'no-cache',
        method: 'GET',
        signal: controller.signal,
      });
      if (!response.ok) {
        return;
      }

      const manifest = (await response.json()) as AssetManifest;
      if (!manifest?.files || manifest.files.length === 0) {
        return;
      }

      if (!options?.force && alreadyLoaded === manifest.buildId) {
        await hydrateIllustrationBlobUrlsFromCache();
        return;
      }

      const cache = await openLocalAssetsCache();
      const totalFiles = manifest.files.length;
      const totalBytes = Math.max(1, manifest.totalBytes);
      let completedFiles = 0;
      let completedBytes = 0;
      let failedFiles = 0;
      let cursor = 0;

      const emit = () => {
        const percent = Math.min(
          100,
          Math.round((completedBytes / totalBytes) * 100),
        );
        options?.onProgress?.({
          completedBytes,
          completedFiles,
          percent,
          totalBytes: manifest.totalBytes,
          totalFiles,
        });
      };

      emit();

      const worker = async () => {
        while (!controller.signal.aborted) {
          const index = cursor;
          cursor += 1;
          if (index >= totalFiles) {
            return;
          }

          const entry = manifest.files[index]!;
          const url = toCacheMatchingUrl(entry.path);
          try {
            // Reuse previously cached entries across updates (unchanged illustrations/icons).
            let cachedRes = cache
              ? await cache.match(url, { ignoreSearch: false })
              : undefined;

            if (!cachedRes) {
              const fetched = await fetch(url, {
                cache: 'force-cache',
                credentials: 'same-origin',
                method: 'GET',
                signal: controller.signal,
              });
              if (fetched.ok) {
                if (cache) {
                  await cache.put(url, fetched.clone()).catch(() => {});
                }
                cachedRes = fetched;
              } else {
                failedFiles += 1;
              }
            }

            if (cachedRes) {
              if (isIllustrationPath(entry.path)) {
                await registerBlobUrl(entry.path, cachedRes);
              } else {
                await cachedRes.arrayBuffer().catch(() => {});
              }
            }
          } catch {
            if (controller.signal.aborted) {
              return;
            }
            failedFiles += 1;
          }

          completedFiles += 1;
          completedBytes += entry.size;
          emit();
        }
      };

      const workerCount = Math.min(PRELOAD_CONCURRENCY, totalFiles);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      if (
        !controller.signal.aborted &&
        failedFiles <= Math.max(2, Math.floor(totalFiles * 0.02))
      ) {
        setPreloadedAssetsBuildId(manifest.buildId);
        hydratedFromCache = true;
      }
    } catch {
      // Aborted (user clicked Skip) or network hiccup — allow entering the game.
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  };

  inFlightPreload = run().finally(() => {
    inFlightPreload = null;
  });

  return inFlightPreload;
};
