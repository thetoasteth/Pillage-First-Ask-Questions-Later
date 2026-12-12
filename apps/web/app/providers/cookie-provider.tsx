import { type PropsWithChildren, useEffect, useMemo, useState } from 'react';
import type {
  SkinVariant,
  TimeOfDay,
  UIColorScheme,
} from '@pillage-first/types/models/preferences';
import type { AvailableLocale } from 'app/localization/i18n';
import {
  CookieContext,
  type CookieContextType,
} from 'app/providers/cookie-context';
import {
  DARK_MODE_LIGHT_LEVEL_BADGES_COOKIE_NAME,
  GRAPHICS_SKIN_VARIANT_COOKIE_NAME,
  GRAPHICS_TIME_OF_DAY_COOKIE_NAME,
  getCookie,
  LOCALE_COOKIE_NAME,
  subscribeToCookieChanges,
  UI_COLOR_SCHEME_COOKIE_NAME,
} from 'app/utils/device';

export const CookieProvider = ({ children }: PropsWithChildren) => {
  const [cookies, setCookies] = useState<CookieContextType>({
    locale: 'en-US',
    skinVariant: 'default',
    timeOfDay: 'day',
    uiColorScheme: 'light',
    shouldUseLightLevelBadgesInDarkMode: false,
  });

  useEffect(() => {
    const updateCookies = async () => {
      const nextCookies: CookieContextType = {
        locale: 'en-US',
        skinVariant: 'default',
        timeOfDay: 'day',
        uiColorScheme: 'light',
        shouldUseLightLevelBadgesInDarkMode: false,
      };

      const allCookies: Record<keyof CookieContextType, string | null> = {
        locale: await getCookie(LOCALE_COOKIE_NAME),
        skinVariant: await getCookie(GRAPHICS_SKIN_VARIANT_COOKIE_NAME),
        timeOfDay: await getCookie(GRAPHICS_TIME_OF_DAY_COOKIE_NAME),
        uiColorScheme: await getCookie(UI_COLOR_SCHEME_COOKIE_NAME),
        shouldUseLightLevelBadgesInDarkMode: await getCookie(
          DARK_MODE_LIGHT_LEVEL_BADGES_COOKIE_NAME,
        ),
      };

      if (allCookies.locale) {
        nextCookies.locale = allCookies.locale as AvailableLocale;
      }
      if (allCookies.skinVariant) {
        nextCookies.skinVariant = allCookies.skinVariant as SkinVariant;
      }
      if (allCookies.timeOfDay) {
        nextCookies.timeOfDay = allCookies.timeOfDay as TimeOfDay;
      }
      if (allCookies.uiColorScheme) {
        nextCookies.uiColorScheme = allCookies.uiColorScheme as UIColorScheme;
      }
      if (allCookies.shouldUseLightLevelBadgesInDarkMode === 'true') {
        nextCookies.shouldUseLightLevelBadgesInDarkMode = true;
      }

      setCookies(nextCookies);
    };

    updateCookies();

    return subscribeToCookieChanges(() => {
      void updateCookies();
    });
  }, []);

  const value = useMemo(() => cookies, [cookies]);

  return <CookieContext value={value}>{children}</CookieContext>;
};
