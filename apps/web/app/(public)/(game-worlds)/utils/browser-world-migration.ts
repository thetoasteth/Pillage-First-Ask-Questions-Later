import type { Server } from '@pillage-first/types/models/server';
import { exportBrowserGameWorldDatabase } from 'app/(public)/(game-worlds)/hooks/use-game-world-actions';
import {
  type GameWorldListingEntry,
  getBrowserGameWorldListing,
} from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { importServerWorld } from 'app/utils/server-worlds-api';

export type BrowserGameWorldCandidate = {
  id?: string;
  slug: string;
  name: string;
  lastOpenedAt?: number;
  createdAt?: number;
  speed?: number;
  mapSize?: number;
  tribe?: string;
};

const listOpfsWorldSlugs = async (): Promise<Set<string>> => {
  const slugs = new Set<string>();

  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    return slugs;
  }

  try {
    const root = await navigator.storage.getDirectory();
    const appRoot = await root.getDirectoryHandle(
      'pillage-first-ask-questions-later',
    );

    const directoryEntries = (
      appRoot as unknown as {
        entries: () => AsyncIterable<[string, FileSystemHandle]>;
      }
    ).entries();

    for await (const [name, handle] of directoryEntries) {
      if (handle.kind !== 'directory') {
        continue;
      }

      const subEntries = (
        handle as unknown as {
          entries: () => AsyncIterable<[string, FileSystemHandle]>;
        }
      ).entries();

      for await (const _entry of subEntries) {
        slugs.add(name);
        break;
      }
    }
  } catch {
    // No OPFS directory or browser storage unavailable.
  }

  return slugs;
};

export const hasBrowserOpfsWorld = async (slug: string): Promise<boolean> => {
  const slugs = await listOpfsWorldSlugs();
  return slugs.has(slug);
};

export const detectBrowserGameWorlds = async (
  serverWorlds: GameWorldListingEntry[],
): Promise<BrowserGameWorldCandidate[]> => {
  const opfsSlugs = await listOpfsWorldSlugs();
  if (opfsSlugs.size === 0) {
    return [];
  }

  const serverIds = new Set(serverWorlds.map((world) => world.id));
  const serverSlugs = new Set(serverWorlds.map((world) => world.slug));
  const localListing = getBrowserGameWorldListing();
  const localBySlug = new Map(localListing.map((entry) => [entry.slug, entry]));

  const candidates: BrowserGameWorldCandidate[] = [];

  for (const slug of opfsSlugs) {
    const local = localBySlug.get(slug);

    if (serverSlugs.has(slug) || (local && serverIds.has(local.id))) {
      continue;
    }

    candidates.push({
      createdAt: local?.createdAt,
      id: local?.id,
      lastOpenedAt: local?.lastOpenedAt,
      mapSize: local?.configuration?.mapSize,
      name: local?.name ?? `Browser world (${slug})`,
      slug,
      speed: local?.configuration?.speed,
      tribe: local?.playerConfiguration?.tribe,
    });
  }

  return candidates.toSorted(
    (a, b) =>
      (b.lastOpenedAt ?? b.createdAt ?? 0) -
      (a.lastOpenedAt ?? a.createdAt ?? 0),
  );
};

export const migrateBrowserWorldToServer = async (
  candidate: Pick<BrowserGameWorldCandidate, 'slug' | 'lastOpenedAt'>,
): Promise<{ alreadyExisted: boolean; server: Server }> => {
  const buffer = await exportBrowserGameWorldDatabase(candidate.slug);
  return importServerWorld(buffer, {
    lastOpenedAt: candidate.lastOpenedAt,
    preserveSlug: true,
  });
};
