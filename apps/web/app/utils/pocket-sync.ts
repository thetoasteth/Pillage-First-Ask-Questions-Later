import { env } from '@pillage-first/utils/env';
import type {
  StageWorldSnapshotPayload,
  StageWorldSnapshotResponse,
} from 'app/(game)/workers/stage-world-snapshot-worker';
import StageWorldSnapshotWorker from 'app/(game)/workers/stage-world-snapshot-worker?worker&url';
import { randomUuid } from 'app/utils/random-uuid';
import {
  getCachedServerLatencyMs,
  measureServerLatencyMs,
  type PublicWorldLease,
} from 'app/utils/server-worlds-api';

export type PocketPlayModePreference = 'auto' | 'local' | 'server';
export type EffectivePlayMode = 'local' | 'server';

export type PocketSyncStatus =
  | 'server'
  | 'initializing'
  | 'synced'
  | 'dirty'
  | 'syncing'
  | 'error'
  | 'offline'
  | 'conflict';

export type PocketStartupProgress = {
  canSkip?: boolean;
  completedBytes?: number;
  completedFiles?: number;
  detail?: string;
  label: string;
  percent: number | null;
  stage:
    | 'checking'
    | 'downloading-assets'
    | 'downloading-world'
    | 'staging-world'
    | 'opening-world'
    | 'ready';
  totalBytes?: number;
  totalFiles?: number;
};

export type PocketSyncState = {
  conflictDeviceName?: string;
  conflictLease?: PublicWorldLease;
  conflictServerVersion?: number;
  hasUnsyncedLocalChanges?: boolean;
  lastError: string | null;
  lastSyncedAt: number | null;
  latencyMs: number | null;
  mode: EffectivePlayMode;
  startupProgress?: PocketStartupProgress;
  status: PocketSyncStatus;
  version: number | null;
};

export type LocalWorldSyncMeta = {
  worldId?: string;
  lastEditedAt?: number;
  pendingUploadId?: string;
  baseVersion: number;
  deviceId: string;
  dirty: boolean;
  lastSyncedAt: number;
  lastSyncedHash: string;
  leaseId: string | null;
  slug: string;
  updatedAt: number;
};

export type PendingWorldOpenAction = {
  forceCheckout?: boolean;
  preferMode?: EffectivePlayMode;
  resolution?: 'keep-local' | 'use-server';
  expectedVersion?: number;
};

export class LocalDirtyConflictError extends Error {
  public readonly identityMismatch: boolean;
  public readonly localMeta: LocalWorldSyncMeta;
  public readonly serverVersion: number;
  public readonly slug: string;

  public constructor(
    slug: string,
    localMeta: LocalWorldSyncMeta,
    serverVersion: number,
    identityMismatch = false,
    options?: { cause?: unknown },
  ) {
    super(
      'This device has unsynced local progress, while a newer version exists on the Pocket server.',
      options,
    );
    this.name = 'LocalDirtyConflictError';
    this.slug = slug;
    this.localMeta = localMeta;
    this.identityMismatch = identityMismatch;
    this.serverVersion = serverVersion;
  }
}

const PLAY_MODE_STORAGE_KEY = 'pillage-first:pocket-play-mode';
const DEVICE_ID_STORAGE_KEY = 'pillage-first:pocket-device-id';
const DEVICE_NAME_STORAGE_KEY = 'pillage-first:pocket-device-name';
const SYNC_META_KEY_PREFIX = 'pillage-first:pocket-sync:';

/** Auto mode chooses local play whenever measured RTT meets or exceeds this. */
export const AUTO_LOCAL_PLAY_LATENCY_THRESHOLD_MS = 50;

/** Background sync / heartbeat interval while playing locally (2 minutes). */
export const POCKET_LOCAL_SYNC_INTERVAL_MS = 2 * 60 * 1000;

/** Quick debounced sync delay after player actions (10 seconds). */
export const POCKET_ACTION_SYNC_DEBOUNCE_MS = 10 * 1000;

export const isBrowserLocalPlaySupported = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }

  return (
    window.isSecureContext &&
    typeof Worker !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function'
  );
};

export const getPocketPlayModePreference = (): PocketPlayModePreference => {
  if (typeof window === 'undefined') {
    return 'auto';
  }

  try {
    const raw = window.localStorage.getItem(PLAY_MODE_STORAGE_KEY);
    if (raw === 'local' || raw === 'server' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore storage access errors.
  }

  return 'auto';
};

const preferenceListeners = new Set<() => void>();

export const setPocketPlayModePreference = (
  preference: PocketPlayModePreference,
): void => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(PLAY_MODE_STORAGE_KEY, preference);
  } catch {
    // Ignore storage access errors.
  }

  for (const listener of preferenceListeners) {
    listener();
  }
};

export const subscribePocketPlayModePreference = (
  listener: () => void,
): (() => void) => {
  preferenceListeners.add(listener);
  return () => {
    preferenceListeners.delete(listener);
  };
};

const detectDefaultDeviceName = (): string => {
  if (typeof navigator === 'undefined') {
    return 'Browser';
  }

  const ua = navigator.userAgent;
  const browser = /Edg\//u.test(ua)
    ? 'Edge'
    : /Chrome\//u.test(ua) && !/Chromium\//u.test(ua)
      ? 'Chrome'
      : /Firefox\//u.test(ua)
        ? 'Firefox'
        : /Safari\//u.test(ua)
          ? 'Safari'
          : 'Browser';

  const platform = /iPhone/u.test(ua)
    ? 'iPhone'
    : /iPad/u.test(ua)
      ? 'iPad'
      : /Android/u.test(ua)
        ? 'Android'
        : /Mac OS X|Macintosh/u.test(ua)
          ? 'macOS'
          : /Windows/u.test(ua)
            ? 'Windows'
            : /Linux/u.test(ua)
              ? 'Linux'
              : 'this device';

  return `${browser} on ${platform}`;
};

export const getPocketDeviceIdentity = (): {
  deviceId: string;
  deviceName: string;
} => {
  if (typeof window === 'undefined') {
    return { deviceId: 'ssr', deviceName: 'Browser' };
  }

  let deviceId: string | null = null;
  let deviceName: string | null = null;

  try {
    deviceId = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!deviceId) {
      deviceId = randomUuid();
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    }

    deviceName = window.localStorage.getItem(DEVICE_NAME_STORAGE_KEY);
    if (!deviceName) {
      deviceName = detectDefaultDeviceName();
      window.localStorage.setItem(DEVICE_NAME_STORAGE_KEY, deviceName);
    }
  } catch {
    deviceId ??= `ephemeral-${Date.now()}`;
    deviceName ??= detectDefaultDeviceName();
  }

  return { deviceId, deviceName };
};

export const getLocalWorldSyncMeta = (
  slug: string,
): LocalWorldSyncMeta | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(`${SYNC_META_KEY_PREFIX}${slug}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<LocalWorldSyncMeta>;
    if (
      typeof parsed.baseVersion === 'number' &&
      typeof parsed.lastSyncedHash === 'string' &&
      typeof parsed.deviceId === 'string'
    ) {
      return {
        pendingUploadId:
          typeof parsed.pendingUploadId === 'string'
            ? parsed.pendingUploadId
            : undefined,
        worldId:
          typeof parsed.worldId === 'string' ? parsed.worldId : undefined,
        lastEditedAt:
          typeof parsed.lastEditedAt === 'number'
            ? parsed.lastEditedAt
            : undefined,
        baseVersion: parsed.baseVersion,
        deviceId: parsed.deviceId,
        dirty: Boolean(parsed.dirty),
        lastSyncedAt:
          typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : 0,
        lastSyncedHash: parsed.lastSyncedHash,
        leaseId: typeof parsed.leaseId === 'string' ? parsed.leaseId : null,
        slug,
        updatedAt:
          typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
  } catch {
    // Ignore malformed entries.
  }

  return null;
};

export const setLocalWorldSyncMeta = (meta: LocalWorldSyncMeta): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    window.localStorage.setItem(
      `${SYNC_META_KEY_PREFIX}${meta.slug}`,
      JSON.stringify(meta),
    );
    return true;
  } catch {
    return false;
  }
};

export const clearLocalWorldSyncMeta = (slug: string): void => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(`${SYNC_META_KEY_PREFIX}${slug}`);
  } catch {
    // Ignore.
  }
};

export const hasOpfsWorldDatabase = async (slug: string): Promise<boolean> => {
  if (!isBrowserLocalPlaySupported()) {
    return false;
  }

  try {
    const root = await navigator.storage.getDirectory();
    const appDir = await root.getDirectoryHandle(
      'pillage-first-ask-questions-later',
    );
    const worldDir = await appDir.getDirectoryHandle(slug);
    const entries = (
      worldDir as unknown as {
        entries: () => AsyncIterable<[string, FileSystemHandle]>;
      }
    ).entries();

    for await (const _entry of entries) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

export const stageSnapshotInOpfs = async (
  serverSlug: string,
  databaseBuffer: ArrayBuffer,
  worldId: string,
): Promise<void> => {
  return new Promise<void>((resolve, reject) => {
    const worker = new Worker(StageWorldSnapshotWorker, { type: 'module' });

    const cleanup = () => {
      worker.terminate();
    };

    worker.addEventListener(
      'message',
      (event: MessageEvent<StageWorldSnapshotResponse>) => {
        cleanup();
        if (event.data.resolved) {
          resolve();
        } else {
          reject(new Error(event.data.error));
        }
      },
      { once: true },
    );

    worker.addEventListener(
      'error',
      (event) => {
        cleanup();
        reject(
          new Error(
            event.message ||
              'Failed to stage game world snapshot in browser storage.',
          ),
        );
      },
      { once: true },
    );

    const payload: StageWorldSnapshotPayload = {
      databaseBuffer,
      serverSlug,
      worldId,
    };
    worker.postMessage(payload, [databaseBuffer]);
  });
};

export const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const view = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', view);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
};

const PENDING_ACTION_KEY_PREFIX = 'pillage-first:pocket-pending-action:';

export const setPendingWorldOpenAction = (
  slug: string,
  action: PendingWorldOpenAction,
): void => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.sessionStorage.setItem(
      `${PENDING_ACTION_KEY_PREFIX}${slug}`,
      JSON.stringify(action),
    );
  } catch {
    // Ignore storage errors.
  }
};

export const consumePendingWorldOpenAction = (
  slug: string,
): PendingWorldOpenAction | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  const key = `${PENDING_ACTION_KEY_PREFIX}${slug}`;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) {
      return undefined;
    }
    window.sessionStorage.removeItem(key);
    return JSON.parse(raw) as PendingWorldOpenAction;
  } catch {
    return undefined;
  }
};

export const resolveEffectivePlayMode = async (
  slug: string,
  pendingAction?: PendingWorldOpenAction,
): Promise<{ latencyMs: number | null; mode: EffectivePlayMode }> => {
  if (!env.SERVER_WORLD_STORAGE) {
    return { latencyMs: null, mode: 'local' };
  }

  if (!isBrowserLocalPlaySupported()) {
    if (getLocalWorldSyncMeta(slug)?.dirty) {
      throw new Error(
        'Unsynced progress needs access to local storage. Reopen this world over HTTPS.',
      );
    }
    return { latencyMs: getCachedServerLatencyMs(), mode: 'server' };
  }

  // If this device has unsynced local OPFS progress for this world, open in
  // local mode first so the progress is uploaded or safely reconciled.
  const localMeta = getLocalWorldSyncMeta(slug);
  const hasLocalDb = await hasOpfsWorldDatabase(slug);
  if (localMeta?.dirty) {
    return { latencyMs: getCachedServerLatencyMs(), mode: 'local' };
  }

  if (pendingAction?.preferMode) {
    return {
      latencyMs: getCachedServerLatencyMs(),
      mode: pendingAction.preferMode,
    };
  }

  const preference = getPocketPlayModePreference();
  if (preference === 'local') {
    return { latencyMs: getCachedServerLatencyMs(), mode: 'local' };
  }
  if (preference === 'server') {
    return { latencyMs: getCachedServerLatencyMs(), mode: 'server' };
  }

  const rttMs = await measureServerLatencyMs();
  if (rttMs === null) {
    // Offline / server unreachable: if this device already has a local OPFS
    // copy, open in local mode so the user can keep playing offline.
    if (hasLocalDb && localMeta) {
      return { latencyMs: getCachedServerLatencyMs(), mode: 'local' };
    }
    return { latencyMs: null, mode: 'server' };
  }

  return {
    latencyMs: rttMs,
    mode: rttMs >= AUTO_LOCAL_PLAY_LATENCY_THRESHOLD_MS ? 'local' : 'server',
  };
};

// Lightweight reactive store for per-world sync status shown in the HUD.
const syncStates = new Map<string, PocketSyncState>();
const syncStateListeners = new Map<string, Set<() => void>>();

const defaultSyncState: PocketSyncState = {
  lastError: null,
  lastSyncedAt: null,
  latencyMs: null,
  mode: 'server',
  status: 'server',
  version: null,
};

export const formatSyncTimestamp = (
  timestamp: number | null | undefined,
  now = Date.now(),
): string | null => {
  if (!timestamp || !Number.isFinite(timestamp)) {
    return null;
  }

  const date = new Date(timestamp);
  const current = new Date(now);
  const isSameDay =
    date.getFullYear() === current.getFullYear() &&
    date.getMonth() === current.getMonth() &&
    date.getDate() === current.getDate();

  try {
    return new Intl.DateTimeFormat(
      undefined,
      isSameDay
        ? { hour: 'numeric', minute: '2-digit' }
        : {
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            month: 'short',
          },
    ).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
};

export const getPocketSyncState = (slug: string): PocketSyncState => {
  return syncStates.get(slug) ?? defaultSyncState;
};

export const updatePocketSyncState = (
  slug: string,
  patch: Partial<PocketSyncState>,
): void => {
  const current = syncStates.get(slug) ?? defaultSyncState;
  syncStates.set(slug, { ...current, ...patch });
  const listeners = syncStateListeners.get(slug);
  if (listeners) {
    for (const listener of listeners) {
      listener();
    }
  }
};

export const subscribePocketSyncState = (
  slug: string,
  listener: () => void,
): (() => void) => {
  let set = syncStateListeners.get(slug);
  if (!set) {
    set = new Set();
    syncStateListeners.set(slug, set);
  }
  set.add(listener);

  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      syncStateListeners.delete(slug);
    }
  };
};
