import { useTranslation } from 'react-i18next';
import { calculateGatherersHutGatheringResources } from '@pillage-first/game-assets/utils/gatherers-hut';
import { getTroopAmount } from '@pillage-first/types/models/troop';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

export const GatherersHutGatheringExpeditionTable = () => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { eventsByType: gatheringExpeditionEvents } = useEventsByType(
    'gatherersHutGatheringTrip',
  );

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell className="text-left">
              {t('Party')}
            </TableHeaderCell>
            <TableHeaderCell className="text-left">
              {t('Expected resources')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Returns in')}
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {gatheringExpeditionEvents.map((event) => {
            const troopAmount = getTroopAmount(event.troops);

            return (
              <TableRow key={event.id}>
                <TableCell className="text-left font-medium whitespace-nowrap tabular-nums">
                  {formatNumber(troopAmount)}
                </TableCell>
                <TableCell className="text-left">
                  <span className="inline-flex flex-wrap gap-2">
                    <Resources
                      resources={calculateGatherersHutGatheringResources(
                        troopAmount,
                      )}
                    />
                  </span>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <Countdown endsAt={event.resolvesAt} />
                </TableCell>
              </TableRow>
            );
          })}
          {gatheringExpeditionEvents.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={3}
                className="py-6 text-center text-muted-foreground"
              >
                {t('No gathering expeditions are currently active')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
