import { clsx } from 'clsx';
import {
  type AnchorHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  use,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LuFlipHorizontal2 } from 'react-icons/lu';
import { Link } from 'react-router';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import type { BuildingEvent } from '@pillage-first/types/models/game-event';
import { BuildingIllustration } from 'app/(game)/(village-slug)/(village)/components/building-illustration';
import { BuildingUpgradeIndicator } from 'app/(game)/(village-slug)/(village)/components/building-upgrade-indicator';
import {
  getVillageBuildingVisualSpec,
  type VillageBuildingVisualSpec,
} from 'app/(game)/(village-slug)/(village)/components/village-building-visual-spec';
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
    // Match visual weight between the feathered Woodcutter and crisp Clay/Iron/Wheat sprites
    return buildingId === 'WOODCUTTER'
      ? 'group relative pointer-events-none size-[13.2cqw] non-selectable'
      : 'group relative pointer-events-none size-[11.8cqw] non-selectable';
  }
  // Village buildings use per-building visual sizing & ground-base anchoring via inline style
  return 'group relative pointer-events-none non-selectable';
};

const getLinkHitboxClassName = (
  buildingFieldId: number,
  buildingId: BuildingFieldType['buildingId'],
  villageVisualSpec: VillageBuildingVisualSpec | null,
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
  if (villageVisualSpec?.hasTallSpire) {
    // Keep clickable hitbox on the building facade so tall flagpoles/statues don't steal clicks from plots behind
    return 'absolute inset-x-[10%] top-[20%] bottom-[4%] rounded-2xl pointer-events-auto focus:outline-hidden focus:ring-2 focus:ring-ring';
  }
  return 'absolute inset-x-[8%] top-[10%] bottom-[4%] rounded-2xl pointer-events-auto focus:outline-hidden focus:ring-2 focus:ring-ring';
};

const getBadgePositionClassName = (buildingFieldId: number): string => {
  if (buildingFieldId <= 18) {
    // Anchor on the lower-right edge of each resource patch without spilling into neighbors
    return 'absolute right-[20%] bottom-[20%] pointer-events-none z-20';
  }
  // Anchor level badges onto the visual body of each village building (vertical % set per building)
  return 'absolute left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20';
};

const noop = () => {};

type OccupiedBuildingFieldProps = {
  buildingField: BuildingFieldType;
  flipped?: boolean;
  isArranging?: boolean;
  isDragging?: boolean;
  isInvalidDrop?: boolean;
  isMovable?: boolean;
  onToggleFlip?: () => void;
};

type OccupiedBuildingFieldContentProps = {
  buildingField: BuildingFieldType;
  flipped?: boolean;
  isArranging?: boolean;
  isDragging?: boolean;
  isInvalidDrop?: boolean;
  isMovable?: boolean;
  onToggleFlip?: () => void;
  virtualLevel: number;
  currentBuildingFieldBuildingEvent: BuildingEvent | undefined;
  tab: string;
  isHovered?: boolean;
  onUpgrade?: () => void;
  linkProps?: AnchorHTMLAttributes<HTMLAnchorElement>;
} & HTMLAttributes<HTMLDivElement>;

const OccupiedBuildingFieldContent = ({
  buildingField,
  flipped = false,
  isArranging = false,
  isDragging = false,
  isInvalidDrop = false,
  isMovable = false,
  onToggleFlip,
  virtualLevel,
  currentBuildingFieldBuildingEvent,
  tab,
  isHovered = false,
  onUpgrade = noop,
  linkProps,
  style,
  ...props
}: OccupiedBuildingFieldContentProps) => {
  const { t } = useTranslation();

  const { id: buildingFieldId, buildingId, level } = buildingField;
  const buildingName = t(`BUILDINGS.${buildingId}.NAME`);
  const villageVisualSpec =
    buildingFieldId > 18
      ? getVillageBuildingVisualSpec(buildingFieldId, buildingId, level)
      : null;

  const containerStyle: CSSProperties | undefined = villageVisualSpec
    ? {
        width: `${villageVisualSpec.sizeCqw}cqw`,
        height: `${villageVisualSpec.sizeCqw}cqw`,
        ...(villageVisualSpec.offsetYCqw !== 0
          ? { transform: `translateY(${villageVisualSpec.offsetYCqw}cqw)` }
          : {}),
        ...style,
      }
    : style;

  const badgeStyle: CSSProperties | undefined = villageVisualSpec
    ? { top: `${villageVisualSpec.badgeTopPct}%` }
    : undefined;

  const hitboxClassName = getLinkHitboxClassName(
    buildingFieldId,
    buildingId,
    villageVisualSpec,
  );

  return (
    <div
      className={clsx(
        getOccupiedFieldSizeClassName(buildingFieldId, buildingId),
        isArranging && !isMovable && 'opacity-75',
      )}
      style={containerStyle}
      {...props}
    >
      {buildingFieldId !== 40 && (
        <BuildingIllustration
          buildingId={buildingId}
          level={level}
          fieldId={buildingFieldId}
          flipped={flipped}
          className={clsx(
            'pointer-events-none size-full transition-[filter] duration-150',
            buildingFieldId <= 18
              ? 'group-hover:brightness-[1.08]'
              : isDragging
                ? isInvalidDrop
                  ? 'brightness-[0.95] drop-shadow-[0_0_12px_rgba(239,68,68,0.9)]'
                  : 'brightness-[1.08] drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]'
                : isArranging && isMovable
                  ? 'group-hover:brightness-[1.07] group-hover:drop-shadow-[0_0_9px_rgba(251,191,36,0.55)]'
                  : 'group-hover:brightness-[1.06] group-hover:drop-shadow-[0_0_8px_rgba(254,243,199,0.4)]',
          )}
        />
      )}
      {isArranging ? (
        isMovable ? (
          <button
            type="button"
            aria-label={t('Drag {{building}}', { building: buildingName })}
            className={clsx(
              hitboxClassName,
              'touch-none cursor-grab active:cursor-grabbing',
            )}
          />
        ) : null
      ) : (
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
          className={hitboxClassName}
          {...linkProps}
        />
      )}
      {/* Building/resource name labels are intentionally omitted on illustrated map views; names appear in hover tooltips. */}
      {isArranging ? (
        isMovable && onToggleFlip ? (
          <div
            className={getBadgePositionClassName(buildingFieldId)}
            style={badgeStyle}
          >
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onToggleFlip();
              }}
              aria-label={t('Flip {{building}} horizontally', {
                building: buildingName,
              })}
              aria-pressed={flipped}
              title={t('Flip horizontally')}
              className={clsx(
                'pointer-events-auto inline-flex size-6 items-center justify-center rounded-full border shadow-md backdrop-blur-[2px] transition-[background-color,border-color,color,transform] hover:scale-110 active:scale-95 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                flipped
                  ? 'border-amber-300 bg-amber-500/90 text-stone-950 hover:bg-amber-400'
                  : 'border-white/35 bg-stone-950/75 text-amber-50 hover:border-amber-200/70 hover:bg-stone-900/90',
              )}
            >
              <LuFlipHorizontal2 className="size-3.5" />
            </button>
          </div>
        ) : null
      ) : (
        <div
          className={getBadgePositionClassName(buildingFieldId)}
          style={badgeStyle}
        >
          <BuildingUpgradeIndicator
            isHovered={isHovered}
            buildingField={buildingField}
            nextLevel={virtualLevel + 1}
            buildingEvent={currentBuildingFieldBuildingEvent}
            onUpgrade={onUpgrade}
          />
        </div>
      )}
    </div>
  );
};

type OccupiedBuildingFieldActiveProps = {
  buildingField: BuildingFieldType;
  flipped?: boolean;
  isArranging?: boolean;
  isDragging?: boolean;
  isInvalidDrop?: boolean;
  isMovable?: boolean;
  onToggleFlip?: () => void;
  virtualLevel: number;
  currentBuildingFieldBuildingEvent: BuildingEvent | undefined;
  tab: string;
};

const OccupiedBuildingFieldActive = ({
  buildingField,
  flipped,
  isArranging,
  isDragging,
  isInvalidDrop,
  isMovable,
  onToggleFlip,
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
        flipped={flipped}
        isArranging={isArranging}
        isDragging={isDragging}
        isInvalidDrop={isInvalidDrop}
        isMovable={isMovable}
        onToggleFlip={onToggleFlip}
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
  flipped,
  isArranging,
  isDragging,
  isInvalidDrop,
  isMovable,
  onToggleFlip,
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
      flipped={flipped}
      isArranging={isArranging}
      isDragging={isDragging}
      isInvalidDrop={isInvalidDrop}
      isMovable={isMovable}
      onToggleFlip={onToggleFlip}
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
      flipped={flipped}
      isArranging={isArranging}
      isDragging={isDragging}
      isInvalidDrop={isInvalidDrop}
      isMovable={isMovable}
      onToggleFlip={onToggleFlip}
      virtualLevel={virtualLevel}
      currentBuildingFieldBuildingEvent={currentBuildingFieldBuildingEvent}
      tab={tab}
    />
  );
};
