import { replaceWorldSnapshot } from './replace-world-snapshot';
import type { SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import type { OpfsSahPoolOptions } from '@pillage-first/utils/facades/database';

export type StageWorldSnapshotPayload = {
  databaseBuffer: ArrayBuffer;
  worldId: string;
  serverSlug: string;
};

export type StageWorldSnapshotResponse =
  | { resolved: true }
  | { error: string; resolved: false };

let opfsSahPool: SAHPoolUtil | null = null;

globalThis.addEventListener(
  'message',
  async (event: MessageEvent<StageWorldSnapshotPayload>) => {
    const { serverSlug } = event.data;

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
      await replaceWorldSnapshot(opfsSahPool, event.data);

      globalThis.postMessage({
        resolved: true,
      } satisfies StageWorldSnapshotResponse);
    } catch (error) {
      console.error(error);
      globalThis.postMessage({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to stage world snapshot in browser storage.',
        resolved: false,
      } satisfies StageWorldSnapshotResponse);
    } finally {
      opfsSahPool?.pauseVfs();
      opfsSahPool = null;
      globalThis.close();
    }
  },
  { once: true },
);
