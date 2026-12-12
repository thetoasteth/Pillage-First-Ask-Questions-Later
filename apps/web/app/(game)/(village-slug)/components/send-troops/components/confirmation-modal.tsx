import {
  createContext,
  type PropsWithChildren,
  type ReactNode,
  Suspense,
  use,
  useMemo,
} from 'react';
import { useTranslation } from 'react-i18next';
import { getUnitDefinition } from '@pillage-first/game-assets/utils/units';
import type { Tribe } from '@pillage-first/types/models/tribe';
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
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEffects } from 'app/(game)/(village-slug)/hooks/use-effects';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useMap } from 'app/(game)/(village-slug)/hooks/use-map';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import {
  UnitTable,
  UnitTableContentRow,
  UnitTableRow,
  UnitTableUnitIcons,
} from 'app/(game)/components/unit-table';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { formatTime } from 'app/utils/time';
import type { BaseTroopFormValues, UnitSelection } from '../utils/schema';
import { ArrivalTime } from './arrival-time';

type TroopConfirmationFormData = {
  units: UnitSelection[];
};

type TroopConfirmationContextState = {
  onBack: () => void;
  onConfirm: () => void;
  formData: TroopConfirmationFormData;
  title: string;
  tribe: Tribe;
  backLabel?: string;
  isConfirmDisabled?: boolean;
  isPending?: boolean;
  unitTableDetails?: ReactNode;
  unitTableDetailsLabel?: ReactNode;
};

const TroopConfirmationContext = createContext<TroopConfirmationContextState>(
  {} as TroopConfirmationContextState,
);

type TroopMovementConfirmationModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  formData: BaseTroopFormValues;
  title: string;
  tribe: Tribe;
  originTileId?: number;
  backLabel?: string;
  hideMovementDetails?: boolean;
  details?: ReactNode;
  isConfirmDisabled?: boolean;
  isPending?: boolean;
  unitTableDetails?: ReactNode;
  unitTableDetailsLabel?: ReactNode;
};

type TroopConfirmationContentProps = PropsWithChildren<{
  onBack: () => void;
  onConfirm: () => void;
  formData: TroopConfirmationFormData;
  title: string;
  tribe: Tribe;
  backLabel?: string;
  isConfirmDisabled?: boolean;
  isPending?: boolean;
  unitTableDetails?: ReactNode;
  unitTableDetailsLabel?: ReactNode;
}>;

type TroopMovementConfirmationContentProps = {
  onBack: () => void;
  onConfirm: () => void;
  formData: BaseTroopFormValues;
  title: string;
  tribe: Tribe;
  originTileId?: number;
  backLabel?: string;
  hideMovementDetails?: boolean;
  details?: ReactNode;
  isConfirmDisabled?: boolean;
  isPending?: boolean;
  unitTableDetails?: ReactNode;
  unitTableDetailsLabel?: ReactNode;
};

export const TroopConfirmationContent = ({
  onBack,
  onConfirm,
  formData,
  title,
  tribe,
  backLabel,
  isConfirmDisabled,
  isPending,
  unitTableDetails,
  unitTableDetailsLabel,
  children,
}: TroopConfirmationContentProps) => {
  const value = useMemo(
    () => ({
      onBack,
      onConfirm,
      formData,
      title,
      tribe,
      backLabel,
      isConfirmDisabled,
      isPending,
      unitTableDetails,
      unitTableDetailsLabel,
    }),
    [
      backLabel,
      formData,
      isConfirmDisabled,
      isPending,
      onBack,
      onConfirm,
      title,
      tribe,
      unitTableDetails,
      unitTableDetailsLabel,
    ],
  );

  return (
    <TroopConfirmationContext value={value}>
      {children}
    </TroopConfirmationContext>
  );
};

export const TroopConfirmationHeader = () => {
  const { title } = use(TroopConfirmationContext);

  return (
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
    </DialogHeader>
  );
};

export const TroopConfirmationUnitTable = () => {
  const { t } = useTranslation();
  const { formData, tribe, unitTableDetails, unitTableDetailsLabel } = use(
    TroopConfirmationContext,
  );

  return (
    <UnitTable tribe={tribe}>
      <UnitTableUnitIcons />
      <UnitTableRow
        label={t('Troops')}
        troops={formData.units.map(({ unitId, selected }) => ({
          unitId,
          amount: selected,
        }))}
      />
      {unitTableDetails && (
        <UnitTableContentRow label={unitTableDetailsLabel ?? t('Details')}>
          {unitTableDetails}
        </UnitTableContentRow>
      )}
    </UnitTable>
  );
};

export const TroopConfirmationFooter = () => {
  const { t } = useTranslation();
  const { onBack, onConfirm, backLabel, isConfirmDisabled, isPending } = use(
    TroopConfirmationContext,
  );

  return (
    <DialogFooter>
      <Button
        variant="outline"
        onClick={onBack}
        disabled={isPending}
      >
        {backLabel ?? t('Cancel')}
      </Button>
      <Button
        onClick={onConfirm}
        disabled={isConfirmDisabled || isPending}
      >
        {isPending ? t('Sending...') : t('Confirm')}
      </Button>
    </DialogFooter>
  );
};

const TargetTileName = ({ tileId }: { tileId: number }) => {
  const { t } = useTranslation();
  const { map } = useMap();
  const tile = map[tileId - 1];

  if (!tile) {
    return null;
  }

  const label = isOasisTile(tile)
    ? !isOccupiableOasisTile(tile)
      ? t('Wilderness')
      : isOccupiedOasisTile(tile)
        ? t('Occupied oasis')
        : t('Unoccupied oasis')
    : isOccupiedOccupiableTile(tile)
      ? tile.ownerVillage.name
      : t('Abandoned valley');

  return <>{label} </>;
};

type TroopConfirmationMovementDetailsProps = {
  formData: BaseTroopFormValues;
  originTileId?: number;
};

const TroopConfirmationMovementDetails = ({
  formData,
  originTileId,
}: TroopConfirmationMovementDetailsProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { effects } = useEffects();
  const { hero } = useHero();
  const { mapSize } = useServer();

  const resolvedOriginTileId = originTileId ?? currentVillage.tileId;

  const selectedTroops = useMemo(() => {
    return formData.units.filter((u) => u.selected > 0);
  }, [formData.units]);

  const travelDuration = useMemo(() => {
    return calculateTravelDuration({
      originTileId: resolvedOriginTileId,
      targetTileId: formData.target.tileId,
      mapSize,
      troops: selectedTroops.map((t) => ({
        unitId: t.unitId,
        amount: t.selected,
        tileId: currentVillage.tileId,
        sourceTileId: currentVillage.tileId,
      })),
      effects,
      heroSpeed: hero.stats.speed,
    });
  }, [
    currentVillage,
    formData.target.tileId,
    hero.stats.speed,
    mapSize,
    resolvedOriginTileId,
    selectedTroops,
    effects,
  ]);

  const distance = useMemo(() => {
    return calculateDistanceBetweenTiles(
      resolvedOriginTileId,
      formData.target.tileId,
      mapSize,
    );
  }, [formData.target.tileId, mapSize, resolvedOriginTileId]);

  const totalCarryCapacity = useMemo(() => {
    let total = 0;

    for (const unit of selectedTroops) {
      total += unit.selected * getUnitDefinition(unit.unitId).unitCarryCapacity;
    }

    return total;
  }, [selectedTroops]);

  const targetCoordinates = useMemo(() => {
    if (formData.target.x !== undefined && formData.target.y !== undefined) {
      return {
        x: formData.target.x,
        y: formData.target.y,
      };
    }

    return tileIdToCoordinates(formData.target.tileId, mapSize);
  }, [formData.target.tileId, formData.target.x, formData.target.y, mapSize]);

  return (
    <div className="space-y-2 tabular-nums">
      <div className="flex justify-between gap-2">
        <Text className="text-muted-foreground">{t('Target')}:</Text>
        <Text className="font-medium text-right">
          <Suspense fallback={null}>
            <TargetTileName tileId={formData.target.tileId} />
          </Suspense>
          ({targetCoordinates.x}|{targetCoordinates.y})
        </Text>
      </div>
      <div className="flex justify-between gap-2">
        <Text className="text-muted-foreground">{t('Distance')}:</Text>
        <Text className="font-medium">
          {t('{{count}} fields', { count: Number(distance.toFixed(1)) })}
        </Text>
      </div>
      <div className="flex justify-between gap-2">
        <Text className="text-muted-foreground">{t('Travel duration')}:</Text>
        <Text className="font-medium">{formatTime(travelDuration)}</Text>
      </div>
      <div className="flex justify-between gap-2">
        <Text className="text-muted-foreground">{t('Arrival time')}:</Text>
        <ArrivalTime travelDuration={travelDuration} />
      </div>
      <div className="flex justify-between gap-2">
        <Text className="text-muted-foreground">{t('Carry capacity')}:</Text>
        <Text className="inline-flex items-center gap-1 font-medium">
          <Icon
            type="unitCarryCapacity"
            className="size-4 shrink-0"
            shouldShowTooltip={false}
          />
          {formatNumber(totalCarryCapacity)}
        </Text>
      </div>
    </div>
  );
};

export const TroopMovementConfirmationContent = ({
  onBack,
  onConfirm,
  formData,
  title,
  tribe,
  originTileId,
  backLabel,
  hideMovementDetails = false,
  details,
  isConfirmDisabled,
  isPending,
  unitTableDetails,
  unitTableDetailsLabel,
}: TroopMovementConfirmationContentProps) => {
  return (
    <TroopConfirmationContent
      onBack={onBack}
      onConfirm={onConfirm}
      formData={formData}
      title={title}
      tribe={tribe}
      backLabel={backLabel}
      isConfirmDisabled={isConfirmDisabled}
      isPending={isPending}
      unitTableDetails={unitTableDetails}
      unitTableDetailsLabel={unitTableDetailsLabel}
    >
      <TroopConfirmationHeader />

      <div className="min-w-0 space-y-2">
        <div className="flex min-w-0 flex-col gap-4">
          <TroopConfirmationUnitTable />
        </div>

        {!hideMovementDetails && (
          <TroopConfirmationMovementDetails
            formData={formData}
            originTileId={originTileId}
          />
        )}

        {details}
      </div>

      <TroopConfirmationFooter />
    </TroopConfirmationContent>
  );
};

export const TroopMovementConfirmationModal = ({
  isOpen,
  onClose,
  ...props
}: TroopMovementConfirmationModalProps) => {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="sm:max-w-[425px]">
        <TroopMovementConfirmationContent
          onBack={onClose}
          {...props}
        />
      </DialogContent>
    </Dialog>
  );
};
