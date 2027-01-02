import { clsx } from 'clsx';
import { type CSSProperties, memo, use } from 'react';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import { EmptyBuildingField } from 'app/(game)/(village-slug)/(village)/components/empty-building-field';
import { OccupiedBuildingField } from 'app/(game)/(village-slug)/(village)/components/occupied-building-field';
import {
  getEffectiveCircleSlotId,
  getEffectiveSlotPosition,
  isDraggableCircleFieldId,
} from 'app/(game)/(village-slug)/(village)/hooks/use-rearrange-building-fields';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import { getResourceFieldPosition } from 'app/(game)/(village-slug)/(village)/utils/resource-field-geometry';
import buildingFieldStyles from './building-field.module.scss';

type BuildingFieldProps = {
  buildingField: BuildingFieldType | null;
  buildingFieldId: BuildingFieldType['id'];
};

// Gently pulls the dragged building toward the snapped slot once its center
// enters the snap zone so snapping feels deliberate without jumping early.
const MAGNETIC_PULL = 0.25;

export const BuildingField = memo(
  ({ buildingField, buildingFieldId }: BuildingFieldProps) => {
    const {
      activeDrag,
      currentVillage,
      isRearrangingMode,
      rallyPointVisualSlotId,
      selectedSwapFieldId,
      startBuildingDrag,
      handleRearrangeSlotTap,
      toggleBuildingFlip,
      villageLayout,
    } = use(VillageMapContext);

    const effectiveSlotId = getEffectiveCircleSlotId(
      buildingFieldId,
      rallyPointVisualSlotId,
    );
    const positioningStyles =
      buildingFieldStyles[`building-field--${effectiveSlotId}`];
    const resourceSlotPos =
      buildingFieldId <= 18
        ? getResourceFieldPosition(
            buildingFieldId,
            currentVillage.resourceFieldComposition,
            buildingField?.buildingId,
          )
        : null;
    const isSwappable = isDraggableCircleFieldId(buildingFieldId);
    const isDraggingThis = activeDrag?.sourceFieldId === buildingFieldId;
    const isSnapTarget =
      isSwappable &&
      activeDrag !== null &&
      activeDrag.snapTargetFieldId === buildingFieldId;
    const isSwapPreview = isSnapTarget && buildingField !== null;
    const isSelectedForSwap =
      isRearrangingMode && selectedSwapFieldId === buildingFieldId;
    const isDropTargetHint =
      isSwappable &&
      ((activeDrag !== null && !isDraggingThis) ||
        (isRearrangingMode &&
          selectedSwapFieldId !== null &&
          selectedSwapFieldId !== buildingFieldId));

    const sourceOriginPos =
      activeDrag !== null
        ? getEffectiveSlotPosition(
            activeDrag.sourceFieldId,
            rallyPointVisualSlotId,
          )
        : undefined;
    const snapTargetPos =
      activeDrag?.snapTargetFieldId != null
        ? getEffectiveSlotPosition(
            activeDrag.snapTargetFieldId,
            rallyPointVisualSlotId,
          )
        : undefined;

    let positionOverrideStyle: CSSProperties | undefined;

    if (resourceSlotPos) {
      positionOverrideStyle = {
        left: `${resourceSlotPos.left}%`,
        top: `${resourceSlotPos.top}%`,
        zIndex: Math.round(resourceSlotPos.top),
      };
    } else if (isDraggingThis && activeDrag) {
      const displayLeft = snapTargetPos
        ? activeDrag.leftPct +
          (snapTargetPos.left - activeDrag.leftPct) * MAGNETIC_PULL
        : activeDrag.leftPct;
      const displayTop = snapTargetPos
        ? activeDrag.topPct +
          (snapTargetPos.top - activeDrag.topPct) * MAGNETIC_PULL
        : activeDrag.topPct;

      positionOverrideStyle = {
        left: `${displayLeft}%`,
        top: `${displayTop}%`,
        zIndex: 120,
      };
    } else if (isSwapPreview && sourceOriginPos) {
      // Live swap-snap preview: glide the displaced building smoothly into the
      // dragged building's vacated circle slot before pointer release.
      positionOverrideStyle = {
        left: `${sourceOriginPos.left}%`,
        top: `${sourceOriginPos.top}%`,
        zIndex: Math.round(sourceOriginPos.top) + 2,
      };
    }

    return (
      <>
        {/* Vacated origin plot marker while dragging a building away */}
        {isDraggingThis && (
          <div
            aria-hidden="true"
            className={clsx(
              positioningStyles,
              'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center z-1!',
            )}
          >
            <div className="size-[7.2cqw] flex items-center justify-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 100 100"
                className="size-full"
              >
                <polygon
                  points="50,39.5 90,55.5 50,71.5 10,55.5"
                  fill="#f59e0b"
                  opacity="0.22"
                />
                <polygon
                  points="50,42.5 85.5,55.5 50,68.5 14.5,55.5"
                  fill="none"
                  stroke="#fef3c7"
                  strokeWidth="2.6"
                  strokeDasharray="6 4"
                  strokeLinejoin="round"
                  opacity="0.9"
                />
              </svg>
            </div>
          </div>
        )}

        <div
          style={positionOverrideStyle}
          className={clsx(
            positioningStyles,
            'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center',
            !isDraggingThis &&
              (buildingFieldId === 40
                ? 'hover:z-100 focus-within:z-100'
                : 'hover:z-69 focus-within:z-69'),
            activeDrag !== null &&
              !isDraggingThis &&
              isSwappable &&
              'transition-[left,top] duration-200 ease-out',
            buildingField === null && !isSnapTarget && 'z-1!',
            isSnapTarget && buildingField === null && 'z-30!',
          )}
        >
          {buildingField === null ? (
            <EmptyBuildingField
              buildingFieldId={buildingFieldId}
              isSnapTarget={isSnapTarget}
              isDropTargetHint={isDropTargetHint}
              isRearrangingMode={isRearrangingMode}
              onRearrangeTap={
                isSwappable
                  ? () => handleRearrangeSlotTap(buildingFieldId)
                  : undefined
              }
            />
          ) : (
            <OccupiedBuildingField
              buildingField={buildingField}
              canDrag={isSwappable}
              flipped={Boolean(
                isSwappable &&
                  villageLayout?.slots[String(buildingFieldId)]?.flipped,
              )}
              isDragging={isDraggingThis}
              isSwapPreview={isSwapPreview}
              isSelectedForSwap={isSelectedForSwap}
              isDropTargetHint={isDropTargetHint}
              isRearrangingMode={isRearrangingMode}
              onDragPointerDown={
                isSwappable
                  ? (event) => startBuildingDrag(buildingFieldId, event)
                  : undefined
              }
              onRearrangeTap={
                isSwappable
                  ? () => handleRearrangeSlotTap(buildingFieldId)
                  : undefined
              }
              onToggleFlip={
                isSwappable
                  ? () => toggleBuildingFlip(buildingFieldId)
                  : undefined
              }
            />
          )}
        </div>
      </>
    );
  },
);
