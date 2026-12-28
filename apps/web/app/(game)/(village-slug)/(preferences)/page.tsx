import { useTranslation } from 'react-i18next';
import { GeneralPreferences } from 'app/(game)/(village-slug)/(preferences)/components/general-preferences';
import { NotificationPreferences } from 'app/(game)/(village-slug)/(preferences)/components/notification-preferences';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = ['default', 'notifications'];

const PreferencesPage = () => {
  const pageTitleSuffix = useGamePageTitleSuffix();

  const { t } = useTranslation();

  const { tabIndex, navigateToTab } = useTabParam(tabs);

  const title = `${t('Preferences')} | ${pageTitleSuffix}`;

  return (
    <PageContents>
      <title>{title}</title>
      <SectionHeader title={<Text as="h1">{t('Preferences')}</Text>}>
        <InformationPopover ariaLabel={t('Preferences')}>
          <Text>
            {t(
              'Adjust gameplay, appearance, localization, accessibility, display, notification, report generation and navigation preferences.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <Tabs
        value={tabs[tabIndex] ?? 'default'}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          <Tab value="default">{t('General')}</Tab>
          <Tab value="notifications">{t('Notifications')}</Tab>
        </TabList>
        <TabPanel value="default">
          <GeneralPreferences />
        </TabPanel>
        <TabPanel value="notifications">
          <NotificationPreferences />
        </TabPanel>
      </Tabs>
    </PageContents>
  );
};

export default PreferencesPage;
