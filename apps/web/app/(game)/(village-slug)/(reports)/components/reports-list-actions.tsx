import { clsx } from 'clsx';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReportListingDto } from '@pillage-first/types/dtos/report';
import type { ReportTag } from '@pillage-first/types/models/report';
import type { useReports } from 'app/(game)/(village-slug)/hooks/use-reports';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { Separator } from 'app/components/ui/separator';

type ReportsListActionsProps = {
  reports: Pick<ReportListingDto, 'id' | 'isRead' | 'isArchived'>[];
  updateReports: ReturnType<typeof useReports>['updateReports'];
  deleteReports: ReturnType<typeof useReports>['deleteReports'];
  onAction?: () => void;
  onDelete?: () => void;
  isPopoverActions?: boolean;
};

export const ReportsListActions = ({
  reports,
  updateReports,
  deleteReports,
  onAction,
  onDelete,
  isPopoverActions = false,
}: ReportsListActionsProps) => {
  const { t } = useTranslation();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const reportIds = reports.map(({ id }) => id);
  const canMarkAsRead = reports.some(({ isRead }) => !isRead);
  const canMarkAsUnread = reports.some(({ isRead }) => isRead);
  const canArchive = reports.some(({ isArchived }) => !isArchived);
  const canUnarchive = reports.some(({ isArchived }) => isArchived);
  const hasArchivedReports = reports.some(({ isArchived }) => isArchived);
  const needsDeleteConfirmation = reports.length > 1 || hasArchivedReports;
  const actionVariant = isPopoverActions ? 'ghost' : 'outline';
  const hasNonDeleteActions =
    canMarkAsRead || canMarkAsUnread || canArchive || canUnarchive;

  const updateSelectedReports = (tags: Partial<Record<ReportTag, boolean>>) => {
    updateReports({ reportIds, tags });
    onAction?.();
  };

  const executeDeleteReports = () => {
    deleteReports({ reportIds });
    onDelete?.();
    onAction?.();
  };

  const handleDeleteClick = () => {
    if (needsDeleteConfirmation) {
      setIsDeleteDialogOpen(true);
      return;
    }

    executeDeleteReports();
  };

  return (
    <>
      <div
        className={clsx(
          'flex',
          isPopoverActions ? 'flex-col' : 'flex-row flex-wrap gap-2',
        )}
      >
        {canMarkAsRead && (
          <Button
            aria-label={t('Read')}
            title={t('Read')}
            variant={actionVariant}
            className={clsx(isPopoverActions && 'justify-start')}
            onClick={() => updateSelectedReports({ read: true })}
            size={isPopoverActions ? 'default' : 'sm'}
          >
            {t('Read')}
          </Button>
        )}
        {canMarkAsUnread && (
          <Button
            aria-label={t('Unread')}
            title={t('Unread')}
            variant={actionVariant}
            className={clsx(isPopoverActions && 'justify-start')}
            onClick={() => updateSelectedReports({ read: false })}
            size={isPopoverActions ? 'default' : 'sm'}
          >
            {t('Unread')}
          </Button>
        )}
        {canArchive && (
          <Button
            aria-label={t('Archive')}
            title={t('Archive')}
            variant={actionVariant}
            className={clsx(isPopoverActions && 'justify-start')}
            onClick={() => updateSelectedReports({ archived: true })}
            size={isPopoverActions ? 'default' : 'sm'}
          >
            {t('Archive')}
          </Button>
        )}
        {canUnarchive && (
          <Button
            aria-label={t('Unarchive')}
            title={t('Unarchive')}
            variant={actionVariant}
            className={clsx(isPopoverActions && 'justify-start')}
            onClick={() => updateSelectedReports({ archived: false })}
            size={isPopoverActions ? 'default' : 'sm'}
          >
            {t('Unarchive')}
          </Button>
        )}
        {isPopoverActions && hasNonDeleteActions && (
          <Separator className="my-1" />
        )}
        <Button
          aria-label={t('Delete')}
          title={t('Delete')}
          variant={actionVariant}
          className={clsx(
            'text-destructive hover:text-destructive',
            isPopoverActions && 'justify-start',
          )}
          onClick={handleDeleteClick}
          size={isPopoverActions ? 'default' : 'sm'}
        >
          {t('Delete')}
        </Button>
      </div>
      {needsDeleteConfirmation && (
        <Dialog
          open={isDeleteDialogOpen}
          onOpenChange={setIsDeleteDialogOpen}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {reports.length === 1
                  ? t('Delete archived report?')
                  : t('Delete {{count}} reports?', { count: reports.length })}
              </DialogTitle>
              <DialogDescription>
                {hasArchivedReports
                  ? t(
                      'This includes archived reports. Deleted reports cannot be recovered.',
                    )
                  : t('Deleted reports cannot be recovered.')}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDeleteDialogOpen(false)}
              >
                {t('Cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setIsDeleteDialogOpen(false);
                  executeDeleteReports();
                }}
              >
                {t('Delete')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};
