import { createContext } from 'react';
import type { Server } from '@pillage-first/types/models/server';
import type { ApiClient } from 'app/(game)/providers/utils/typed-api-client';
import type { EffectivePlayMode } from 'app/utils/pocket-sync';

export type ApiContextReturn = {
  apiWorker: Worker | null;
  apiClient: ApiClient;
  exportLocalBackup?: () => Promise<Uint8Array>;
  playMode: EffectivePlayMode;
  resumeSession?: () => Promise<boolean>;
  serverSlug: Server['slug'];
  syncNow?: (options?: {
    force?: boolean;
    timeoutMs?: number;
  }) => Promise<boolean>;
};

export const ApiContext = createContext<ApiContextReturn>(
  {} as ApiContextReturn,
);
