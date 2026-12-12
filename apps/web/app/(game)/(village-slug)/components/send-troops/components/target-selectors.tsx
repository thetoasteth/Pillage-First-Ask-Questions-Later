import { useEffect, useId, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { Input } from 'app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import {
  createTroopFormTargetFromCoordinates,
  parseOptionalInteger,
} from '../utils/troop-form';

type TargetFormValues = {
  target: {
    tileId?: number;
    x?: number;
    y?: number;
  };
};

type PlayerVillageSelectorProps = {
  disabled?: boolean;
  excludedVillageIds?: number[];
};

const emptyVillageIds: number[] = [];

export const PlayerVillageSelector = ({
  disabled = false,
  excludedVillageIds = emptyVillageIds,
}: PlayerVillageSelectorProps) => {
  const { t } = useTranslation();
  const selectId = useId();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const { watch, setValue } = useFormContext<TargetFormValues>();
  const target = watch('target');

  const otherVillages = playerVillages.filter(
    (village) =>
      village.id !== currentVillage.id &&
      !excludedVillageIds.includes(village.id),
  );

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label
          htmlFor={selectId}
          className="text-sm font-medium shrink-0"
        >
          {t('Village:')}
        </label>
        <Select
          disabled={disabled || otherVillages.length === 0}
          value={target.tileId?.toString() ?? ''}
          onValueChange={(value) => {
            const tileId = Number.parseInt(value, 10);
            const village = otherVillages.find(
              (candidate) => candidate.tileId === tileId,
            );

            if (!village) {
              return;
            }

            setValue('target', {
              tileId,
              x: village.coordinates.x,
              y: village.coordinates.y,
            });
          }}
        >
          <SelectTrigger
            id={selectId}
            className="w-48 h-8"
          >
            <SelectValue placeholder={t('Select village')} />
          </SelectTrigger>
          <SelectContent>
            {otherVillages.map((village) => (
              <SelectItem
                key={village.id}
                value={village.tileId.toString()}
              >
                {village.name} ({village.coordinates.x}|{village.coordinates.y})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {!disabled && otherVillages.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t('You need another village to reinforce or relocate troops.')}
        </p>
      )}
    </div>
  );
};

type CoordinateSelectorProps = {
  disabled?: boolean;
};

export const CoordinateSelector = ({
  disabled = false,
}: CoordinateSelectorProps) => {
  const { t } = useTranslation();
  const xInputId = useId();
  const yInputId = useId();
  const { watch, setValue } = useFormContext<TargetFormValues>();
  const { mapSize } = useServer();
  const target = watch('target');

  const coordinateRadius = mapSize / 2;
  const minCoordinate = Math.ceil(-coordinateRadius);
  const maxCoordinate = Math.floor(coordinateRadius);

  const [xDraft, setXDraft] = useState<string>(() =>
    target.x !== undefined ? String(target.x) : '',
  );
  const [yDraft, setYDraft] = useState<string>(() =>
    target.y !== undefined ? String(target.y) : '',
  );

  useEffect(() => {
    setXDraft((currentDraft) => {
      if (target.x === undefined) {
        return currentDraft === '-' ? currentDraft : '';
      }
      const parsed = parseOptionalInteger(currentDraft);
      return parsed === target.x ? currentDraft : String(target.x);
    });
  }, [target.x]);

  useEffect(() => {
    setYDraft((currentDraft) => {
      if (target.y === undefined) {
        return currentDraft === '-' ? currentDraft : '';
      }
      const parsed = parseOptionalInteger(currentDraft);
      return parsed === target.y ? currentDraft : String(target.y);
    });
  }, [target.y]);

  const clampCoordinate = (coordinate: number | undefined) => {
    if (coordinate === undefined) {
      return undefined;
    }

    return Math.min(Math.max(coordinate, minCoordinate), maxCoordinate);
  };

  const updateTarget = (nextTarget: TargetFormValues['target']) => {
    const targetFromCoordinates = createTroopFormTargetFromCoordinates(
      nextTarget,
      mapSize,
    );

    setValue('target', {
      ...nextTarget,
      tileId: targetFromCoordinates.tileId,
    });
  };

  const handleCoordinateChange = (axis: 'x' | 'y', rawValue: string) => {
    const trimmed = rawValue.trim();

    if (trimmed !== '' && trimmed !== '-' && !/^-?\d+$/.test(trimmed)) {
      return;
    }

    if (axis === 'x') {
      setXDraft(trimmed);
    } else {
      setYDraft(trimmed);
    }

    if (trimmed === '' || trimmed === '-') {
      updateTarget({ ...target, [axis]: undefined });
      return;
    }

    const parsed = clampCoordinate(parseOptionalInteger(trimmed));
    updateTarget({ ...target, [axis]: parsed });
  };

  const handleCoordinateBlur = (axis: 'x' | 'y') => {
    const rawDraft = axis === 'x' ? xDraft : yDraft;
    const clamped = clampCoordinate(parseOptionalInteger(rawDraft));
    const normalized = clamped !== undefined ? String(clamped) : '';

    if (axis === 'x') {
      setXDraft(normalized);
    } else {
      setYDraft(normalized);
    }

    if (target[axis] !== clamped) {
      updateTarget({ ...target, [axis]: clamped });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-4">
        <div className="flex flex-col gap-1 w-20">
          <label
            htmlFor={xInputId}
            className="text-xs font-medium text-muted-foreground"
          >
            {t('x coordinate')}
          </label>
          <Input
            id={xInputId}
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={xDraft}
            onChange={(e) => handleCoordinateChange('x', e.target.value)}
            onBlur={() => handleCoordinateBlur('x')}
            className="w-16 h-8 tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1 w-20">
          <label
            htmlFor={yInputId}
            className="text-xs font-medium text-muted-foreground"
          >
            {t('y coordinate')}
          </label>
          <Input
            id={yInputId}
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={yDraft}
            onChange={(e) => handleCoordinateChange('y', e.target.value)}
            onBlur={() => handleCoordinateBlur('y')}
            className="w-16 h-8 tabular-nums"
          />
        </div>
      </div>
    </div>
  );
};
