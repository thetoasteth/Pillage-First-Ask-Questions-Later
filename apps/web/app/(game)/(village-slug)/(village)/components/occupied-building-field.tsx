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
    return 'group relative pointer-events-none size-16 sm:size-20 lg:size-34 non-selectable';
  }
  if (buildingFieldId === 40) {
    // Compact gatehouse wall crest sitting directly on the perimeter gatehouse
    return 'group relative pointer-events-none size-10 sm:size-12 lg:size-18 non-selectable';
  }
  if (buildingId === 'MAIN_BUILDING') {
    // Main Building stands prominently as the village centerpiece
    return 'group relative pointer-events-none size-18 sm:size-23 lg:size-40 non-selectable';
  }
  // Proportional illustrated village buildings inside the courtyard
  return 'group relative pointer-events-none size-11 sm:size-14 lg:size-24 non-selectable';
};

const getLinkHitboxClassName = (
  buildingFieldId: number,
  buildingId: BuildingFieldType['buildingId'],
): string => {
  if (buildingFieldId === 40) {
    return 'absolute inset-0 rounded-full pointer-events-auto focus:outline-hidden focus:ring-2 focus:ring-ring';
  }
  if (buildingFieldId <= 18) {
    return 'absolute inset-[10%] rounded-full pointer-events-auto focus:outline-hidden focus:ring-2 focus:ring-ring';
  }
  if (buildingId === 'MAIN_BUILDING') {
    // Keep clickable hitbox on the castle silhouette so upper-corner sky never blocks adjacent plots
    return 'absolute inset-x-[15%] top-[18%] bottom-[8%] rounded-3xl pointer-events-auto focus:outline-hidden focus:ring-2 focus:ring-ring';
  }
  return 'absolute inset-x-[8%] top-[10%] bottom-[4%] rounded-2xl pointer-events-auto focus:outline-hidden focus:ring-2 focus:ring-ring';
};

const getBadgePositionClassName = (
  buildingFieldId: number,
  buildingId: BuildingFieldType['buildingId'],
): string => {
  if (buildingFieldId === 40) {
    // Keep wall level centered directly on the compact gatehouse crest
    return 'absolute absolute-centering pointer-events-none z-20';
  }
  if (buildingFieldId <= 18) {
    // Anchor on the lower-right edge of each resource patch without spilling into neighbors
    return 'absolute right-3.5 bottom-3.5 lg:right-7 lg:bottom-7 pointer-events-none z-20';
  }
  if (buildingId === 'MAIN_BUILDING') {
    // Sit beside the lower-right turret base so slot 36's roof never clips the badge
    return 'absolute right-2.5 bottom-7.5 lg:right-4.5 lg:bottom-13 pointer-events-none z-20';
  }
  if (buildingId === 'CRANNY') {
    // Rest on the right grassy mound slope so the cellar entrance stays unobstructed
    return 'absolute right-1.5 bottom-2.5 lg:right-2.5 lg:bottom-4 pointer-events-none z-20';
  }
  // Anchor cleanly at the bottom-right base of village buildings
  return 'absolute right-1.5 bottom-1.5 lg:right-2.5 lg:bottom-2.5 pointer-events-none z-20';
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
  const buildingName = t(`BUILDINGS.${buildingId}.NAME`);

  return (
    <div
      className={getOccupiedFieldSizeClassName(buildingFieldId, buildingId)}
      {...props}
    >
      <BuildingIllustration
        buildingId={buildingId}
        level={level}
        fieldId={buildingFieldId}
        className={
          buildingFieldId <= 18
            ? 'pointer-events-none size-full transition-[filter] duration-200 group-hover:brightness-[1.08]'
            : 'pointer-events-none size-full transition-[filter] duration-200 group-hover:brightness-[1.06] group-hover:drop-shadow-[0_0_8px_rgba(254,243,199,0.4)]'
        }
      />
      <Link
        prefetch="intent"
        to={{
          pathname: `${buildingFieldId}`,
          search: `tab=${tab}`,
        }}
        data-building-field-id={buildingFieldId}
        aria-label={t('View {{building}} details', {
          building: buildingName,
        })}
        className={getLinkHitboxClassName(buildingFieldId, buildingId)}
        {...linkProps}
      />
      {/* Building/resource name labels are intentionally omitted on illustrated map views; names appear in hover tooltips. */}
      <div className={getBadgePositionClassName(buildingFieldId, buildingId)}>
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
