import { useEffect, useState } from 'react';
import { getLocalWorldSyncMeta } from 'app/utils/pocket-sync';
import { fetchServerWorld } from 'app/utils/server-worlds-api';

const time = (value?: number) =>
  value ? new Date(value).toLocaleString() : 'Unknown';

export const PocketSaveTimes = ({
  slug,
  version,
  savedAt,
}: {
  slug: string;
  version?: number;
  savedAt?: number;
}) => {
  const local = getLocalWorldSyncMeta(slug);
  const [serverTime, setServerTime] = useState(savedAt);
  useEffect(() => {
    void version;
    let active = true;
    setServerTime(savedAt);
    void fetchServerWorld(slug, { timeoutMs: 8_000 })
      .then((world) => {
        if (active && world?.savedAt) {
          setServerTime(world.savedAt);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [slug, version, savedAt]);

  return (
    <dl className="grid gap-1 rounded-md bg-muted/60 p-3 text-xs tabular-nums">
      <div className="flex flex-wrap justify-between gap-1">
        <dt>This device · {local?.dirty ? 'last edit' : 'last sync'}</dt>
        <dd>
          {time(
            local?.dirty
              ? (local.lastEditedAt ?? local.updatedAt)
              : local?.lastSyncedAt,
          )}
        </dd>
      </div>
      <div className="flex flex-wrap justify-between gap-1">
        <dt>Pocket server · saved</dt>
        <dd>{time(serverTime)}</dd>
      </div>
    </dl>
  );
};
