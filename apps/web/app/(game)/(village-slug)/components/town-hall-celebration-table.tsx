import { useTranslation } from 'react-i18next';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useActiveCelebration } from 'app/(game)/(village-slug)/hooks/use-active-celebration';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

export const TownHallCelebrationTable = () => {
  const { t } = useTranslation();
  const celebration = useActiveCelebration();

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell className="text-left">
              {t('Celebration')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right whitespace-nowrap">
              {t('Remaining time')}
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {celebration ? (
            <TableRow>
              <TableCell className="text-left font-medium">
                {celebration.celebrationType === 'small'
                  ? t('Small Celebration')
                  : t('Large Celebration')}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Countdown endsAt={celebration.endsAt} />
              </TableCell>
            </TableRow>
          ) : (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={2}
                className="py-6 text-center text-muted-foreground"
              >
                {t('No celebrations are currently active')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
