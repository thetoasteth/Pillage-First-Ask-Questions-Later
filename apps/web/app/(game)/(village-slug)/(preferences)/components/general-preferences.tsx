import { Suspense, use, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  UIColorScheme,
  VillageSort,
} from '@pillage-first/types/models/preferences';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { PocketSyncSettingsSection } from 'app/(game)/(village-slug)/components/pocket-sync-indicator';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Label } from 'app/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { Separator } from 'app/components/ui/separator';
import { Switch } from 'app/components/ui/switch';
import type { AvailableLocale } from 'app/localization/i18n';
import { loadAppTranslations } from 'app/localization/loaders/app';
import { CookieContext } from 'app/providers/cookie-context';
import {
  DARK_MODE_LIGHT_LEVEL_BADGES_COOKIE_NAME,
  LOCALE_COOKIE_NAME,
  setCookie,
  UI_COLOR_SCHEME_COOKIE_NAME,
} from 'app/utils/device';
import { NavigationSettings } from './navigation-settings';
import { ReportGenerationSettings } from './report-generation-settings';

export const GeneralPreferences = () => {
  const { t, i18n } = useTranslation();
  const { updatePreference, preferences } = usePreferences();
  const { locale, uiColorScheme, shouldUseLightLevelBadgesInDarkMode } =
    use(CookieContext);
  const idPrefix = useId();

  const colorSchemeId = `${idPrefix}-color-scheme`;
  const lightLevelBadgesId = `${idPrefix}-light-level-badges`;
  const localeId = `${idPrefix}-locale`;
  const villageSortId = `${idPrefix}-village-sort`;
  const developerConsoleId = `${idPrefix}-developer-console`;

  return (
    <Section>
      <PocketSyncSettingsSection />
      <SectionContent>
        <Text
          as="h2"
          className="transition-colors"
        >
          {t('Appearance')}
        </Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <Label
              htmlFor={colorSchemeId}
              className="text-sm font-semibold"
            >
              {t('UI color scheme')}
            </Label>
            <span className="text-sm text-muted-foreground">
              {t('Select a light or dark theme for the interface appearance.')}
            </span>
          </div>
          <div className="flex shrink-0 items-center">
            <Select
              value={uiColorScheme}
              onValueChange={async (value: UIColorScheme) => {
                await setCookie(UI_COLOR_SCHEME_COOKIE_NAME, value);
              }}
            >
              <SelectTrigger id={colorSchemeId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">{t('Light')}</SelectItem>
                <SelectItem value="dark">{t('Dark')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {uiColorScheme === 'dark' && (
          <>
            <Separator orientation="horizontal" />
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-1 flex-col gap-1">
                <Label
                  htmlFor={lightLevelBadgesId}
                  className="text-sm font-semibold"
                >
                  {t('White map level badges')}
                </Label>
                <span className="text-sm text-muted-foreground">
                  {t(
                    'Use white level badge circles on the Resources and Village views while in dark mode.',
                  )}
                </span>
              </div>
              <div className="flex shrink-0 items-center">
                <Switch
                  id={lightLevelBadgesId}
                  checked={shouldUseLightLevelBadgesInDarkMode}
                  onCheckedChange={async (checked) => {
                    await setCookie(
                      DARK_MODE_LIGHT_LEVEL_BADGES_COOKIE_NAME,
                      checked ? 'true' : 'false',
                    );
                  }}
                />
              </div>
            </div>
          </>
        )}
      </SectionContent>
      <Separator orientation="horizontal" />
      <SectionContent>
        <Text
          as="h2"
          className="transition-colors"
        >
          {t('Localization')}
        </Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <Label
              htmlFor={localeId}
              className="text-sm font-semibold"
            >
              {t('Locale')}
            </Label>
            <span className="text-sm text-muted-foreground">
              {t(
                'Select your preferred language. Only English is currently available.',
              )}
            </span>
          </div>
          <div className="flex shrink-0 items-center">
            <Select
              disabled
              value={locale}
              onValueChange={async (value: AvailableLocale) => {
                await setCookie(LOCALE_COOKIE_NAME, value);
                await loadAppTranslations(value);
                await i18n.changeLanguage(value);
              }}
            >
              <SelectTrigger id={localeId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en-US">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionContent>
      <Separator orientation="horizontal" />
      <SectionContent>
        <Text
          as="h2"
          className="transition-colors"
        >
          {t('Display')}
        </Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <Label
              htmlFor={villageSortId}
              className="text-sm font-semibold"
            >
              {t('Sort villages by')}
            </Label>
            <span className="text-sm text-muted-foreground">
              {t('Choose the order used in the village select.')}
            </span>
          </div>
          <div className="flex shrink-0 items-center">
            <Select
              value={preferences.villageSort}
              onValueChange={(value: VillageSort) => {
                updatePreference({
                  preferenceName: 'villageSort',
                  value,
                });
              }}
            >
              <SelectTrigger id={villageSortId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alphabetic">{t('Alphabetic')}</SelectItem>
                <SelectItem value="populationAsc">
                  {t('Population - ascending')}
                </SelectItem>
                <SelectItem value="populationDesc">
                  {t('Population - descending')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionContent>
      <Separator orientation="horizontal" />
      <SectionContent>
        <Text
          as="h2"
          className="transition-colors"
        >
          {t('Functionality')}
        </Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-semibold text-foreground">
              {t('Report generation')}
            </span>
            <span className="text-sm text-muted-foreground">
              {t('Choose which reports to generate across all your villages.')}
            </span>
          </div>
          <div className="flex shrink-0 items-center">
            <Suspense
              fallback={
                <Button
                  size="sm"
                  variant="outline"
                  disabled
                >
                  {t('Report generation')}
                </Button>
              }
            >
              <ReportGenerationSettings />
            </Suspense>
          </div>
        </div>
        <Separator orientation="horizontal" />
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-semibold text-foreground">
              {t('Navigation settings')}
            </span>
            <span className="text-sm text-muted-foreground">
              {t(
                'Configure automatic navigation after building upgrades, unit research, unit improvements and sending units.',
              )}
            </span>
          </div>
          <div className="flex shrink-0 items-center">
            <NavigationSettings />
          </div>
        </div>
      </SectionContent>
      <Separator orientation="horizontal" />
      <SectionContent>
        <Text
          as="h2"
          className="transition-colors"
        >
          {t('Development tooling')}
        </Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <Label
              htmlFor={developerConsoleId}
              className="text-sm font-semibold"
            >
              {t('Developer console')}
            </Label>
            <span className="text-sm text-muted-foreground">
              {t('Enables the developer console button.')}
            </span>
          </div>
          <div className="flex shrink-0 items-center">
            <Switch
              id={developerConsoleId}
              onCheckedChange={() =>
                updatePreference({
                  preferenceName: 'isDeveloperToolsConsoleEnabled',
                  value: !preferences.isDeveloperToolsConsoleEnabled,
                })
              }
              checked={preferences.isDeveloperToolsConsoleEnabled}
            />
          </div>
        </div>
      </SectionContent>
    </Section>
  );
};
