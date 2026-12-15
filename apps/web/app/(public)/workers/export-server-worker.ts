import type { OpfsSAHPoolDatabase, SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import type { OpfsSahPoolOptions } from '@pillage-first/utils/facades/database';
import { toTransferableArrayBuffer } from 'app/(public)/workers/utils/array-buffer';

export type ExportServerWorkerReturn =
  | {
      resolved: true;
      databaseBuffer: ArrayBuffer;
    }
  | {
      resolved: false;
      error: string;
    };

globalThis.addEventListener(
  'message',
  async ({ data: serverSlug }: MessageEvent<string>) => {
    let opfsSahPool: SAHPoolUtil | null = null;
    let database: OpfsSAHPoolDatabase | null = null;

    try {
      const { default: sqlite3InitModule } = await import(
        '@sqlite.org/sqlite-wasm'
      );
      const sqlite3 = await sqlite3InitModule();

      const opfsSahPoolOptions: OpfsSahPoolOptions = {
        directory: `/pillage-first-ask-questions-later/${serverSlug}`,
        preserveOnInitFailure: true,
      };

      opfsSahPool = await sqlite3.installOpfsSAHPoolVfs(opfsSahPoolOptions);

      const databasePath = `/${serverSlug}.sqlite3`;
      const fileNames = opfsSahPool.getFileNames();

      if (!fileNames.includes(databasePath)) {
        throw new Error(
          `Database file ${databasePath} was not found in browser storage.`,
        );
      }

      // Checkpoint any pending WAL pages so the exported .sqlite3 snapshot is complete.
      database = new opfsSahPool.OpfsSAHPoolDb(databasePath);
      database.selectValue('PRAGMA locking_mode = EXCLUSIVE');
      if (database.selectValue('PRAGMA main.wal_checkpoint(TRUNCATE)') !== 0) {
        throw new Error('Unable to checkpoint the local world for export.');
      }
      database.close();
      database = null;

      const exportedDb = await opfsSahPool.exportFile(databasePath);

      const buffer = toTransferableArrayBuffer(exportedDb);

      globalThis.postMessage(
        {
          resolved: true,
          databaseBuffer: buffer,
        } satisfies ExportServerWorkerReturn,
        [buffer],
      );
    } catch (error) {
      globalThis.postMessage({
        resolved: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      } satisfies ExportServerWorkerReturn);
    } finally {
      try {
        database?.close();
      } catch {}
      opfsSahPool?.pauseVfs();
      globalThis.close();
    }
  },
  { once: true },
);
