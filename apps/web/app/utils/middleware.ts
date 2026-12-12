import type { RouterContextProvider } from 'react-router';
import { env } from '@pillage-first/utils/env';
import { fetchServerWorldExists } from 'app/utils/server-worlds-api';

export const isGameWorldLocked = async (
  context: Readonly<RouterContextProvider>,
  serverSlug: string,
): Promise<boolean> => {
  if (typeof window === 'undefined' || !window.navigator.locks?.query) {
    return false;
  }

  const { sessionContext } = await import('app/context/session');

  const { sessionId } = context.get(sessionContext);

  const lockManager = await window.navigator.locks.query();

  const lock = lockManager.held?.find((lock) =>
    lock?.name?.startsWith(`${serverSlug}:`),
  );

  if (!lock) {
    return false;
  }

  const [, lockSessionId] = lock.name!.split(':');

  if (!lockSessionId || lockSessionId === sessionId) {
    return false;
  }

  return true;
};

export const doesGameWorldExist = async (
  serverSlug: string,
): Promise<boolean> => {
  if (env.SERVER_WORLD_STORAGE) {
    return fetchServerWorldExists(serverSlug);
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
