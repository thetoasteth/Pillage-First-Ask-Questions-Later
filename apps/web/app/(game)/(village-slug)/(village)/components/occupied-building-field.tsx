import {
  type AnchorHTMLAttributes,
  type HTMLAttributes,
  use,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import type { BuildingEvent } from '@pillage-first/types/models/game-event';
import { BuildingIllustration } from 'app/(game)/(village-slug)/(village)/components/building-illustration';
import { BuildingUpgradeIndicator } from 'app/(game)/(village-slug)/(village)/components/building-upgrade-indicator';
import { useBuildingActions } from 'app/(game)/(village-slug)/(village)/hooks/use-building-actions';
import { useBuildingVirtualLevel } from 'app/(game)/(village-slug)/(village)/hooks/use-building-virtual-level';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import { useBuildingConstructionStatus } from 'app/(game)/(village-slug)/hooks/use-building-construction-error-bag';
import { BuildingUpgradeStatusContext } from 'app/(game)/(village-slug)/providers/building-upgrade-status-provider';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { useLongPress } from 'app/hooks/use-long-press';

const getOccupiedFieldSizeClassName = (
  buildingFieldId: number,
  buildingId: BuildingFieldType['buildingId'],
): string => {
  if (buildingFieldId <= 18) {
    // Larger feathered watercolor biome zones on the Resources valley
    return 'group relative size-20 lg:size-34 non-selectable';
  }
  if (buildingFieldId === 40) {
    // Compact gatehouse wall crest sitting directly on the perimeter gatehouse
    return 'group relative size-12 lg:size-18 non-selectable';
  }
  if (buildingId === 'MAIN_BUILDING') {
    // Main Building stands prominently as the village centerpiece
    return 'group relative size-23 lg:size-40 non-selectable';
  }
  // Proportional hand-painted village buildings inside the courtyard
  return 'group relative size-14 lg:size-24 non-selectable';
};

const noop = () => {};

type OccupiedBuildingFieldProps = {
  buildingField: BuildingFieldType;
};

type OccupiedBuildingFieldContentProps = {
  buildingField: BuildingFieldType;
  virtualLevel: number;
  currentBuildingFieldBuildingEvent: BuildingEvent | undefined;
  tab: string;
  isHovered?: boolean;
  onUpgrade?: () => void;
  linkProps?: AnchorHTMLAttributes<HTMLAnchorElement>;
} & HTMLAttributes<HTMLDivElement>;

const OccupiedBuildingFieldContent = ({
  buildingField,
  virtualLevel,
  currentBuildingFieldBuildingEvent,
  tab,
  isHovered = false,
  onUpgrade = noop,
  linkProps,
  ...props
}: OccupiedBuildingFieldContentProps) => {
  const { t } = useTranslation();

  const { id: buildingFieldId, buildingId, level } = buildingField;

  return (
    <div
      data-building-field-id={buildingFieldId}
      className={getOccupiedFieldSizeClassName(buildingFieldId, buildingId)}
      {...props}
    >
      <Link
        to={{
          pathname: `${buildingFieldId}`,
          search: `tab=${tab}`,
        }}
        aria-label={t('View {{building}} details', {
          building: t(`BUILDINGS.${buildingId}.NAME`),
        })}
        className="absolute inset-0 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-ring"
        {...linkProps}
      >
        <BuildingIllustration
          buildingId={buildingId}
          level={level}
          fieldId={buildingFieldId}
          className="size-full transition-transform duration-200 group-hover:scale-105"
        />
      </Link>
      <div className="absolute absolute-centering pointer-events-none z-20">
        <BuildingUpgradeIndicator
          isHovered={isHovered}
          buildingField={buildingField}
          nextLevel={virtualLevel + 1}
          buildingEvent={currentBuildingFieldBuildingEvent}
          onUpgrade={onUpgrade}
        />
      </div>
    </div>
  );
};

type OccupiedBuildingFieldActiveProps = {
  buildingField: BuildingFieldType;
  virtualLevel: number;
  currentBuildingFieldBuildingEvent: BuildingEvent | undefined;
  tab: string;
};

const OccupiedBuildingFieldActive = ({
  buildingField,
  virtualLevel,
  currentBuildingFieldBuildingEvent,
  tab,
}: OccupiedBuildingFieldActiveProps) => {
  const { isWiderThanLg } = use(VillageMapContext);
  const { id: buildingFieldId, buildingId } = buildingField;

  const { canUpgrade, variant } = useBuildingConstructionStatus(
    buildingId,
    virtualLevel,
    buildingFieldId,
  );

  const status = useMemo(
    () => ({ canUpgrade, errorBag: [], variant }),
    [canUpgrade, variant],
  );

  const { upgradeBuilding } = useBuildingActions(buildingId, buildingFieldId);

  const onLongPress = () => {
    if (canUpgrade) {
      upgradeBuilding();
    }
  };

  const longPress = useLongPress(onLongPress, 1000);

  const [isHovered, setIsHovered] = useState<boolean>(false);

  return (
    <BuildingUpgradeStatusContext value={status}>
      <OccupiedBuildingFieldContent
        buildingField={buildingField}
        virtualLevel={virtualLevel}
        currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
        tab={tab}
        onUpgrade={upgradeBuilding}
        linkProps={isWiderThanLg ? undefined : longPress}
        {...(isWiderThanLg
          ? {
              onMouseEnter: () => setIsHovered(true),
              onMouseLeave: () => setIsHovered(false),
              onFocus: () => setIsHovered(true),
              onBlur: (e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setIsHovered(false);
                }
              },
            }
          : {})}
        isHovered={isHovered}
      />
    </BuildingUpgradeStatusContext>
  );
};

export const OccupiedBuildingField = ({
  buildingField,
}: OccupiedBuildingFieldProps) => {
  const { t } = useTranslation();
  const { bookmarks } = use(VillageMapContext);
  const { buildingEventByFieldId } = use(CurrentVillageBuildingQueueContext);

  const { id: buildingFieldId, buildingId } = buildingField;
  const { virtualLevel } = useBuildingVirtualLevel(buildingFieldId);

  const buildingDefinition = getBuildingDefinition(buildingId);
  const isMaxLevel = buildingDefinition.maxLevel === virtualLevel;

  const tab = bookmarks[buildingId] ?? 'default';

  const currentBuildingFieldBuildingEvent =
    buildingEventByFieldId.get(buildingFieldId);

  const content = (
    <OccupiedBuildingFieldContent
      buildingField={buildingField}
      virtualLevel={virtualLevel}
      currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
      tab={tab}
    />
  );

  if (isMaxLevel) {
    const status = {
      canUpgrade: false,
      variant: 'blue' as const,
      errorBag: [t("Building can't be upgraded any further")],
    };

    return (
      <BuildingUpgradeStatusContext value={status}>
        {content}
      </BuildingUpgradeStatusContext>
    );
  }

  return (
    <OccupiedBuildingFieldActive
      buildingField={buildingField}
      virtualLevel={virtualLevel}
      currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
      tab={tab}
    />
  );
};
