import { env } from '@pillage-first/utils/env';
import { hasOpfsWorldDatabase } from 'app/utils/pocket-sync';
import { checkServerWorldExists } from 'app/utils/server-worlds-api';

const ownedLocks = new Set<string>();

const worldLockName = (slug: string) => {
  return `pillage-first:${slug}`;
};

export const isGameWorldLocked = async (
  serverSlug: string,
): Promise<boolean> => {
  if (typeof window === 'undefined' || !window.navigator.locks?.query) {
    return false;
  }

  const { held } = await window.navigator.locks.query();
  const name = worldLockName(serverSlug);

  return (
    !ownedLocks.has(name) && (held?.some((lock) => lock.name === name) ?? false)
  );
};

export const acquireGameWorldLock = (
  serverSlug: string,
): Promise<() => Promise<void>> => {
  if (typeof window === 'undefined' || !window.navigator.locks?.request) {
    return Promise.resolve(async () => {});
  }

  const name = worldLockName(serverSlug);
  return new Promise((resolve, reject) => {
    const released = window.navigator.locks.request(
      name,
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => {
        if (!lock) {
          throw new DOMException(
            'This game world is already open in another tab.',
            'NoModificationAllowedError',
          );
        }

        ownedLocks.add(name);

        await new Promise<void>((release) => {
          resolve(() => {
            release();
            return released;
          });
        });
        ownedLocks.delete(name);
      },
    );
    released.catch(reject);
  });
};

export const doesGameWorldExist = async (
  serverSlug: string,
): Promise<boolean> => {
  if (env.SERVER_WORLD_STORAGE) {
    const status = await checkServerWorldExists(serverSlug);
    if (status === 'exists') {
      return true;
    }
    if (status === 'missing') {
      return false;
    }
    // Pocket server is currently unreachable (offline / dead cellular): allow
    // opening if this device already has a local OPFS copy of the world.
    return hasOpfsWorldDatabase(serverSlug);
  }

  try {
    const root = await navigator.storage.getDirectory();
    const rootHandle = await root.getDirectoryHandle(
      'pillage-first-ask-questions-later',
    );

    await rootHandle.getDirectoryHandle(serverSlug);
    return true;
  } catch {
    return false;
  }
};
