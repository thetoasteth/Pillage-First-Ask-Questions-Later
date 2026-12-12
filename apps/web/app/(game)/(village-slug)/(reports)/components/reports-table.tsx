import { clsx } from 'clsx';
import { use, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuEllipsis } from 'react-icons/lu';
import { Link, useLocation } from 'react-router';
import type { ReportListingDto } from '@pillage-first/types/dtos/report';
import type { BaseReport } from '@pillage-first/types/models/report';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import type { useReports } from 'app/(game)/(village-slug)/hooks/use-reports';
import {
  formatCompactTimestamp,
  formatFullTimestamp,
} from 'app/(game)/(village-slug)/utils/format-compact-timestamp';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Checkbox } from 'app/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { CookieContext } from 'app/providers/cookie-context';
import { getReportSubject } from '../utils/report-subject';
import { ReportsListActions } from './reports-list-actions';

type ReportRowActionsPopoverProps = {
  report: ReportListingDto;
  updateReports: ReturnType<typeof useReports>['updateReports'];
  deleteReports: ReturnType<typeof useReports>['deleteReports'];
};

const ReportRowActionsPopover = ({
  report,
  updateReports,
  deleteReports,
}: ReportRowActionsPopoverProps) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger
        render={
          <Button
            aria-label={t('Actions')}
            title={t('Actions')}
            variant="outline"
            size="sm"
          >
            <LuEllipsis />
          </Button>
        }
      />
      <PopoverContent
        align="end"
        className="w-auto rounded-lg p-1 shadow-xl"
        side="bottom"
      >
        <ReportsListActions
          reports={[report]}
          updateReports={updateReports}
          deleteReports={deleteReports}
          onAction={() => setOpen(false)}
          isPopoverActions
        />
      </PopoverContent>
    </Popover>
  );
};

type ReportsTableProps = {
  reports: ReportListingDto[];
  hasReports: boolean;
  isFiltered?: boolean;
  onResetFilters?: () => void;
  selectedReportIds: BaseReport['id'][];
  allVisibleReportsSelected: boolean;
  onToggleReport: (reportId: BaseReport['id']) => void;
  onToggleVisibleReports: () => void;
  updateReports: ReturnType<typeof useReports>['updateReports'];
  deleteReports: ReturnType<typeof useReports>['deleteReports'];
  clearSelectedReports: () => void;
};

export const ReportsTable = ({
  reports,
  hasReports,
  isFiltered = false,
  onResetFilters,
  selectedReportIds,
  allVisibleReportsSelected,
  onToggleReport,
  onToggleVisibleReports,
  updateReports,
  deleteReports,
  clearSelectedReports,
}: ReportsTableProps) => {
  const { t } = useTranslation();
  const location = useLocation();
  const { locale } = use(CookieContext);
  const hasSelectedReports = selectedReportIds.length > 0;

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell className="w-10 px-2">
              <Checkbox
                aria-label={t('Select all visible reports')}
                checked={allVisibleReportsSelected}
                onCheckedChange={onToggleVisibleReports}
              />
            </TableHeaderCell>
            {hasSelectedReports ? (
              <TableHeaderCell
                colSpan={3}
                className="text-left"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {t('{{count}} selected', {
                      count: selectedReportIds.length,
                    })}
                  </span>
                  <ReportsListActions
                    reports={reports.filter(({ id }) =>
                      selectedReportIds.includes(id),
                    )}
                    updateReports={updateReports}
                    deleteReports={deleteReports}
                    onAction={clearSelectedReports}
                  />
                </div>
              </TableHeaderCell>
            ) : (
              <>
                <TableHeaderCell className="text-left">
                  {t('Subject')}
                </TableHeaderCell>
                <TableHeaderCell className="w-18 text-right">
                  {t('Date')}
                </TableHeaderCell>
                <TableHeaderCell
                  aria-label={t('Actions')}
                  className="w-12 px-2 text-right"
                />
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {reports.map((report) => {
            const subject = getReportSubject(report, t);

            return (
              <TableRow key={report.id}>
                <TableCell className="px-2">
                  <Checkbox
                    aria-label={t('Select report: {{subject}}', { subject })}
                    checked={selectedReportIds.includes(report.id)}
                    onCheckedChange={() => onToggleReport(report.id)}
                  />
                </TableCell>
                <TableCell className="text-left">
                  <Link
                    className="hover:underline"
                    to={{
                      pathname: `../reports/${report.id}`,
                      search: location.search,
                    }}
                  >
                    <Text
                      as="span"
                      className={clsx(
                        'inline-flex items-center gap-2 text-sm leading-snug',
                        report.isRead
                          ? 'text-foreground font-normal'
                          : 'text-link font-semibold',
                      )}
                    >
                      {report.isArchived && (
                        <Icon
                          type="archived"
                          className="shrink-0"
                        />
                      )}
                      <Icon
                        type={report.outcome}
                        className="shrink-0"
                      />

                      <span>{subject}</span>
                    </Text>
                  </Link>
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                  <span
                    className="cursor-default"
                    data-tooltip-content={formatFullTimestamp(
                      report.timestamp,
                      locale,
                    )}
                    data-tooltip-id="general-tooltip"
                  >
                    {formatCompactTimestamp(report.timestamp, locale)}
                  </span>
                </TableCell>
                <TableCell className="px-2 text-right whitespace-nowrap">
                  <ReportRowActionsPopover
                    report={report}
                    updateReports={updateReports}
                    deleteReports={deleteReports}
                  />
                </TableCell>
              </TableRow>
            );
          })}
          {!hasReports && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={4}
                className="py-6 text-center text-muted-foreground"
              >
                <div className="flex flex-col items-center justify-center gap-2">
                  <span>
                    {isFiltered
                      ? t('No reports match your current filters.')
                      : t('No reports found yet.')}
                  </span>
                  {isFiltered && onResetFilters && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onResetFilters}
                    >
                      {t('Reset filters')}
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
