import { useCallback, useState } from 'react';

const readStoredLockState = (storageKey: string): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return window.localStorage.getItem(storageKey) === 'true';
  } catch {
    return false;
  }
};

const writeStoredLockState = (storageKey: string, isLocked: boolean): void => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(storageKey, String(isLocked));
  } catch {
    // Ignore storage access errors in restricted environments
  }
};

export const useHudPanelLock = (storageKey: string) => {
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    readStoredLockState(storageKey),
  );

  const toggleLock = useCallback(() => {
    setIsLocked((current) => {
      const next = !current;
      writeStoredLockState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  return {
    isLocked,
    toggleLock,
  };
};
