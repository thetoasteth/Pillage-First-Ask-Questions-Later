import { useMemo, useSyncExternalStore } from 'react';
import type { Resources } from '@pillage-first/types/models/resource';
import { useBuildingQueueProjectionInput } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { getAffectedUpgrades, getSafeResources } from '../utils/queue-impact';

const MINUTE_MS = 60_000;

type UseQueueImpactOptions = {
  duration: number;
  repeatCount: number;
  selectedResources: Resources;
};

export const useQueueImpact = ({
  duration,
  repeatCount,
  selectedResources,
}: UseQueueImpactOptions) => {
  const projectionInput = useBuildingQueueProjectionInput();
  // Sending a few seconds later barely changes the result, so this is not
  // worked out again on every tick.
  const currentMinute = useSyncExternalStore(subscribeToTimer, () =>
    Math.floor(getCurrentTime() / MINUTE_MS),
  );

  const projection = useMemo(
    () => ({
      ...projectionInput,
      now: Math.max(currentMinute * MINUTE_MS, projectionInput.baseTimestamp),
    }),
    [projectionInput, currentMinute],
  );

  const trips = useMemo(
    // Without a target there is no travel time, so only one trip is certain.
    () => ({ duration, repeatCount: duration > 0 ? repeatCount : 1 }),
    [duration, repeatCount],
  );

  const safeResources = useMemo(
    () => getSafeResources(projection, trips),
    [projection, trips],
  );

  const { wood, clay, iron, wheat } = selectedResources;

  const affectedUpgrades = useMemo(
    () => getAffectedUpgrades(projection, { wood, clay, iron, wheat }, trips),
    [projection, wood, clay, iron, wheat, trips],
  );

  return { affectedUpgrades, safeResources };
};
