import { useRef } from 'react';
import type { ReportListingDto } from '@pillage-first/types/dtos/report';

type AdjacentReportsSnapshot = {
  reportId: number;
  previousReportId: number | null;
  nextReportId: number | null;
  previousUnreadReportId: number | null;
  nextUnreadReportId: number | null;
};

export const useAdjacentReports = (
  currentReportId: number,
  reports: ReportListingDto[],
) => {
  const lastKnownSnapshotRef = useRef<AdjacentReportsSnapshot | null>(null);

  const currentIndex = reports.findIndex(
    (report: ReportListingDto) => report.id === currentReportId,
  );

  const findPreviousUnreadReportId = (endIndex: number) => {
    for (let index = endIndex - 1; index >= 0; index -= 1) {
      const report = reports[index];

      if (!report.isRead) {
        return report.id;
      }
    }

    return null;
  };

  const findNextUnreadReportId = (startIndex: number) => {
    for (let index = startIndex; index < reports.length; index += 1) {
      const report = reports[index];

      if (!report.isRead) {
        return report.id;
      }
    }

    return null;
  };

  if (currentIndex === -1) {
    const previousSnapshot = lastKnownSnapshotRef.current;

    if (previousSnapshot && previousSnapshot.reportId === currentReportId) {
      const reportById = new Map(reports.map((report) => [report.id, report]));
      const keepIfPresent = (id: number | null) =>
        id !== null && reportById.has(id) ? id : null;
      const keepIfUnread = (id: number | null) => {
        if (id === null) {
          return null;
        }
        const report = reportById.get(id);
        return report && !report.isRead ? id : null;
      };

      return {
        previousReportId: keepIfPresent(previousSnapshot.previousReportId),
        nextReportId: keepIfPresent(previousSnapshot.nextReportId),
        previousUnreadReportId: keepIfUnread(
          previousSnapshot.previousUnreadReportId,
        ),
        nextUnreadReportId: keepIfUnread(previousSnapshot.nextUnreadReportId),
      };
    }

    return {
      previousReportId: null,
      nextReportId: null,
      previousUnreadReportId: null,
      nextUnreadReportId: findNextUnreadReportId(0),
    };
  }

  const adjacentReports = {
    previousReportId: currentIndex > 0 ? reports[currentIndex - 1].id : null,
    nextReportId:
      currentIndex < reports.length - 1 ? reports[currentIndex + 1].id : null,
    previousUnreadReportId: findPreviousUnreadReportId(currentIndex),
    nextUnreadReportId: findNextUnreadReportId(currentIndex + 1),
  };

  lastKnownSnapshotRef.current = {
    reportId: currentReportId,
    ...adjacentReports,
  };

  return adjacentReports;
};
