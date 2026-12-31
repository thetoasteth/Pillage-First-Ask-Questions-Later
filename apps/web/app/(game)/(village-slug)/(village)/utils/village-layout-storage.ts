import { useSyncExternalStore } from 'react';
import { env } from '@pillage-first/utils/env';
import {
  clampToVillageCourtyard,
  isMovableVillageFieldId,
} from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';

export const VILLAGE_LAYOUTS_STORAGE_KEY = 'pillage-first:village-layouts:v1';

export type VillageSlotLayout = {
  top?: number;
  left?: number;
  flipped?: boolean;
};

export type VillageCustomLayout = {
  slots: Record<string, VillageSlotLayout>;
  updatedAt: number;
};

export type VillageLayoutsState = {
  version: 1;
  updatedAt: number;
  villages: Record<string, VillageCustomLayout>;
};

const EMPTY_STATE: VillageLayoutsState = {
  version: 1,
  updatedAt: 0,
  villages: {},
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const sanitizeSlotLayout = (value: unknown): VillageSlotLayout | null => {
  if (!isRecord(value)) {
    return null;
  }

  const slot: VillageSlotLayout = {};
  if (isFiniteNumber(value.top) && isFiniteNumber(value.left)) {
    const clamped = clampToVillageCourtyard(value.top, value.left);
    slot.top = clamped.top;
    slot.left = clamped.left;
  }

  if (value.flipped === true) {
    slot.flipped = true;
  }

  if (
    slot.top === undefined &&
    slot.left === undefined &&
    slot.flipped !== true
  ) {
    return null;
  }

  return slot;
};

export const parseVillageLayoutsState = (
  raw: string | null,
): VillageLayoutsState => {
  if (!raw) {
    return EMPTY_STATE;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      !isRecord(parsed.villages)
    ) {
      return EMPTY_STATE;
    }

    const villages: Record<string, VillageCustomLayout> = {};
    let maxUpdatedAt =
      isFiniteNumber(parsed.updatedAt) && parsed.updatedAt >= 0
        ? Math.trunc(parsed.updatedAt)
        : 0;

    for (const [villageKey, rawVillage] of Object.entries(parsed.villages)) {
      if (!isRecord(rawVillage) || !isRecord(rawVillage.slots)) {
        continue;
      }
      const updatedAt =
        isFiniteNumber(rawVillage.updatedAt) && rawVillage.updatedAt >= 0
          ? Math.trunc(rawVillage.updatedAt)
          : 0;
      const slots: Record<string, VillageSlotLayout> = {};
      for (const [slotKey, rawSlot] of Object.entries(rawVillage.slots)) {
        const fieldId = Number(slotKey);
        if (!Number.isInteger(fieldId) || !isMovableVillageFieldId(fieldId)) {
          continue;
        }
        const slot = sanitizeSlotLayout(rawSlot);
        if (slot) {
          slots[String(fieldId)] = slot;
        }
      }
      villages[villageKey] = { slots, updatedAt };
      if (updatedAt > maxUpdatedAt) {
        maxUpdatedAt = updatedAt;
      }
    }

    return {
      version: 1,
      updatedAt: maxUpdatedAt,
      villages,
    };
  } catch {
    return EMPTY_STATE;
  }
};

export const mergeVillageLayoutsStates = (
  local: VillageLayoutsState,
  remote: VillageLayoutsState,
): VillageLayoutsState => {
  const keys = Array.from(
    new Set([...Object.keys(local.villages), ...Object.keys(remote.villages)]),
  ).sort();

  const villages: Record<string, VillageCustomLayout> = {};
  let maxUpdatedAt = Math.max(local.updatedAt, remote.updatedAt);

  for (const key of keys) {
    const a = local.villages[key];
    const b = remote.villages[key];
    if (!a && b) {
      villages[key] = b;
      maxUpdatedAt = Math.max(maxUpdatedAt, b.updatedAt);
    } else if (a && !b) {
      villages[key] = a;
      maxUpdatedAt = Math.max(maxUpdatedAt, a.updatedAt);
    } else if (a && b) {
      // On exact tie, prefer remote (committed server state) so devices converge.
      const chosen = a.updatedAt > b.updatedAt ? a : b;
      villages[key] = chosen;
      maxUpdatedAt = Math.max(maxUpdatedAt, chosen.updatedAt);
    }
  }

  return {
    version: 1,
    updatedAt: maxUpdatedAt,
    villages,
  };
};

export const hasCustomVillageLayout = (
  layout: VillageCustomLayout | null | undefined,
): boolean => {
  if (!layout) {
    return false;
  }
  return Object.keys(layout.slots).length > 0;
};

const SYNC_DEBOUNCE_MS = 800;

const listeners = new Set<() => void>();
let cachedState: VillageLayoutsState | null = null;
let hasBoundStorageListener = false;
let pendingUploadTimer: ReturnType<typeof setTimeout> | null = null;
let hasPendingUpload = false;
let revision: string | null = null;
let inFlightSync: Promise<void> | null = null;

const hasMeaningfulLayouts = (state: VillageLayoutsState): boolean =>
  Object.keys(state.villages).length > 0;

const writeStateLocally = (next: VillageLayoutsState): void => {
  cachedState = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        VILLAGE_LAYOUTS_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignore quota / private browsing errors while keeping in-memory state.
    }
  }

  for (const listener of listeners) {
    listener();
  }
};

export const getVillageLayoutsState = (): VillageLayoutsState => {
  if (cachedState) {
    return cachedState;
  }
  if (typeof window === 'undefined') {
    return EMPTY_STATE;
  }
  try {
    cachedState = parseVillageLayoutsState(
      window.localStorage.getItem(VILLAGE_LAYOUTS_STORAGE_KEY),
    );
  } catch {
    cachedState = EMPTY_STATE;
  }
  return cachedState;
};

const reconcileVillageLayouts = async (
  pull: boolean,
  keepalive?: boolean,
): Promise<void> => {
  try {
    let shouldPull = pull;
    for (let attempt = 0; attempt < 4; attempt++) {
      const read = shouldPull || !revision;
      const response = await fetch('/api/village-layout', {
        cache: 'no-store',
        keepalive,
        signal: AbortSignal.timeout(12_000),
        ...(read
          ? { method: 'GET' }
          : {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'If-Match': revision!,
              },
              body: JSON.stringify(getVillageLayoutsState()),
            }),
      });
      if (!response.ok && response.status !== 409) {
        break;
      }
      revision = response.headers.get('ETag');
      const payload = (await response.json()) as { state?: unknown };
      const local = getVillageLayoutsState();
      if (!payload.state) {
        hasPendingUpload = hasMeaningfulLayouts(local);
      } else {
        const remote = parseVillageLayoutsState(JSON.stringify(payload.state));
        const merged = mergeVillageLayoutsStates(local, remote);
        const serialized = JSON.stringify(merged);
        if (serialized !== JSON.stringify(local)) {
          writeStateLocally(merged);
        }
        hasPendingUpload = serialized !== JSON.stringify(remote);
      }
      if (!hasPendingUpload) {
        return;
      }
      if (!revision) {
        break;
      }
      shouldPull = false;
    }
  } catch {
    // Local copy stays persisted; retry on next sync or reconnect.
  }
  revision = null;
  hasPendingUpload ||= hasMeaningfulLayouts(getVillageLayoutsState());
};

const syncVillageLayouts = async (
  pull: boolean,
  keepalive?: boolean,
): Promise<void> => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }
  while (inFlightSync) {
    await inFlightSync;
  }
  if (!pull && !hasPendingUpload) {
    return;
  }
  const task = reconcileVillageLayouts(pull, keepalive);
  inFlightSync = task;
  try {
    await task;
  } finally {
    if (inFlightSync === task) {
      inFlightSync = null;
    }
  }
};

const scheduleUpload = (): void => {
  if (typeof window === 'undefined' || !env.SERVER_WORLD_STORAGE) {
    return;
  }
  hasPendingUpload = true;
  if (pendingUploadTimer !== null) {
    clearTimeout(pendingUploadTimer);
  }
  pendingUploadTimer = setTimeout(() => {
    pendingUploadTimer = null;
    void syncVillageLayouts(false);
  }, SYNC_DEBOUNCE_MS);
};

export const syncVillageLayoutsFromServer = async (): Promise<void> => {
  if (pendingUploadTimer !== null) {
    clearTimeout(pendingUploadTimer);
    pendingUploadTimer = null;
  }
  await syncVillageLayouts(true);
};

export const flushPendingVillageLayoutSync = async (options?: {
  keepalive?: boolean;
}): Promise<boolean> => {
  if (pendingUploadTimer !== null) {
    clearTimeout(pendingUploadTimer);
    pendingUploadTimer = null;
  }
  await syncVillageLayouts(false, options?.keepalive);
  return !hasPendingUpload;
};

const bindStorageListenerIfNeeded = (): void => {
  if (hasBoundStorageListener || typeof window === 'undefined') {
    return;
  }
  hasBoundStorageListener = true;
  window.addEventListener('storage', (event) => {
    if (event.key !== VILLAGE_LAYOUTS_STORAGE_KEY) {
      return;
    }
    cachedState = parseVillageLayoutsState(event.newValue);
    for (const listener of listeners) {
      listener();
    }
  });
};

const subscribe = (listener: () => void): (() => void) => {
  bindStorageListenerIfNeeded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getServerSnapshot = (): VillageLayoutsState => EMPTY_STATE;

const updateVillageLayout = (
  villageKey: string,
  updater: (
    slots: Record<string, VillageSlotLayout>,
  ) => Record<string, VillageSlotLayout>,
): void => {
  const current = getVillageLayoutsState();
  const prevVillage = current.villages[villageKey];
  const nextSlots = updater({ ...(prevVillage?.slots ?? {}) });
  const now = Math.max(Date.now(), (prevVillage?.updatedAt ?? 0) + 1);
  const next: VillageLayoutsState = {
    version: 1,
    updatedAt: Math.max(now, current.updatedAt),
    villages: {
      ...current.villages,
      [villageKey]: {
        slots: nextSlots,
        updatedAt: now,
      },
    },
  };
  writeStateLocally(next);
  scheduleUpload();
};

export const setVillageSlotPosition = (
  villageKey: string,
  fieldId: number,
  rawTop: number,
  rawLeft: number,
): void => {
  if (!isMovableVillageFieldId(fieldId)) {
    return;
  }
  const { top, left } = clampToVillageCourtyard(rawTop, rawLeft);
  const key = String(fieldId);
  updateVillageLayout(villageKey, (slots) => ({
    ...slots,
    [key]: {
      ...slots[key],
      top,
      left,
    },
  }));
};

export const toggleVillageSlotFlip = (
  villageKey: string,
  fieldId: number,
): void => {
  if (!isMovableVillageFieldId(fieldId)) {
    return;
  }
  const key = String(fieldId);
  updateVillageLayout(villageKey, (slots) => {
    const prev = slots[key] ?? {};
    const nextFlipped = !prev.flipped;
    const nextSlot: VillageSlotLayout = {
      ...(prev.top !== undefined && prev.left !== undefined
        ? { top: prev.top, left: prev.left }
        : {}),
      ...(nextFlipped ? { flipped: true } : {}),
    };
    if (
      nextSlot.top === undefined &&
      nextSlot.left === undefined &&
      nextSlot.flipped !== true
    ) {
      const rest = { ...slots };
      delete rest[key];
      return rest;
    }
    return {
      ...slots,
      [key]: nextSlot,
    };
  });
};

export const resetVillageLayout = (villageKey: string): void => {
  updateVillageLayout(villageKey, () => ({}));
};

export const swapVillageSlotFlips = (
  villageKey: string,
  fieldIdA: number,
  fieldIdB: number,
): void => {
  if (
    fieldIdA === fieldIdB ||
    !isMovableVillageFieldId(fieldIdA) ||
    !isMovableVillageFieldId(fieldIdB)
  ) {
    return;
  }
  const keyA = String(fieldIdA);
  const keyB = String(fieldIdB);
  const currentSlots = getVillageLayoutsState().villages[villageKey]?.slots;
  const flippedA = Boolean(currentSlots?.[keyA]?.flipped);
  const flippedB = Boolean(currentSlots?.[keyB]?.flipped);
  if (flippedA === flippedB) {
    return;
  }

  updateVillageLayout(villageKey, (slots) => {
    const next = { ...slots };
    const applyFlip = (key: string, nextFlipped: boolean) => {
      const prev = next[key] ?? {};
      const updated: VillageSlotLayout = {
        ...(prev.top !== undefined && prev.left !== undefined
          ? { top: prev.top, left: prev.left }
          : {}),
        ...(nextFlipped ? { flipped: true } : {}),
      };
      if (
        updated.top === undefined &&
        updated.left === undefined &&
        updated.flipped !== true
      ) {
        delete next[key];
      } else {
        next[key] = updated;
      }
    };
    applyFlip(keyA, flippedB);
    applyFlip(keyB, flippedA);
    return next;
  });
};

export const setRallyPointVisualSlot = (
  villageKey: string,
  targetCircleSlotId: number,
  position: { top: number; left: number } | null,
): void => {
  updateVillageLayout(villageKey, (prevSlots) => {
    // Preserve horizontal flip states across all slots while updating only
    // Rally Point's visual circle coordinates (and stripping legacy coords).
    const next: Record<string, VillageSlotLayout> = {};
    for (const [slotKey, slot] of Object.entries(prevSlots)) {
      if (slot.flipped === true) {
        next[slotKey] = { flipped: true };
      }
    }
    if (targetCircleSlotId !== 39 && position) {
      const { top, left } = clampToVillageCourtyard(
        position.top,
        position.left,
      );
      next['39'] = {
        ...(next['39']?.flipped ? { flipped: true } : {}),
        top,
        left,
      };
    }
    return next;
  });
};

export const useVillageLayout = (
  villageKey: string,
): VillageCustomLayout | null => {
  const state = useSyncExternalStore(
    subscribe,
    getVillageLayoutsState,
    getServerSnapshot,
  );
  return state.villages[villageKey] ?? null;
};
