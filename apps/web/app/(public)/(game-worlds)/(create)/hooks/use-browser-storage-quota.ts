import { useCallback, useEffect, useState } from 'react';
import { env } from '@pillage-first/utils/env';
import { reportError } from 'app/instrumentation/report-error';
import { randomUuid } from 'app/utils/random-uuid';

const closeWritable = async (
  writable: FileSystemWritableFileStream | null,
): Promise<void> => {
  if (!writable) {
    return;
  }

  try {
    await writable.close();
  } catch {}
};

const removeStorageProbeDirectory = async (
  root: FileSystemDirectoryHandle | null,
  directoryName: string,
): Promise<void> => {
  if (!root) {
    return;
  }

  try {
    await root.removeEntry(directoryName, { recursive: true });
  } catch {}
};

const checkOpfsWriteAccess = async (): Promise<boolean> => {
  if (!navigator.storage?.getDirectory) {
    return false;
  }

  const directoryName = `pillage-first-storage-probe-${randomUuid()}`;
  let root: FileSystemDirectoryHandle | null = null;
  let writable: FileSystemWritableFileStream | null = null;

  try {
    root = await navigator.storage.getDirectory();

    const directory = await root.getDirectoryHandle(directoryName, {
      create: true,
    });
    const file = await directory.getFileHandle('probe.txt', { create: true });

    writable = await file.createWritable();
    await writable.write(`storage probe ${Date.now()}`);
    await writable.close();
    writable = null;

    return true;
  } catch {
    return false;
  } finally {
    await closeWritable(writable);
    await removeStorageProbeDirectory(root, directoryName);
  }
};

export const hasUnavailableBrowserStorage = async (): Promise<boolean> => {
  const [estimate, canWriteToOpfs] = await Promise.all([
    navigator.storage?.estimate?.() ?? null,
    checkOpfsWriteAccess(),
  ]);

  return estimate?.quota === 0 || !canWriteToOpfs;
};

export const useBrowserStorageQuota = () => {
  const [hasUnavailableStorageQuota, setHasUnavailableStorageQuota] =
    useState<boolean>(false);
  const [isCheckingStorageQuota, setIsCheckingStorageQuota] =
    useState<boolean>(false);

  const checkStorageQuota = useCallback(async (): Promise<boolean> => {
    if (env.SERVER_WORLD_STORAGE) {
      return false;
    }

    setIsCheckingStorageQuota(true);

    try {
      const isUnavailable = await hasUnavailableBrowserStorage();

      setHasUnavailableStorageQuota(isUnavailable);

      return isUnavailable;
    } catch (error) {
      reportError(
        error instanceof Error
          ? error
          : new Error('Failed to check browser storage quota'),
        'Failed to check browser storage quota',
        {
          source: 'useBrowserStorageQuota',
        },
      );
      setHasUnavailableStorageQuota(false);

      return false;
    } finally {
      setIsCheckingStorageQuota(false);
    }
  }, []);

  useEffect(() => {
    void checkStorageQuota();
  }, [checkStorageQuota]);

  return {
    checkStorageQuota,
    hasUnavailableStorageQuota,
    isCheckingStorageQuota,
  };
};
