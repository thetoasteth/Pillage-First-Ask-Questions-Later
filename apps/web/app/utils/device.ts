export const LOCALE_COOKIE_NAME = 'pillage-first-locale';
export const UI_COLOR_SCHEME_COOKIE_NAME = 'pillage-first-ui-color-scheme';
export const GRAPHICS_SKIN_VARIANT_COOKIE_NAME = 'pillage-first-skin-variant';
export const GRAPHICS_TIME_OF_DAY_COOKIE_NAME = 'pillage-first-time-of-day';

export const COOKIE_UPDATE_EVENT_NAME = 'pillage-first-cookies-update-event';

export type DeviceType = 'desktop' | 'mobile';

export const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';

export const isStandaloneDisplayMode = () => {
  return window.matchMedia('(display-mode: standalone)').matches;
};

export const getDeviceType = (): DeviceType => {
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches ? 'desktop' : 'mobile';
};

type CookieName =
  | typeof LOCALE_COOKIE_NAME
  | typeof GRAPHICS_SKIN_VARIANT_COOKIE_NAME
  | typeof UI_COLOR_SCHEME_COOKIE_NAME
  | typeof GRAPHICS_TIME_OF_DAY_COOKIE_NAME;

export const setCookie = async (
  name: CookieName,
  value: string,
): Promise<void> => {
  const expires = new Date();
  expires.setTime(expires.getTime() + 365 * 24 * 60 * 60 * 1000);

  if (window.cookieStore) {
    await window.cookieStore.set({
      name,
      value,
      expires: expires.getTime(),
      path: '/',
    });

    const event = new Event(COOKIE_UPDATE_EVENT_NAME);
    document.dispatchEvent(event);
    return;
  }

  document.cookie = `${name}=${value}; expires=${expires.toUTCString()}; path=/; SameSite=Lax`;
  const event = new Event(COOKIE_UPDATE_EVENT_NAME);
  document.dispatchEvent(event);
};

export const getCookie = async (name: CookieName): Promise<string | null> => {
  if (window.cookieStore) {
    const cookie = await window.cookieStore.get(name);
    return cookie?.value || null;
  }

  const prefix = `${name}=`;
  const cookie = document.cookie
    .split('; ')
    .find((row) => row.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) || null : null;
};

export const subscribeToCookieChanges = (listener: () => void) => {
  const { cookieStore } = window;
  cookieStore?.addEventListener('change', listener);
  document.addEventListener(COOKIE_UPDATE_EVENT_NAME, listener);

  return () => {
    cookieStore?.removeEventListener('change', listener);
    document.removeEventListener(COOKIE_UPDATE_EVENT_NAME, listener);
  };
};

export const copyTextToClipboard = async (text: string): Promise<void> => {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.writeText === 'function'
  ) {
    await navigator.clipboard.writeText(text);
    return;
  }

  if (typeof document === 'undefined') {
    throw new Error('Clipboard is unavailable.');
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    if (!document.execCommand('copy')) {
      throw new Error('Copy command failed.');
    }
  } finally {
    textarea.remove();
  }
};

export const wait = (duration: number): Promise<void> => {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, duration);
  });
};
