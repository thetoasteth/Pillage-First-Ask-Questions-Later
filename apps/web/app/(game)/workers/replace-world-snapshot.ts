import type { SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import { env } from '@pillage-first/utils/env';
import { isSupportedDatabaseUserVersion } from '@pillage-first/utils/version';
import type { StageWorldSnapshotPayload } from './stage-world-snapshot-worker';

export const replaceWorldSnapshot = async (
  pool: SAHPoolUtil,
  { serverSlug, worldId, databaseBuffer }: StageWorldSnapshotPayload,
): Promise<void> => {
  const path = `/${serverSlug}.sqlite3`;
  const candidate = '/.incoming.sqlite3';
  const bytes = new Uint8Array(databaseBuffer);
  const validate = (name: string) => {
    const db = new pool.OpfsSAHPoolDb(name);
    try {
      const version = db.selectValue('PRAGMA user_version');
      if (
        typeof version !== 'number' ||
        !isSupportedDatabaseUserVersion(version, env.VERSION)
      ) {
        throw new Error('This save requires a different version of the game.');
      }
      if (
        db.selectValue('PRAGMA quick_check(1)') !== 'ok' ||
        db.selectValue('SELECT id FROM servers LIMIT 1') !== worldId ||
        db.selectValue('SELECT slug FROM servers LIMIT 1') !== serverSlug
      ) {
        throw new Error('Invalid snapshot or different game world.');
      }
    } finally {
      db.close();
    }
  };

  // Validate in a separate file before touching the playable database.
  try {
    await pool.importDb(candidate, bytes);
    validate(candidate);
  } finally {
    pool.unlink(candidate);
  }
  const existing = pool.getFileNames().includes(path);
  if (existing) {
    const db = new pool.OpfsSAHPoolDb(path);
    try {
      // The local game uses WAL. SQLite WASM needs exclusive locking before
      // the first read of a WAL database in the OPFS access handle pool.
      db.selectValue('PRAGMA locking_mode = EXCLUSIVE');
      if (db.selectValue('PRAGMA main.wal_checkpoint(TRUNCATE)') !== 0) {
        throw new Error('Unable to back up the local database.');
      }
    } finally {
      db.close();
    }
  }
  const previous = existing ? await pool.exportFile(path) : null;
  try {
    await pool.importDb(path, bytes);
    validate(path);
  } catch (error) {
    if (previous) {
      await pool.importDb(path, previous);
    }
    throw error;
  }
};
