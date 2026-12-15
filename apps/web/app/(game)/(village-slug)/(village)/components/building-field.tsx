import { clsx } from 'clsx';
import {
  type CSSProperties,
  memo,
  type PointerEvent as ReactPointerEvent,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import { EmptyBuildingField } from 'app/(game)/(village-slug)/(village)/components/empty-building-field';
import { OccupiedBuildingField } from 'app/(game)/(village-slug)/(village)/components/occupied-building-field';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import {
  clampToVillageCourtyard,
  DEFAULT_VILLAGE_SLOT_POSITIONS,
  findNonOverlappingPosition,
  hasVillageSlotOverlap,
  isMovableVillageFieldId,
  type VillagePlotFootprint,
  type VillageSlotPosition,
} from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';
import buildingFieldStyles from './building-field.module.scss';

type BuildingFieldProps = {
  buildingField: BuildingFieldType | null;
  buildingFieldId: BuildingFieldType['id'];
};

export const BuildingField = memo(
  ({ buildingField, buildingFieldId }: BuildingFieldProps) => {
    const {
      isArrangingVillage,
      onMoveBuildingField,
      onToggleFlipBuildingField,
      sceneContainerRef,
      villageLayout,
    } = use(VillageMapContext);

    const positioningStyles =
      buildingFieldStyles[`building-field--${buildingFieldId}`];
    const isMovable = isMovableVillageFieldId(buildingFieldId);
    const slotLayout = isMovable
      ? villageLayout?.slots[String(buildingFieldId)]
      : undefined;

    const otherPlots = useMemo<VillagePlotFootprint[]>(() => {
      if (!isArrangingVillage || !isMovable) {
        return [];
      }
      const plots: VillagePlotFootprint[] = [];
      for (let id = 19; id <= 39; id++) {
        if (id === buildingFieldId || !isMovableVillageFieldId(id)) {
          continue;
        }
        const custom = villageLayout?.slots[String(id)];
        const fallback = DEFAULT_VILLAGE_SLOT_POSITIONS[id];
        if (!fallback) {
          continue;
        }
        plots.push({
          fieldId: id,
          top:
            custom?.top !== undefined && custom?.left !== undefined
              ? custom.top
              : fallback.top,
          left:
            custom?.top !== undefined && custom?.left !== undefined
              ? custom.left
              : fallback.left,
        });
      }
      return plots;
    }, [buildingFieldId, isArrangingVillage, isMovable, villageLayout]);

    const [dragPosition, setDragPosition] =
      useState<VillageSlotPosition | null>(null);
    const dragRef = useRef<{
      pointerId: number;
      offsetLeftPct: number;
      offsetTopPct: number;
      moved: boolean;
      latest: VillageSlotPosition;
    } | null>(null);

    const effectivePosition: VillageSlotPosition | null =
      dragPosition ??
      (slotLayout?.top !== undefined && slotLayout?.left !== undefined
        ? { top: slotLayout.top, left: slotLayout.left }
        : null);

    const isDragging = dragPosition !== null;
    const isInvalidDrop =
      isDragging && hasVillageSlotOverlap(dragPosition, otherPlots);

    const handlePointerDown = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>) => {
        if (!isArrangingVillage || !isMovable) {
          return;
        }
        if (event.pointerType === 'mouse' && event.button !== 0) {
          return;
        }
        const container = sceneContainerRef.current;
        if (!container) {
          return;
        }
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          return;
        }

        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);

        const basePos =
          slotLayout?.top !== undefined && slotLayout?.left !== undefined
            ? { top: slotLayout.top, left: slotLayout.left }
            : (DEFAULT_VILLAGE_SLOT_POSITIONS[buildingFieldId] ?? {
                top: 45,
                left: 50,
              });

        const pointerLeftPct = ((event.clientX - rect.left) / rect.width) * 100;
        const pointerTopPct = ((event.clientY - rect.top) / rect.height) * 100;

        dragRef.current = {
          pointerId: event.pointerId,
          offsetLeftPct: basePos.left - pointerLeftPct,
          offsetTopPct: basePos.top - pointerTopPct,
          moved: false,
          latest: basePos,
        };
        setDragPosition(basePos);
      },
      [
        buildingFieldId,
        isArrangingVillage,
        isMovable,
        sceneContainerRef,
        slotLayout?.left,
        slotLayout?.top,
      ],
    );

    const handlePointerMove = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) {
          return;
        }
        const container = sceneContainerRef.current;
        if (!container) {
          return;
        }
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          return;
        }

        const pointerLeftPct = ((event.clientX - rect.left) / rect.width) * 100;
        const pointerTopPct = ((event.clientY - rect.top) / rect.height) * 100;
        const clamped = clampToVillageCourtyard(
          pointerTopPct + drag.offsetTopPct,
          pointerLeftPct + drag.offsetLeftPct,
        );
        if (
          clamped.top !== drag.latest.top ||
          clamped.left !== drag.latest.left
        ) {
          drag.moved = true;
          drag.latest = clamped;
          setDragPosition(clamped);
        }
      },
      [sceneContainerRef],
    );

    const finishDrag = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) {
          return;
        }
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        dragRef.current = null;
        setDragPosition(null);
        if (commit && drag.moved) {
          const resolved = findNonOverlappingPosition(drag.latest, otherPlots);
          if (resolved) {
            onMoveBuildingField(buildingFieldId, resolved.top, resolved.left);
          }
        }
      },
      [buildingFieldId, onMoveBuildingField, otherPlots],
    );

    const handlePointerUp = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>) => finishDrag(event, true),
      [finishDrag],
    );

    const handlePointerCancel = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>) => finishDrag(event, false),
      [finishDrag],
    );

    const handleToggleFlip = useCallback(() => {
      onToggleFlipBuildingField(buildingFieldId);
    }, [buildingFieldId, onToggleFlipBuildingField]);

    const inlinePositionStyle: CSSProperties | undefined = effectivePosition
      ? {
          top: `${effectivePosition.top}%`,
          left: `${effectivePosition.left}%`,
          zIndex:
            buildingField === null && !isDragging
              ? 1
              : Math.round(effectivePosition.top),
        }
      : undefined;

    return (
      <div
        onPointerDown={
          isArrangingVillage && isMovable ? handlePointerDown : undefined
        }
        onPointerMove={
          isArrangingVillage && isMovable ? handlePointerMove : undefined
        }
        onPointerUp={
          isArrangingVillage && isMovable ? handlePointerUp : undefined
        }
        onPointerCancel={
          isArrangingVillage && isMovable ? handlePointerCancel : undefined
        }
        style={inlinePositionStyle}
        className={clsx(
          positioningStyles,
          'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center',
          !isArrangingVillage && 'hover:z-100 focus-within:z-100',
          buildingField === null && !isDragging && 'z-1!',
        )}
      >
        {buildingField === null ? (
          <EmptyBuildingField
            buildingFieldId={buildingFieldId}
            isArranging={isArrangingVillage}
            isDragging={isDragging}
            isInvalidDrop={isInvalidDrop}
            isMovable={isMovable}
          />
        ) : (
          <OccupiedBuildingField
            buildingField={buildingField}
            flipped={Boolean(slotLayout?.flipped)}
            isArranging={isArrangingVillage}
            isDragging={isDragging}
            isInvalidDrop={isInvalidDrop}
            isMovable={isMovable}
            onToggleFlip={isMovable ? handleToggleFlip : undefined}
          />
        )}
      </div>
    );
  },
);
