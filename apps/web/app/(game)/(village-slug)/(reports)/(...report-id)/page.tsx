import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuEllipsis } from 'react-icons/lu';
import { useLocation, useNavigate } from 'react-router';
import {
  isAdventureReport,
  isBattleReport,
  isGatheringExpeditionReport,
  isHuntingPartyReport,
  isMovementReport,
  isScheduledConstructionCancellationReport,
  isScoutingReport,
  isTradeReport,
  isUnitImprovementReport,
  isUnitResearchReport,
  isVillageFoundedReport,
} from '@pillage-first/utils/guards/report';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/(reports)/(...report-id)/+types/page';
import {
  AdventureHeroTable,
  AdventureReportTable,
  BattleReportTables,
  GatheringExpeditionReportTable,
  HuntingPartyReportTable,
  MovementReportTable,
  Report,
  ReportHeader,
  ScheduledConstructionCancellationReportTable,
  ScoutingReportTables,
  TradeReportTable,
  UnitImprovementReportTable,
  UnitResearchReportTable,
  VillageFoundedReportTable,
} from 'app/(game)/(village-slug)/components/report';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { ReportsListActions } from '../components/reports-list-actions';
import { useAdjacentReports } from '../hooks/use-adjacent-reports';
import { useFilteredReports } from '../hooks/use-filtered-reports';
import {
  ReportNavigationButtons,
  ReportsBackButton,
} from './components/report-navigation';
import { useReport } from './hooks/use-report';

const isInteractiveElement = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
};

const ReportPage = ({ params }: Route.ComponentProps) => {
  const pageTitleSuffix = useGamePageTitleSuffix();
  const { reportId: reportIdParam } = params;
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [isActionsOpen, setIsActionsOpen] = useState(false);

  const reportId = Number.parseInt(reportIdParam, 10);
  const { reports, updateReports, deleteReports } = useFilteredReports();
  const { report } = useReport(reportId);
  const {
    previousReportId,
    nextReportId,
    previousUnreadReportId,
    nextUnreadReportId,
  } = useAdjacentReports(reportId, reports);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isInteractiveElement(event.target) ||
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [data-slot="popover-content"]',
        ) !== null
      ) {
        return;
      }

      if (event.key === 'ArrowLeft' && nextReportId !== null) {
        event.preventDefault();
        navigate({
          pathname: `../reports/${nextReportId}`,
          search: location.search,
        });
      } else if (event.key === 'ArrowRight' && previousReportId !== null) {
        event.preventDefault();
        navigate({
          pathname: `../reports/${previousReportId}`,
          search: location.search,
        });
      } else if (event.key === 'Escape') {
        event.preventDefault();
        navigate({
          pathname: '../reports',
          search: location.search,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previousReportId, nextReportId, location.search, navigate]);

  const title = `${t('Report - {{reportId}}', { reportId })} | ${pageTitleSuffix}`;

  if (!report) {
    return (
      <PageContents>
        <title>{title}</title>
        <div className="flex flex-col gap-2">
          <Text as="h1">{t('Report not found')}</Text>
          <Text>
            {t(
              'This report could not be found. It may have been deleted or is no longer available.',
            )}
          </Text>
        </div>
        <div className="flex justify-start">
          <ReportsBackButton />
        </div>
      </PageContents>
    );
  }

  const handleAfterDelete = () => {
    const targetReportId = nextReportId ?? previousReportId;
    navigate({
      pathname:
        targetReportId !== null ? `../reports/${targetReportId}` : '../reports',
      search: location.search,
    });
  };

  const actionsPopover = (
    <Popover
      open={isActionsOpen}
      onOpenChange={setIsActionsOpen}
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
          onAction={() => setIsActionsOpen(false)}
          onDelete={handleAfterDelete}
          isPopoverActions
        />
      </PopoverContent>
    </Popover>
  );

  return (
    <PageContents>
      <title>{title}</title>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          <ReportsBackButton />
        </div>
        <ReportNavigationButtons
          previousReportId={previousReportId}
          nextReportId={nextReportId}
          previousUnreadReportId={previousUnreadReportId}
          nextUnreadReportId={nextUnreadReportId}
        />
        {actionsPopover}
      </div>
      <Report report={report}>
        <ReportHeader />
        {isBattleReport(report) && <BattleReportTables />}
        {isAdventureReport(report) && (
          <>
            <AdventureHeroTable />
            <AdventureReportTable />
          </>
        )}
        {isTradeReport(report) && <TradeReportTable />}
        {isScoutingReport(report) && <ScoutingReportTables />}
        {isMovementReport(report) && <MovementReportTable />}
        {isHuntingPartyReport(report) && <HuntingPartyReportTable />}
        {isGatheringExpeditionReport(report) && (
          <GatheringExpeditionReportTable />
        )}
        {isUnitResearchReport(report) && <UnitResearchReportTable />}
        {isUnitImprovementReport(report) && <UnitImprovementReportTable />}
        {isVillageFoundedReport(report) && <VillageFoundedReportTable />}
        {isScheduledConstructionCancellationReport(report) && (
          <ScheduledConstructionCancellationReportTable />
        )}
      </Report>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          <ReportsBackButton />
        </div>
        <ReportNavigationButtons
          previousReportId={previousReportId}
          nextReportId={nextReportId}
          previousUnreadReportId={previousUnreadReportId}
          nextUnreadReportId={nextUnreadReportId}
        />
      </div>
    </PageContents>
  );
};

export default ReportPage;
