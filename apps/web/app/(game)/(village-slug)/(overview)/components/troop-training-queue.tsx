import { type PropsWithChildren, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { TroopTrainingBuildingId } from '@pillage-first/types/models/building';
import { SectionContent } from 'app/(game)/(village-slug)/components/building-layout';
import { TroopTrainingTable } from 'app/(game)/(village-slug)/components/troop-training-table';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { Text } from 'app/components/text';

export type OverviewTrainingBuildingId =
  | TroopTrainingBuildingId
  | 'COMMAND_CENTER';

type TroopTrainingQueueProps = {
  buildingId: OverviewTrainingBuildingId;
};

export const TroopTrainingQueue = ({
  buildingId,
}: PropsWithChildren<TroopTrainingQueueProps>) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  const buildingField = useMemo(() => {
    return currentVillage.buildingFields.find(
      ({ buildingId: id }) => buildingId === id,
    );
  }, [currentVillage.buildingFields, buildingId]);

  const buildingName = t(`BUILDINGS.${buildingId}.NAME`);
  const tableBuildingId: TroopTrainingBuildingId =
    buildingId === 'COMMAND_CENTER' ? 'RESIDENCE' : buildingId;

  return (
    <SectionContent>
      {buildingField ? (
        <Text as="h3">
          <Link
            className="text-link hover:underline"
            to={`../village/${buildingField.id}`}
          >
            {buildingName}{' '}
            <span className="text-sm font-normal text-muted-foreground tabular-nums">
              ({t('Lv. {{level}}', { level: buildingField.level })})
            </span>
          </Link>
        </Text>
      ) : (
        <Text as="h3">{buildingName}</Text>
      )}
      {!buildingField && (
        <Text className="text-sm text-muted-foreground">
          {t(
            'You need to build the {{buildingName}} before you can train troops.',
            { buildingName },
          )}
        </Text>
      )}
      {buildingField && <TroopTrainingTable buildingId={tableBuildingId} />}
    </SectionContent>
  );
};
