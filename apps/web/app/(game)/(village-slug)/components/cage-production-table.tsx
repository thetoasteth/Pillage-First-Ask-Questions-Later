import { useTranslation } from 'react-i18next';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import type {
  CageProductionBatch,
  CageProductionEventType,
} from 'app/(game)/(village-slug)/hooks/use-cage-production-queue';
import { Icon } from 'app/components/icon';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useIntl } from 'app/hooks/use-intl';

type CageProductionTableProps = {
  type: CageProductionEventType;
  batches: CageProductionBatch[];
};

export const CageProductionTable = ({
  type,
  batches,
}: CageProductionTableProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const isAnimalCage = type === 'animalCageProduction';

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell className="text-left">{t('Item')}</TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Amount')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Ready in')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Next in')}
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {batches.map(({ batchId, amount, resolvesAt, nextAt }) => (
            <TableRow key={batchId}>
              <TableCell className="text-left font-medium">
                <span className="inline-flex gap-2 items-center">
                  <Icon
                    className="size-5 shrink-0"
                    type="trapperCapacity"
                  />
                  {isAnimalCage
                    ? t('ITEMS.ANIMAL_CAGE.NAME', { count: amount })
                    : t('Trapper cages')}
                </span>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                {formatNumber(amount)}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Countdown endsAt={resolvesAt} />
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Countdown endsAt={nextAt} />
              </TableCell>
            </TableRow>
          ))}
          {batches.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={4}
                className="py-6 text-center text-muted-foreground"
              >
                {isAnimalCage
                  ? t('No animal cages are currently being built')
                  : t('No Trapper cages are currently being built')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
