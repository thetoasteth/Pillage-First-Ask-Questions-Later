import {
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  type Path,
  type SubmitHandler,
  type UseFormReturn,
  useWatch,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import { formatNumber } from '@pillage-first/utils/format';
import { calculateTravelDuration } from '@pillage-first/utils/game/troop-movement-duration';
import {
  isOasisTile,
  isOccupiableOasisTile,
  isOccupiedOasisTile,
  isOccupiedOccupiableTile,
} from '@pillage-first/utils/guards/map';
import {
  calculateDistanceBetweenTiles,
  tileIdToCoordinates,
} from '@pillage-first/utils/map';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEffects } from 'app/(game)/(village-slug)/hooks/use-effects';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useMap } from 'app/(game)/(village-slug)/hooks/use-map';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { Form } from 'app/components/ui/form';
import { getFormErrorBag } from 'app/utils/forms';
import { formatTime } from 'app/utils/time';
import type { BaseTroopFormValues, UnitSelection } from '../utils/schema';
import { ArrivalTime } from './arrival-time';
import { CoordinateSelector, PlayerVillageSelector } from './target-selectors';
import { UnitSelectionActions } from './unit-selection-actions';
import { UnitSelector } from './unit-selector';

export type TroopSelectionFormUnitsOptions = {
  disabledUnitTiers?: UnitSelection['tier'][];
  maxUnits?: { unitId: UnitSelection['unitId']; amount: number }[];
  maxTotalUnits?: number;
};

export type TroopSelectionFormTargetOptions = {
  selector?: 'coordinates' | 'playerVillage' | null;
  isDisabled?: boolean;
  excludedVillageIds?: number[];
  extraContent?: ReactNode;
  wrapperClassName?: string;
};

export type TroopSelectionFormFooterOptions = {
  content?: ReactNode;
  submitLabel?: string;
  cancelLabel?: string;
  onCancel?: () => void;
  isSubmitDisabled?: boolean;
};

export type TroopSelectionFormProps<T extends BaseTroopFormValues> = {
  form: UseFormReturn<T, unknown, T>;
  onSubmit: SubmitHandler<T>;
  title?: string;
  units?: TroopSelectionFormUnitsOptions;
  target?: TroopSelectionFormTargetOptions;
  footer?: TroopSelectionFormFooterOptions;
};

type LiveMovementSummaryProps = {
  selectedUnits: UnitSelection[];
  targetTileId: number;
};

const LiveMovementSummary = ({
  selectedUnits,
  targetTileId,
}: LiveMovementSummaryProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { effects } = useEffects();
  const { hero } = useHero();
  const { map } = useMap();
  const { mapSize } = useServer();

  const targetTile = map[targetTileId - 1];

  const targetLabel = useMemo(() => {
    if (!targetTile) {
      return null;
    }

    if (isOasisTile(targetTile)) {
      if (!isOccupiableOasisTile(targetTile)) {
        return t('Wilderness');
      }

      return isOccupiedOasisTile(targetTile)
        ? t('Occupied oasis')
        : t('Unoccupied oasis');
    }

    return isOccupiedOccupiableTile(targetTile)
      ? targetTile.ownerVillage.name
      : t('Abandoned valley');
  }, [t, targetTile]);

  const targetCoordinates = useMemo(() => {
    if (targetTile) {
      return targetTile.coordinates;
    }

    return tileIdToCoordinates(targetTileId, mapSize);
  }, [mapSize, targetTile, targetTileId]);

  const distance = useMemo(() => {
    return calculateDistanceBetweenTiles(
      currentVillage.tileId,
      targetTileId,
      mapSize,
    );
  }, [currentVillage.tileId, mapSize, targetTileId]);

  const travelDuration = useMemo(() => {
    return calculateTravelDuration({
      originTileId: currentVillage.tileId,
      targetTileId,
      mapSize,
      troops: selectedUnits.map((unit) => ({
        unitId: unit.unitId,
        amount: unit.selected,
        tileId: currentVillage.tileId,
        sourceTileId: currentVillage.tileId,
      })),
      effects,
      heroSpeed: hero.stats.speed,
    });
  }, [
    currentVillage.tileId,
    effects,
    hero.stats.speed,
    mapSize,
    selectedUnits,
    targetTileId,
  ]);

  const totalCarryCapacity = useMemo(() => {
    let total = 0;

    for (const unit of selectedUnits) {
      total += unit.selected * getUnitDefinition(unit.unitId).unitCarryCapacity;
    }

    return total;
  }, [selectedUnits]);

  if (!targetTile) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs tabular-nums">
      <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-1.5">
        <span className="text-muted-foreground">{t('Target')}</span>
        <span className="font-medium text-foreground truncate">
          {targetLabel ? `${targetLabel} ` : ''}({targetCoordinates.x}|
          {targetCoordinates.y})
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground">{t('Distance')}</span>
        <Text className="font-medium text-xs">
          {t('{{count}} fields', { count: Number(distance.toFixed(1)) })}
        </Text>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground">{t('Travel duration')}</span>
        <Text className="font-medium text-xs">
          {formatTime(travelDuration)}
        </Text>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground">{t('Arrival time')}</span>
        <span className="text-xs">
          <ArrivalTime travelDuration={travelDuration} />
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground">{t('Carry capacity')}</span>
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <Icon
            type="unitCarryCapacity"
            className="size-3.5 shrink-0"
            shouldShowTooltip={false}
          />
          {formatNumber(totalCarryCapacity)}
        </span>
      </div>
    </div>
  );
};

export const TroopSelectionForm = <T extends BaseTroopFormValues>({
  form,
  onSubmit,
  title,
  units,
  target,
  footer,
}: TroopSelectionFormProps<T>) => {
  const { t } = useTranslation();
  const resolvedDisabledUnitTiers = units?.disabledUnitTiers;
  const resolvedMaxUnits = units?.maxUnits;
  const resolvedMaxTotalUnits = units?.maxTotalUnits;
  const resolvedTargetSelector = target?.selector ?? null;
  const resolvedIsTargetSelectorDisabled = target?.isDisabled ?? false;
  const resolvedExcludedVillageIds = target?.excludedVillageIds;
  const resolvedExtraTargetContent = target?.extraContent;
  const resolvedTargetWrapperClassName =
    target?.wrapperClassName ?? 'flex flex-col sm:flex-row sm:items-start gap-4';
  const resolvedActions = footer?.content;
  const resolvedSubmitLabel = footer?.submitLabel;
  const resolvedCancelLabel = footer?.cancelLabel;
  const resolvedOnCancel = footer?.onCancel;
  const resolvedIsSubmitDisabled =
    (footer?.isSubmitDisabled ?? false) || form.formState.isSubmitting;

  const watchedUnits = useWatch({
    control: form.control,
    name: 'units' as Path<T>,
  }) as UnitSelection[] | undefined;
  const watchedTarget = useWatch({
    control: form.control,
    name: 'target' as Path<T>,
  }) as BaseTroopFormValues['target'] | undefined;

  const selectedUnits = useMemo(
    () => (watchedUnits ?? []).filter((unit) => unit.selected > 0),
    [watchedUnits],
  );

  const selectionSignature = useMemo(() => {
    const unitKey = (watchedUnits ?? [])
      .map((u) => `${u.unitId}:${u.selected}`)
      .join(',');
    const targetKey = `${watchedTarget?.tileId ?? ''}:${watchedTarget?.x ?? ''}:${watchedTarget?.y ?? ''}`;
    return `${unitKey}|${targetKey}`;
  }, [watchedTarget?.tileId, watchedTarget?.x, watchedTarget?.y, watchedUnits]);

  const previousSignatureRef = useRef(selectionSignature);

  useEffect(() => {
    if (previousSignatureRef.current !== selectionSignature) {
      previousSignatureRef.current = selectionSignature;
      form.clearErrors('root');
    }
  }, [form, selectionSignature]);

  const validTargetTileId =
    typeof watchedTarget?.tileId === 'number' &&
    Number.isInteger(watchedTarget.tileId) &&
    watchedTarget.tileId >= 1
      ? watchedTarget.tileId
      : null;

  return (
    <>
      {title ? (
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
      ) : null}
      <Form {...form}>
        <form
          className="space-y-6"
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <UnitSelector
            disabledUnitTiers={resolvedDisabledUnitTiers}
            maxUnits={resolvedMaxUnits}
            maxTotalUnits={resolvedMaxTotalUnits}
          />

          {resolvedTargetSelector || resolvedExtraTargetContent ? (
            <div className={resolvedTargetWrapperClassName}>
              {resolvedTargetSelector === 'coordinates' ? (
                <CoordinateSelector
                  disabled={resolvedIsTargetSelectorDisabled}
                />
              ) : null}
              {resolvedTargetSelector === 'playerVillage' ? (
                <PlayerVillageSelector
                  disabled={resolvedIsTargetSelectorDisabled}
                  excludedVillageIds={resolvedExcludedVillageIds}
                />
              ) : null}
              {resolvedExtraTargetContent}
            </div>
          ) : null}

          {target && selectedUnits.length > 0 && validTargetTileId !== null ? (
            <Suspense fallback={null}>
              <LiveMovementSummary
                selectedUnits={selectedUnits}
                targetTileId={validTargetTileId}
              />
            </Suspense>
          ) : null}

          <ErrorBag errorBag={getFormErrorBag(form.formState.errors)} />

          <DialogFooter>
            <UnitSelectionActions {...units} />
            {resolvedActions ? (
              <div className="ml-auto flex gap-2">{resolvedActions}</div>
            ) : (
              <>
                {resolvedOnCancel ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resolvedOnCancel}
                    className="ml-auto"
                  >
                    {resolvedCancelLabel ?? t('Cancel')}
                  </Button>
                ) : null}
                <Button
                  type="submit"
                  disabled={resolvedIsSubmitDisabled}
                  className={resolvedOnCancel ? undefined : 'ml-auto'}
                >
                  {resolvedSubmitLabel ?? t('Confirm')}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </Form>
    </>
  );
};
