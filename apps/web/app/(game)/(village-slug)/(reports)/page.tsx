import { useTranslation } from 'react-i18next';
import {
  ALL_REPORT_FILTERS,
  ReportFilters,
} from 'app/(game)/(village-slug)/(reports)/components/report-filters';
import { ReportsList } from 'app/(game)/(village-slug)/(reports)/components/reports-list';
import { ReportsListHeader } from 'app/(game)/(village-slug)/(reports)/components/reports-list-header';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { useUnreadReportCount } from 'app/(game)/(village-slug)/hooks/use-unread-report-count';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { useIntl } from 'app/hooks/use-intl';
import { useFilteredReports } from './hooks/use-filtered-reports';

const ReportsPage = () => {
  const { formatNumber } = useIntl();
  const pageTitleSuffix = useGamePageTitleSuffix();

  const { t } = useTranslation();
  const unreadReportCount = useUnreadReportCount();
  const {
    scope,
    reports,
    updateReports,
    deleteReports,
    reportFilters,
    onReportFiltersChange,
    page,
    handlePageChange,
    navigateToTab,
  } = useFilteredReports();

  const unreadReportIds = reports
    .filter(({ isRead }) => !isRead)
    .map(({ id }) => id);
  const isFiltered = reportFilters.length < ALL_REPORT_FILTERS.length;

  const title = `${t('Reports')} | ${pageTitleSuffix}`;

  return (
    <PageContents>
      <title>{title}</title>
      <Section>
        <SectionContent>
          <SectionHeader title={<Text as="h1">{t('Reports')}</Text>}>
            <InformationPopover ariaLabel={t('Reports')}>
              <Text>
                {t(
                  'Review categorized in-game reports across all villages, archived reports and the current village.',
                )}
              </Text>
            </InformationPopover>
          </SectionHeader>
        </SectionContent>
        <SectionContent>
          <Tabs
            value={scope}
            onValueChange={navigateToTab}
          >
            <TabList>
              <Tab value="global">{t('All')}</Tab>
              <Tab value="unread">
                <span>{t('Unread')}</span>
                {unreadReportCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-1.5 tabular-nums"
                  >
                    {formatNumber(unreadReportCount)}
                  </Badge>
                )}
              </Tab>
              <Tab value="archived">{t('Archived')}</Tab>
              <Tab value="village">{t('This village')}</Tab>
            </TabList>
            <TabPanel value={scope}>
              <Section>
                <SectionContent>
                  <ReportsListHeader scope={scope} />
                  <div className="flex flex-wrap items-center gap-2">
                    <ReportFilters
                      reportFilters={reportFilters}
                      onChange={onReportFiltersChange}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={unreadReportIds.length === 0}
                      onClick={() =>
                        updateReports({
                          reportIds: unreadReportIds,
                          tags: { read: true },
                        })
                      }
                    >
                      {unreadReportIds.length > 0
                        ? t('Mark all as read ({{count}})', {
                            count: unreadReportIds.length,
                          })
                        : t('Mark all as read')}
                    </Button>
                  </div>
                </SectionContent>
                <SectionContent>
                  <ReportsList
                    reports={reports}
                    page={page}
                    isFiltered={isFiltered}
                    onResetFilters={() =>
                      onReportFiltersChange(ALL_REPORT_FILTERS)
                    }
                    updateReports={updateReports}
                    deleteReports={deleteReports}
                    handlePageChange={handlePageChange}
                  />
                </SectionContent>
              </Section>
            </TabPanel>
          </Tabs>
        </SectionContent>
      </Section>
    </PageContents>
  );
};

export default ReportsPage;
