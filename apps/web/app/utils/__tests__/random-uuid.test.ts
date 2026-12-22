// @vitest-environment happy-dom
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  getCookie,
  setCookie,
  UI_COLOR_SCHEME_COOKIE_NAME,
} from 'app/utils/device';
import { acquireGameWorldLock, isGameWorldLocked } from 'app/utils/middleware';
import { randomUuid } from 'app/utils/random-uuid';

const uuidV4Pattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

describe('non-secure HTTP context compatibility', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('randomUuid uses native crypto.randomUUID when available', () => {
    const nativeUuid = '12345678-1234-4123-8123-1234567890ab';
    vi.stubGlobal('crypto', {
      randomUUID: () => nativeUuid,
    });

    expect(randomUuid()).toBe(nativeUuid);
  });

  test('randomUuid falls back to crypto.getRandomValues when crypto.randomUUID is unavailable over HTTP', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        for (let index = 0; index < bytes.length; index += 1) {
          bytes[index] = (index * 17 + 3) & 0xff;
        }
        return bytes;
      },
    });

    const generated = randomUuid();
    expect(generated).toMatch(uuidV4Pattern);
  });

  test('randomUuid falls back when crypto is completely absent', () => {
    vi.stubGlobal('crypto', undefined);

    const generated = randomUuid();
    expect(generated).toMatch(uuidV4Pattern);
  });

  test('game world lock helpers degrade gracefully when navigator.locks is unavailable over HTTP', async () => {
    vi.stubGlobal('navigator', {});

    expect(await isGameWorldLocked('test-world')).toBe(false);
    const release = await acquireGameWorldLock('test-world');
    await expect(release()).resolves.toBeUndefined();
  });

  test('setCookie and getCookie work via document.cookie when cookieStore is unavailable', async () => {
    vi.stubGlobal('cookieStore', undefined);

    await setCookie(UI_COLOR_SCHEME_COOKIE_NAME, 'dark');
    expect(await getCookie(UI_COLOR_SCHEME_COOKIE_NAME)).toBe('dark');

    await setCookie(UI_COLOR_SCHEME_COOKIE_NAME, 'light');
    expect(await getCookie(UI_COLOR_SCHEME_COOKIE_NAME)).toBe('light');
  });
});
