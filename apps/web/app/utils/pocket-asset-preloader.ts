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

const PRELOADED_BUILD_KEY = 'pillage-first:preloaded-build-id';
const PRELOAD_CONCURRENCY = 12;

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
 * graphic-packs, icon sprite, and valley/village illustrations) into the
 * browser cache once per build so every in-game click is instant.
 */
export const preloadPocketAssetsIfNeeded = async (options?: {
  force?: boolean;
  onProgress?: (progress: AssetPreloadProgress) => void;
}): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }

  const alreadyLoaded = getPreloadedAssetsBuildId();
  if (!options?.force && alreadyLoaded && env.BUILD_ID && alreadyLoaded === env.BUILD_ID) {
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
        return;
      }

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
            const assetRes = await fetch(url, {
              cache: 'force-cache',
              credentials: 'same-origin',
              method: 'GET',
              signal: controller.signal,
            });
            if (assetRes.ok) {
              await assetRes.arrayBuffer();
            } else {
              failedFiles += 1;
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

      // Only persist completion if user didn't skip and nearly all assets loaded.
      if (
        !controller.signal.aborted &&
        failedFiles <= Math.max(2, Math.floor(totalFiles * 0.02))
      ) {
        setPreloadedAssetsBuildId(manifest.buildId);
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
