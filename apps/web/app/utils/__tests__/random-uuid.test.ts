// @vitest-environment happy-dom
import { RouterContextProvider } from 'react-router';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { sessionContext } from 'app/context/session';
import { clientSessionMiddleware } from 'app/middleware/client-session-middleware';
import {
  getCookie,
  setCookie,
  UI_COLOR_SCHEME_COOKIE_NAME,
} from 'app/utils/device';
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

  test('clientSessionMiddleware assigns a sessionId without crypto.randomUUID', async () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(0xab);
        return bytes;
      },
    });

    const context = new RouterContextProvider();
    await clientSessionMiddleware(
      {
        context,
        params: { '*': '' },
        pattern: '/game-worlds',
        request: new Request('http://192.168.1.50:8080/game-worlds'),
        url: new URL('http://192.168.1.50:8080/game-worlds'),
      },
      async () => ({}),
    );

    const session = context.get(sessionContext);
    expect(session.sessionId).toMatch(uuidV4Pattern);
  });

  test('setCookie and getCookie work via document.cookie when cookieStore is unavailable', async () => {
    vi.stubGlobal('cookieStore', undefined);

    await setCookie(UI_COLOR_SCHEME_COOKIE_NAME, 'dark');
    expect(await getCookie(UI_COLOR_SCHEME_COOKIE_NAME)).toBe('dark');

    await setCookie(UI_COLOR_SCHEME_COOKIE_NAME, 'light');
    expect(await getCookie(UI_COLOR_SCHEME_COOKIE_NAME)).toBe('light');
  });
});
