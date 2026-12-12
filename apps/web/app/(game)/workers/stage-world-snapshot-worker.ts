import type { SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import type { OpfsSahPoolOptions } from '@pillage-first/utils/facades/database';

export type StageWorldSnapshotPayload = {
  databaseBuffer: ArrayBuffer;
  serverSlug: string;
};

export type StageWorldSnapshotResponse =
  | { resolved: true }
  | { error: string; resolved: false };

const removeExistingWorldDir = async (serverSlug: string): Promise<void> => {
  try {
    const root = await navigator.storage.getDirectory();
    const appDir = await root.getDirectoryHandle(
      'pillage-first-ask-questions-later',
      { create: true },
    );
    await appDir.removeEntry(serverSlug, { recursive: true });
  } catch {
    // Directory did not exist yet; safe to ignore.
  }
};

let opfsSahPool: SAHPoolUtil | null = null;

globalThis.addEventListener(
  'message',
  async (event: MessageEvent<StageWorldSnapshotPayload>) => {
    const { databaseBuffer, serverSlug } = event.data;

    try {
      await removeExistingWorldDir(serverSlug);

      const { default: sqlite3InitModule } = await import(
        '@sqlite.org/sqlite-wasm'
      );
      const sqlite3 = await sqlite3InitModule();

      const opfsSahPoolOptions: OpfsSahPoolOptions = {
        directory: `/pillage-first-ask-questions-later/${serverSlug}`,
        preserveOnInitFailure: true,
      };

      opfsSahPool = await sqlite3.installOpfsSAHPoolVfs(opfsSahPoolOptions);
      await opfsSahPool.importDb(
        `/${serverSlug}.sqlite3`,
        new Uint8Array(databaseBuffer),
      );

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
