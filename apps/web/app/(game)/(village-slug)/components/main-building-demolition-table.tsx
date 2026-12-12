import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { IoIosArrowRoundForward } from 'react-icons/io';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCancelDemolition } from 'app/(game)/(village-slug)/hooks/use-cancel-demolition';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useDialog } from 'app/hooks/use-dialog';

export const MainBuildingDemolitionTable = () => {
  const { t } = useTranslation();
  const {
    isOpen: isCancelDemolitionDialogOpen,
    toggleModal: toggleCancelDemolitionDialog,
    openModal,
    closeModal,
    data,
  } = useDialog<{ eventId: number }>();
  const { buildingDowngradeEvents } = use(CurrentVillageBuildingQueueContext);
  const { mutate: cancelDemolition } = useCancelDemolition();

  const hasDemolitionEvents = buildingDowngradeEvents.length > 0;
  const eventIdToBeCancelled = data?.eventId;

  const onDemolitionCancel = (eventId: number) => {
    openModal({ eventId });
  };

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell className="text-left">
              {t('Building')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Level')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Duration')}
            </TableHeaderCell>
            <TableHeaderCell className="w-20 text-right whitespace-nowrap">
              {t('Actions')}
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {hasDemolitionEvents &&
            buildingDowngradeEvents.map((event) => {
              const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);

              return (
                <TableRow key={event.id}>
                  <TableCell className="text-left font-medium">
                    {buildingName}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    {event.previousLevel}{' '}
                    <IoIosArrowRoundForward className="inline" /> {event.level}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Countdown endsAt={event.startsAt + event.duration} />
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      aria-label={t('Cancel {{buildingName}} demolition', {
                        buildingName,
                      })}
                      onClick={() => onDemolitionCancel(event.id)}
                      size="sm"
                      variant="outline"
                    >
                      {t('Cancel')}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          {!hasDemolitionEvents && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={4}
                className="py-6 text-center text-muted-foreground"
              >
                {t('No demolition is currently taking place')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {eventIdToBeCancelled && (
        <Dialog
          open={isCancelDemolitionDialogOpen}
          onOpenChange={toggleCancelDemolitionDialog}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('Cancel demolition')}</DialogTitle>
              <DialogDescription>
                {t('Are you sure you want to cancel this demolition?')}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-4">
              <Button
                variant="outline"
                type="button"
                onClick={closeModal}
              >
                {t('Cancel')}
              </Button>
              <Button
                onClick={() => {
                  cancelDemolition();
                  closeModal();
                }}
              >
                {t('Confirm')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </OverflowContainer>
  );
};
