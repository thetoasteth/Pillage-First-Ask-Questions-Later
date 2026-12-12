import { clsx } from 'clsx';
import { type DragEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuLock } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import type { Building } from '@pillage-first/types/models/building';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import { useDragImage } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/hooks/use-drag-image';
import { useRearrangeBuildingFields } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/hooks/use-rearrange-building-fields';
import {
  isSwappableBuildingField,
  villageViewBuildingFieldIds,
} from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/utils/building-field-rearrangement';
import buildingFieldStyles from 'app/(game)/(village-slug)/(village)/components/building-field.module.scss';
import { BuildingIllustration } from 'app/(game)/(village-slug)/(village)/components/building-illustration';
import {
  isWallBuilding,
  VillageBackdrop,
} from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';

type BuildingFieldSlot = {
  buildingId: Building['id'];
  level: number;
  sourceBuildingFieldId: BuildingField['id'];
} | null;
type BuildingFieldSlots = Partial<
  Record<BuildingField['id'], BuildingFieldSlot>
>;
type InteractionState = {
  draggedBuildingFieldId: BuildingField['id'] | null;
  dragOverBuildingFieldId: BuildingField['id'] | null;
  selectedBuildingFieldId: BuildingField['id'] | null;
};

const initialInteractionState: InteractionState = {
  draggedBuildingFieldId: null,
  dragOverBuildingFieldId: null,
  selectedBuildingFieldId: null,
};

const getBuildingFieldSlots = (
  buildingFields: BuildingField[],
): BuildingFieldSlots => {
  const buildingFieldsById = new Map(
    buildingFields.map((buildingField) => [buildingField.id, buildingField]),
  );

  return Object.fromEntries(
    villageViewBuildingFieldIds.map((buildingFieldId) => {
      const buildingField = buildingFieldsById.get(buildingFieldId);

      return [
        buildingFieldId,
        buildingField
          ? {
              buildingId: buildingField.buildingId,
              level: buildingField.level,
              sourceBuildingFieldId: buildingField.id,
            }
          : null,
      ];
    }),
  );
};

const isLockedBuildingField = (buildingFieldId: BuildingField['id']) => {
  return !isSwappableBuildingField(buildingFieldId);
};

const areBuildingFieldSlotsEqual = (
  firstSlots: BuildingFieldSlots,
  secondSlots: BuildingFieldSlots,
) => {
  return villageViewBuildingFieldIds.every(
    (buildingFieldId) =>
      firstSlots[buildingFieldId]?.buildingId ===
        secondSlots[buildingFieldId]?.buildingId &&
      firstSlots[buildingFieldId]?.sourceBuildingFieldId ===
        secondSlots[buildingFieldId]?.sourceBuildingFieldId,
  );
};

export const RearrangeBuildingFields = () => {
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const navigate = useNavigate();
  const { currentVillage } = useCurrentVillage();
  const { rearrangeBuildingFieldsAsync, isRearrangingBuildingFields } =
    useRearrangeBuildingFields();

  const initialBuildingFieldSlots = useMemo(
    () => getBuildingFieldSlots(currentVillage.buildingFields),
    [currentVillage.buildingFields],
  );
  const [buildingFieldSlots, setBuildingFieldSlots] =
    useState<BuildingFieldSlots>(initialBuildingFieldSlots);
  const [interaction, setInteraction] = useState(initialInteractionState);
  const {
    draggedBuildingFieldId,
    dragOverBuildingFieldId,
    selectedBuildingFieldId,
  } = interaction;
  const { removeDragImage, setDragImage } = useDragImage();

  useEffect(() => {
    setBuildingFieldSlots(initialBuildingFieldSlots);
    setInteraction(initialInteractionState);
  }, [initialBuildingFieldSlots]);

  const persistBuildingFieldSlots = async (slots: BuildingFieldSlots) => {
    await rearrangeBuildingFieldsAsync(
      villageViewBuildingFieldIds.map((buildingFieldId) => ({
        buildingFieldId,
        buildingId: slots[buildingFieldId]?.buildingId ?? null,
        sourceBuildingFieldId:
          slots[buildingFieldId]?.sourceBuildingFieldId ?? null,
      })),
    );
  };

  const hasChanges = !areBuildingFieldSlotsEqual(
    initialBuildingFieldSlots,
    buildingFieldSlots,
  );

  const moveBuildingField = (
    sourceBuildingFieldId: BuildingField['id'],
    targetBuildingFieldId: BuildingField['id'],
  ) => {
    if (
      sourceBuildingFieldId === targetBuildingFieldId ||
      isLockedBuildingField(sourceBuildingFieldId) ||
      isLockedBuildingField(targetBuildingFieldId) ||
      !buildingFieldSlots[sourceBuildingFieldId]
    ) {
      return;
    }

    setBuildingFieldSlots((slots) => {
      if (!slots[sourceBuildingFieldId]) {
        return slots;
      }

      return {
        ...slots,
        [sourceBuildingFieldId]: slots[targetBuildingFieldId] ?? null,
        [targetBuildingFieldId]: slots[sourceBuildingFieldId],
      };
    });
    setInteraction((state) => ({
      ...state,
      selectedBuildingFieldId: null,
    }));
  };

  const handleBuildingFieldClick = (buildingFieldId: BuildingField['id']) => {
    if (isLockedBuildingField(buildingFieldId) || isRearrangingBuildingFields) {
      return;
    }

    if (selectedBuildingFieldId === null) {
      if (buildingFieldSlots[buildingFieldId] !== null) {
        setInteraction((state) => ({
          ...state,
          selectedBuildingFieldId: buildingFieldId,
        }));
      }
      return;
    }

    if (selectedBuildingFieldId === buildingFieldId) {
      setInteraction((state) => ({
        ...state,
        selectedBuildingFieldId: null,
      }));
      return;
    }

    moveBuildingField(selectedBuildingFieldId, buildingFieldId);
  };

  const handleDragStart = (
    event: DragEvent<HTMLButtonElement>,
    buildingFieldId: BuildingField['id'],
  ) => {
    if (
      isLockedBuildingField(buildingFieldId) ||
      buildingFieldSlots[buildingFieldId] === null
    ) {
      event.preventDefault();
      return;
    }

    setInteraction({
      draggedBuildingFieldId: buildingFieldId,
      dragOverBuildingFieldId: null,
      selectedBuildingFieldId: null,
    });
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(buildingFieldId));

    setDragImage(event.currentTarget, event.dataTransfer);
  };

  const handleDragOver = (
    event: DragEvent<HTMLButtonElement>,
    buildingFieldId: BuildingField['id'],
  ) => {
    if (
      isLockedBuildingField(buildingFieldId) ||
      draggedBuildingFieldId === null
    ) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setInteraction((state) => ({
      ...state,
      dragOverBuildingFieldId: buildingFieldId,
    }));
  };

  const handleDrop = (
    event: DragEvent<HTMLButtonElement>,
    targetBuildingFieldId: BuildingField['id'],
  ) => {
    event.preventDefault();

    const sourceBuildingFieldId =
      draggedBuildingFieldId ??
      Number(event.dataTransfer.getData('text/plain'));

    setInteraction((state) => ({
      ...state,
      draggedBuildingFieldId: null,
      dragOverBuildingFieldId: null,
    }));
    removeDragImage();

    if (
      !sourceBuildingFieldId ||
      sourceBuildingFieldId === targetBuildingFieldId ||
      isLockedBuildingField(sourceBuildingFieldId) ||
      isLockedBuildingField(targetBuildingFieldId)
    ) {
      return;
    }

    moveBuildingField(sourceBuildingFieldId, targetBuildingFieldId);
  };

  const handleDragEnd = () => {
    setInteraction((state) => ({
      ...state,
      draggedBuildingFieldId: null,
      dragOverBuildingFieldId: null,
    }));
    removeDragImage();
  };

  const handleReset = () => {
    setBuildingFieldSlots(initialBuildingFieldSlots);
    setInteraction(initialInteractionState);
  };

  const handleConfirm = async () => {
    try {
      await persistBuildingFieldSlots(buildingFieldSlots);
      gameToast('buildings-rearranged', t('Buildings rearranged'), {
        variant: 'success',
      });
      await navigate('..', { relative: 'path' });
    } catch {
      gameToast(
        'buildings-rearrange-failed',
        t('Buildings could not be rearranged'),
        { variant: 'error' },
      );
    }
  };

  const wallLevel = useMemo(() => {
    const wallField = currentVillage.buildingFields.find((field) =>
      isWallBuilding(field.buildingId),
    );
    return wallField?.level ?? 0;
  }, [currentVillage.buildingFields]);

  const selectedSlot =
    selectedBuildingFieldId !== null
      ? buildingFieldSlots[selectedBuildingFieldId]
      : null;

  return (
    <Section>
      <SectionContent>
        <InformationPopover ariaLabel={t('Rearrange buildings')}>
          <Text>
            {t('Drag buildings between available village building sites.')}
          </Text>
        </InformationPopover>
        <Text as="h2">{t('Rearrange buildings')}</Text>
      </SectionContent>
      <SectionContent>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
          <span>
            {selectedSlot !== null && selectedSlot !== undefined
              ? t(
                  'Selected: {{building}} — click another unlocked slot to swap',
                  {
                    building: t(`BUILDINGS.${selectedSlot.buildingId}.NAME`),
                  },
                )
              : t(
                  'Drag or click two slots to swap. Locked slots (Main Building, Rally Point, Wall) cannot be moved.',
                )}
          </span>
          {selectedBuildingFieldId !== null && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() =>
                setInteraction((state) => ({
                  ...state,
                  selectedBuildingFieldId: null,
                }))
              }
            >
              {t('Clear selection')}
            </Button>
          )}
        </div>
        <div className="relative isolate aspect-16/10 w-full max-w-full lg:max-w-5xl overflow-hidden rounded-lg border border-border non-selectable">
          <VillageBackdrop wallLevel={wallLevel} />
          {villageViewBuildingFieldIds.map((buildingFieldId) => {
            const slot = buildingFieldSlots[buildingFieldId] ?? null;
            const buildingId = slot?.buildingId ?? null;
            const isLocked = isLockedBuildingField(buildingFieldId);
            const isDragged = draggedBuildingFieldId === buildingFieldId;
            const isDragOver = dragOverBuildingFieldId === buildingFieldId;
            const isSelected = selectedBuildingFieldId === buildingFieldId;
            const positioningStyles =
              buildingFieldStyles[`building-field--${buildingFieldId}`];

            return (
              <div
                key={buildingFieldId}
                className={clsx(
                  positioningStyles,
                  'absolute non-selectable -translate-x-1/2 -translate-y-1/2 flex items-center justify-center hover:z-100 focus-within:z-100',
                )}
              >
                <button
                  type="button"
                  draggable={
                    buildingId !== null &&
                    !isLocked &&
                    !isRearrangingBuildingFields
                  }
                  onDragStart={(event) =>
                    handleDragStart(event, buildingFieldId)
                  }
                  onDragOver={(event) => handleDragOver(event, buildingFieldId)}
                  onDragLeave={() =>
                    setInteraction((state) => ({
                      ...state,
                      dragOverBuildingFieldId: null,
                    }))
                  }
                  onDrop={(event) => handleDrop(event, buildingFieldId)}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleBuildingFieldClick(buildingFieldId)}
                  data-building-field-id={buildingFieldId}
                  aria-label={
                    buildingId !== null
                      ? isLocked
                        ? t('{{building}} (locked)', {
                            building: t(`BUILDINGS.${buildingId}.NAME`),
                          })
                        : t(`BUILDINGS.${buildingId}.NAME`)
                      : isLocked
                        ? t('Locked building site')
                        : t('Building site')
                  }
                  aria-disabled={isLocked || isRearrangingBuildingFields}
                  aria-pressed={isSelected}
                  className={clsx(
                    'touch-manipulation non-selectable relative flex items-center justify-center transition-transform',
                    buildingId !== null
                      ? 'size-9 sm:size-11 lg:size-16 rounded-full bg-background/80 backdrop-blur-[2px] shadow-sm focus:outline-hidden focus:ring-2 focus:ring-ring border border-border'
                      : 'w-8 sm:w-10 lg:w-14 h-5 sm:h-6 lg:h-8 rounded-full bg-stone-900/45 border border-amber-100/50 hover:bg-stone-900/65 cursor-pointer',
                    buildingId !== null &&
                      !isLocked &&
                      !isRearrangingBuildingFields &&
                      'cursor-grab active:cursor-grabbing hover:scale-105',
                    isLocked && 'cursor-not-allowed opacity-80',
                    isDragged && 'opacity-40',
                    (isDragOver || isSelected) &&
                      'ring-2 ring-ring scale-105 bg-accent/80',
                  )}
                >
                  {slot !== null && (
                    <BuildingIllustration
                      buildingId={slot.buildingId}
                      level={slot.level}
                      fieldId={buildingFieldId}
                      className="pointer-events-none size-[85%] select-none"
                    />
                  )}
                  {isLocked && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 -right-1 z-20 inline-flex size-4 items-center justify-center rounded-full border border-border bg-background/95 text-muted-foreground shadow-xs"
                    >
                      <LuLock className="size-2.5" />
                    </span>
                  )}
                  {buildingId !== null && (
                    <span className="pointer-events-none inline-block non-selectable max-w-18 sm:max-w-24 truncate text-center text-[9px] sm:text-[10px] leading-tight px-1 py-0.5 z-10 bg-stone-950/80 text-amber-50 border border-white/20 rounded-full whitespace-nowrap absolute left-1/2 -translate-x-1/2 top-[calc(100%-2px)] shadow-xs">
                      {t(`BUILDINGS.${buildingId}.NAME`)}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2 mt-4 justify-end">
          <Button
            size="fit"
            variant="outline"
            disabled={!hasChanges || isRearrangingBuildingFields}
            onClick={handleReset}
          >
            {t('Reset')}
          </Button>
          <Button
            size="fit"
            disabled={!hasChanges || isRearrangingBuildingFields}
            onClick={handleConfirm}
          >
            {t('Confirm changes')}
          </Button>
        </div>
      </SectionContent>
    </Section>
  );
};
