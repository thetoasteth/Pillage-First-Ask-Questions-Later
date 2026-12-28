import { clsx } from 'clsx';
import { useId, useMemo } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { Unit } from '@pillage-first/types/models/unit';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { FormControl, FormField, FormItem } from 'app/components/ui/form';
import { Input } from 'app/components/ui/input';
import { useIntl } from 'app/hooks/use-intl';

const displayGroups: Unit['category'][] = [
  'infantry',
  'cavalry',
  'siege',
  'administration',
];

type UnitSelectorProps = {
  disabledUnitTiers?: Unit['tier'][];
  maxUnits?: { unitId: Unit['id']; amount: number }[];
  maxTotalUnits?: number;
};

const EMPTY_DISABLED_UNIT_TIERS: Unit['tier'][] = [];
const EMPTY_MAX_UNITS: NonNullable<UnitSelectorProps['maxUnits']> = [];

export const UnitSelector = ({
  disabledUnitTiers = EMPTY_DISABLED_UNIT_TIERS,
  maxUnits = EMPTY_MAX_UNITS,
  maxTotalUnits,
}: UnitSelectorProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const idPrefix = useId();
  const { control, setValue } = useFormContext<{
    units: {
      unitId: Unit['id'];
      selected: number;
      available: number;
      tier: Unit['tier'];
      category: Unit['category'];
    }[];
  }>();

  const units = useWatch({ control, name: 'units' }) || [];

  const maxAmountByUnitId = useMemo(() => {
    return new Map(maxUnits.map(({ unitId, amount }) => [unitId, amount]));
  }, [maxUnits]);

  let totalSelectedAmount = 0;

  for (const unit of units) {
    totalSelectedAmount += unit.selected;
  }

  const groupedUnits: Partial<
    Record<Unit['category'], ({ index: number } & (typeof units)[number])[]>
  > = {};

  for (const [index, unit] of units.entries()) {
    const groupKey =
      unit.category === 'hero' ? 'administration' : unit.category;
    if (!groupedUnits[groupKey]) {
      groupedUnits[groupKey] = [];
    }
    groupedUnits[groupKey].push({ ...unit, index });
  }

  const handleMaxClick = (
    index: number,
    available: number,
    unitId: Unit['id'],
  ) => {
    const unit = units[index];
    const maxTotalAmount =
      maxTotalUnits === undefined
        ? available
        : maxTotalUnits - totalSelectedAmount + (unit?.selected ?? 0);
    const maxAmount = maxAmountByUnitId.get(unitId) ?? available;
    const maxSelectable = Math.max(
      0,
      Math.min(available, maxAmount, maxTotalAmount),
    );
    const nextValue =
      (unit?.selected ?? 0) === maxSelectable && maxSelectable > 0
        ? 0
        : maxSelectable;
    setValue(`units.${index}.selected`, nextValue, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-4">
        {displayGroups.map((group) => {
          const categoryUnits = groupedUnits[group] ?? [];

          return (
            <div
              key={group}
              className="flex min-w-0 flex-col gap-2"
            >
              <div className="flex flex-col gap-4 w-full">
                {categoryUnits.map((unit) => {
                  const isTierDisabled = disabledUnitTiers.includes(unit.tier);
                  const isAvailable = unit.available > 0;
                  const maxTotalAmount =
                    maxTotalUnits === undefined
                      ? unit.available
                      : maxTotalUnits - totalSelectedAmount + unit.selected;
                  const maxAmount =
                    maxAmountByUnitId.get(unit.unitId) ?? unit.available;
                  const maxSelectableAmount = Math.max(
                    0,
                    Math.min(unit.available, maxAmount, maxTotalAmount),
                  );
                  const isPartyFull =
                    maxTotalUnits !== undefined &&
                    maxSelectableAmount <= 0 &&
                    unit.selected <= 0;
                  const isDisabled =
                    isTierDisabled || !isAvailable || isPartyFull;
                  const unitName = t(`UNITS.${unit.unitId}.NAME`);
                  const inputId = `${idPrefix}-unit-${unit.unitId}`;

                  return (
                    <div
                      key={unit.unitId}
                      className={clsx(
                        'flex flex-col items-center gap-2',
                        isDisabled && 'opacity-50',
                      )}
                    >
                      <div className="flex justify-between w-full gap-2">
                        <label
                          htmlFor={inputId}
                          className="cursor-pointer inline-flex items-center"
                        >
                          <Icon
                            type={unitIdToUnitIconMapper(unit.unitId)}
                            className="size-5"
                          />
                          <span className="sr-only">{unitName}</span>
                        </label>
                        <button
                          type="button"
                          disabled={isDisabled}
                          aria-label={t('Select {{unitName}} ({{amount}})', {
                            unitName,
                            amount: formatNumber(unit.available),
                          })}
                          className={clsx(
                            'text-sm font-medium tabular-nums',
                            !isDisabled && 'cursor-pointer hover:underline',
                            !isDisabled && isAvailable
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-muted-foreground',
                          )}
                          onClick={() => {
                            handleMaxClick(
                              unit.index,
                              unit.available,
                              unit.unitId,
                            );
                          }}
                        >
                          ({formatNumber(unit.available)})
                        </button>
                      </div>

                      <FormField
                        control={control}
                        name={`units.${unit.index}.selected`}
                        render={({ field }) => (
                          <FormItem className="w-full space-y-2">
                            <FormControl>
                              <Input
                                {...field}
                                value={field.value === 0 ? '' : field.value}
                                placeholder="0"
                                id={inputId}
                                aria-label={unitName}
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={maxSelectableAmount}
                                disabled={isDisabled}
                                className="px-2 text-left w-full tabular-nums"
                                onChange={(event) => {
                                  if (event.target.value === '') {
                                    field.onChange(0);
                                    return;
                                  }

                                  const parsed = event.target.valueAsNumber;

                                  if (Number.isNaN(parsed)) {
                                    field.onChange(0);
                                    return;
                                  }

                                  field.onChange(
                                    Math.max(
                                      0,
                                      Math.min(
                                        Math.trunc(parsed),
                                        maxSelectableAmount,
                                      ),
                                    ),
                                  );
                                }}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
