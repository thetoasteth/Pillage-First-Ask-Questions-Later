let serverClockOffsetMs = 0;
let currentTime = Date.now();
const listeners = new Set<() => void>();

const getAdjustedNow = () => Date.now() + serverClockOffsetMs;

const refreshCurrentTime = () => {
  const nextTime = getAdjustedNow();
  if (nextTime === currentTime) {
    return false;
  }

  currentTime = nextTime;
  return true;
};

const notifyListeners = () => {
  for (const listener of listeners) {
    listener();
  }
};

const refreshAndNotify = () => {
  if (!refreshCurrentTime()) {
    return;
  }

  notifyListeners();
};

/**
 * Adjusts live resource and countdown clocks for Proxmox-vs-browser clock skew
 * while playing directly in Server mode. Pass 0 in Local mode (where the
 * browser's own Web Worker stamps timestamps using local Date.now()).
 */
export const setServerClockOffsetMs = (offsetMs: number) => {
  const normalized =
    Number.isFinite(offsetMs) && Math.abs(offsetMs) >= 2_000
      ? Math.round(offsetMs)
      : 0;
  if (normalized === serverClockOffsetMs) {
    return;
  }
  serverClockOffsetMs = normalized;
  refreshAndNotify();
};

export const subscribeToTimer = (callback: () => void) => {
  const isFirstSubscriber = listeners.size === 0;
  listeners.add(callback);

  if (isFirstSubscriber && refreshCurrentTime()) {
    queueMicrotask(notifyListeners);
  }

  return () => {
    listeners.delete(callback);
  };
};

export const getCurrentTime = () => {
  return currentTime;
};

setInterval(refreshAndNotify, 1000);

globalThis.addEventListener?.('focus', refreshAndNotify);
globalThis.addEventListener?.('pageshow', refreshAndNotify);

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refreshAndNotify();
    }
  });
}
