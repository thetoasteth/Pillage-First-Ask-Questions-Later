import type { GameEvent } from '@pillage-first/types/models/game-event';
import {
  clearKickCallback,
  markNeedsRescan,
  registerKickCallback,
  resetSchedulerSignalForTesting,
  takeNeedsRescan,
} from './scheduler-signal';

export type SchedulerDataSource = {
  getPastEventIds: (now: number) => GameEvent['id'][];
  getNextEvent: (now: number) => Pick<GameEvent, 'id' | 'resolvesAt'> | null;
  resolveEvent: (id: GameEvent['id']) => void;
  resolveEvents: (ids: Iterable<GameEvent['id']>) => void;
};

const MAX_TIMER_SLICE_MS = 15_000;

let scheduledTimeout: ReturnType<typeof globalThis.setTimeout> | null = null;
let pendingKickTimeout: ReturnType<typeof globalThis.setTimeout> | null = null;
let schedulingInProgress = false;
let shutdownController = new AbortController();

const clearScheduledTimeout = (): void => {
  if (scheduledTimeout !== null) {
    globalThis.clearTimeout(scheduledTimeout);
    scheduledTimeout = null;
  }
};

const clearPendingKickTimeout = (): void => {
  if (pendingKickTimeout !== null) {
    globalThis.clearTimeout(pendingKickTimeout);
    pendingKickTimeout = null;
  }
};

/** @internal only for testing */
export const resetSchedulerForTesting = (): void => {
  clearScheduledTimeout();
  clearPendingKickTimeout();
  schedulingInProgress = false;
  shutdownController = new AbortController();
  resetSchedulerSignalForTesting();
};

export const cancelScheduling = (): void => {
  if (!shutdownController.signal.aborted) {
    shutdownController.abort();
  }

  clearScheduledTimeout();
  clearPendingKickTimeout();
  clearKickCallback();
};

function* pendingEventIds(
  dataSource: SchedulerDataSource,
  firstBatch: GameEvent['id'][],
  onCheck: (checkedAt: number) => void,
): Generator<GameEvent['id']> {
  let pastEventIds = firstBatch;

  while (pastEventIds.length > 0) {
    for (const id of pastEventIds) {
      if (shutdownController.signal.aborted) {
        return;
      }

      yield id;

      if (takeNeedsRescan()) {
        break;
      }
    }

    if (shutdownController.signal.aborted) {
      return;
    }

    // The resolver consumes this iterator inside its transaction, so this read
    // can see follow-ups inserted by events that have not been committed yet.
    const now = Date.now();
    onCheck(now);
    pastEventIds = dataSource.getPastEventIds(now);
  }
}

const armEventTimeout = (
  dataSource: SchedulerDataSource,
  next: Pick<GameEvent, 'id' | 'resolvesAt'>,
): void => {
  if (shutdownController.signal.aborted) {
    return;
  }

  const remaining = next.resolvesAt - Date.now();
  const delay =
    remaining > MAX_TIMER_SLICE_MS
      ? MAX_TIMER_SLICE_MS
      : Math.max(0, remaining);

  scheduledTimeout = globalThis.setTimeout(() => {
    // Timeout fired — clear reference first
    scheduledTimeout = null;

    // Do nothing if we've been canceled in the meantime.
    if (shutdownController.signal.aborted) {
      return;
    }

    // Re-check wall-clock time so neither monotonic sleep pauses nor early
    // timer wakes cause missed or premature resolutions.
    if (Date.now() < next.resolvesAt) {
      armEventTimeout(dataSource, next);
      return;
    }

    try {
      dataSource.resolveEvent(next.id);
    } catch (error) {
      console.error(error);
    }

    scheduleNextEvent(dataSource);
  }, delay);
};

export const scheduleNextEvent = (dataSource: SchedulerDataSource): void => {
  // If we've been canceled, bail out immediately.
  if (shutdownController.signal.aborted) {
    return;
  }

  clearScheduledTimeout();
  clearPendingKickTimeout();

  // If another schedule run is in progress, request a rescan and return.
  if (schedulingInProgress) {
    markNeedsRescan();
    return;
  }

  schedulingInProgress = true;
  try {
    takeNeedsRescan();
    let lastCheckedAt = Date.now();
    const pastEventIds = dataSource.getPastEventIds(lastCheckedAt);

    if (pastEventIds.length > 0) {
      dataSource.resolveEvents(
        pendingEventIds(dataSource, pastEventIds, (checkedAt) => {
          lastCheckedAt = checkedAt;
        }),
      );
    }

    if (shutdownController.signal.aborted) {
      return;
    }

    // Use the exact timestamp from the last empty past-event check so events
    // whose resolves_at fell between that check and now cannot be skipped.
    const next = dataSource.getNextEvent(lastCheckedAt);

    if (!next) {
      return;
    }

    armEventTimeout(dataSource, next);
  } finally {
    schedulingInProgress = false;

    // If a request arrived while we were finishing, consume and restart.
    if (!shutdownController.signal.aborted && takeNeedsRescan()) {
      scheduleNextEvent(dataSource);
    }
  }
};

export const flushDueEvents = (dataSource: SchedulerDataSource): void => {
  if (shutdownController.signal.aborted || schedulingInProgress) {
    return;
  }

  if (dataSource.getPastEventIds(Date.now()).length === 0) {
    return;
  }

  scheduleNextEvent(dataSource);
};

export const kickSchedulerNow = (dataSource: SchedulerDataSource): void => {
  // Always mark so scheduleNextEvent loop knows something changed.
  markNeedsRescan();

  // If we've been canceled already, nothing to do.
  if (shutdownController.signal.aborted) {
    return;
  }

  // If a timeout is currently scheduled, clear it so we don't wait for the old firing.
  clearScheduledTimeout();

  if (pendingKickTimeout !== null) {
    return;
  }

  // Call scheduleNextEvent asynchronously to avoid reentrancy with the caller's DB transaction.
  // Using setTimeout 0 gives the runtime a tick to let a committed transaction flush.
  pendingKickTimeout = globalThis.setTimeout(() => {
    pendingKickTimeout = null;

    // Defensive: do nothing if shutdown happened meanwhile
    if (shutdownController.signal.aborted) {
      return;
    }
    // scheduleNextEvent has internal guards for schedulingInProgress
    scheduleNextEvent(dataSource);
  }, 0);
};

export const initScheduler = (dataSource: SchedulerDataSource): void => {
  registerKickCallback(() => kickSchedulerNow(dataSource));
};
