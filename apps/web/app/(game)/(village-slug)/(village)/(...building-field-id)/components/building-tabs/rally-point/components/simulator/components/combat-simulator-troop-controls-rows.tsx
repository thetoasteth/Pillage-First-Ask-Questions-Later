import { useTranslation } from 'react-i18next';
import { GiAnvil } from 'react-icons/gi';
import { LuHash } from 'react-icons/lu';
import {
  getUnitsByTribe,
  getUnitsByTribeWithHero,
  isSmithyUpgradeableUnit,
} from '@pillage-first/game-assets/utils/units';
import type { CombatTroop } from '@pillage-first/types/models/combat';
import type { Tribe } from '@pillage-first/types/models/tribe';
import type { UnitId } from '@pillage-first/types/models/unit';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Checkbox } from 'app/components/ui/checkbox';
import { Input } from 'app/components/ui/input';
import { LevelInputPopover } from './level-input-popover';

type CombatSimulatorTroopControlsProps = {
  id: string;
  tribe: Tribe;
  includeHero?: boolean;
  troops: CombatTroop[];
  onTroopsChange: (troops: CombatTroop[]) => void;
  onSmithyImprovementLevelChange: (
    unitId: UnitId,
    smithyImprovementLevel: number,
  ) => void;
};

const updateTroopAmount = (
  troops: CombatTroop[],
  unitId: UnitId,
  amount: number,
) => {
  return troops.map((troop) =>
    troop.unitId === unitId ? { ...troop, amount } : troop,
  );
};

export const CombatSimulatorTroopControls = ({
  id,
  tribe,
  includeHero = false,
  troops,
  onTroopsChange,
  onSmithyImprovementLevelChange,
}: CombatSimulatorTroopControlsProps) => {
  const { t } = useTranslation();
  const baseUnits = getUnitsByTribe(tribe);
  const allUnits = includeHero ? getUnitsByTribeWithHero(tribe) : baseUnits;
  const troopByUnitId = new Map(troops.map((troop) => [troop.unitId, troop]));
  const heroTroop = troopByUnitId.get('HERO');
  const amountLabel = t('Amount');
  const smithyImprovementLevelLabel = t('Smithy improvement level');
  const heroLabel = t('Include hero');
  const showSmithyRow = tribe !== 'nature';

  const handleAmountChange = (unitId: UnitId, rawValue: number) => {
    onTroopsChange(
      updateTroopAmount(
        troops,
        unitId,
        Number.isFinite(rawValue) && rawValue > 0 ? Math.trunc(rawValue) : 0,
      ),
    );
  };

  return (
    <div className="border-t border-border">
      {/* Compact single-row fixed table for narrow desktop / tablet / wide desktop (sm+) */}
      <div className="hidden sm:block">
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <thead className="border-b border-border">
            <tr>
              <th className="w-8 xl:w-10 border-r border-border" />
              {allUnits.map((unitDef) => (
                <th
                  key={unitDef.id}
                  className="px-0.5 py-1.5 xl:p-2 text-center border-r last:border-r-0 border-border"
                >
                  <div className="flex justify-center">
                    <Icon
                      type={unitIdToUnitIconMapper(unitDef.id)}
                      className="size-4.5 md:size-5"
                    />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="border-b last:border-b-0 border-border">
            <tr>
              <td className="w-8 xl:w-10 border-r border-border p-1">
                <div
                  className="flex justify-center"
                  data-tooltip-content={amountLabel}
                  data-tooltip-id="general-tooltip"
                >
                  <span className="sr-only">{amountLabel}</span>
                  <LuHash className="size-4 md:size-5" />
                </div>
              </td>
              {allUnits.map((unit) => {
                const troop = troopByUnitId.get(unit.id);

                return (
                  <td
                    key={unit.id}
                    className="h-8 p-0.5 xl:p-1 text-center border-r last:border-r-0 border-border"
                  >
                    {unit.id === 'HERO' ? (
                      <div className="flex justify-center">
                        <Checkbox
                          aria-label={heroLabel}
                          checked={(troop?.amount ?? 0) > 0}
                          onCheckedChange={(checked) => {
                            onTroopsChange(
                              updateTroopAmount(
                                troops,
                                unit.id,
                                checked === true ? 1 : 0,
                              ),
                            );
                          }}
                        />
                      </div>
                    ) : (
                      <Input
                        aria-label={t('{{unitName}} amount', {
                          unitName: t(`UNITS.${unit.id}.NAME`),
                        })}
                        autoComplete="off"
                        className="mx-auto max-w-12 px-0.5! text-center text-xs md:text-sm tabular-nums"
                        hideSpinner
                        min={0}
                        placeholder="0"
                        size="sm"
                        type="number"
                        value={(troop?.amount ?? 0) === 0 ? '' : troop?.amount}
                        onFocus={(event) => {
                          event.currentTarget.select();
                        }}
                        onChange={(event) => {
                          handleAmountChange(
                            unit.id,
                            event.currentTarget.valueAsNumber,
                          );
                        }}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
          {showSmithyRow && (
            <tbody className="border-b last:border-b-0 border-border">
              <tr>
                <td className="w-8 xl:w-10 border-r border-border p-1">
                  <div
                    className="flex justify-center"
                    data-tooltip-content={smithyImprovementLevelLabel}
                    data-tooltip-id="general-tooltip"
                  >
                    <span className="sr-only">
                      {smithyImprovementLevelLabel}
                    </span>
                    <GiAnvil className="size-4 md:size-5" />
                  </div>
                </td>
                {allUnits.map((unit) => {
                  const troop = troopByUnitId.get(unit.id);

                  return (
                    <td
                      key={unit.id}
                      className="h-8 p-0.5 xl:p-1 text-center border-r last:border-r-0 border-border"
                    >
                      {unit.id !== 'HERO' && isSmithyUpgradeableUnit(unit) && (
                        <LevelInputPopover
                          className="mx-auto max-w-12 px-0.5! text-center text-xs md:text-sm tabular-nums"
                          id={`combat-simulator-${id}-${unit.id}-smithy-improvement-level`}
                          inputSize="sm"
                          label={smithyImprovementLevelLabel}
                          title={t('{{unitName}} level', {
                            unitName: t(`UNITS.${unit.id}.NAME`),
                          })}
                          value={troop?.smithyImprovementLevel ?? 0}
                          onValueChange={(value) => {
                            onSmithyImprovementLevelChange(unit.id, value);
                          }}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          )}
        </table>
      </div>

      {/* Wrapping 5x2 grid for mobile (< sm) so all units stay visible and thumb-friendly */}
      <div className="sm:hidden">
        <div className="grid grid-cols-5">
          {baseUnits.map((unit) => {
            const troop = troopByUnitId.get(unit.id);
            const canUpgrade = showSmithyRow && isSmithyUpgradeableUnit(unit);

            return (
              <div
                key={unit.id}
                className="flex flex-col items-center gap-1.5 border-r border-b border-border p-1.5 [&:nth-child(5n)]:border-r-0 [&:nth-last-child(-n+5)]:border-b-0"
              >
                <Icon
                  type={unitIdToUnitIconMapper(unit.id)}
                  className="size-5 shrink-0"
                />
                <Input
                  aria-label={t('{{unitName}} amount', {
                    unitName: t(`UNITS.${unit.id}.NAME`),
                  })}
                  autoComplete="off"
                  className="px-1! text-center text-sm tabular-nums"
                  hideSpinner
                  min={0}
                  placeholder="0"
                  size="sm"
                  type="number"
                  value={(troop?.amount ?? 0) === 0 ? '' : troop?.amount}
                  onFocus={(event) => {
                    event.currentTarget.select();
                  }}
                  onChange={(event) => {
                    handleAmountChange(
                      unit.id,
                      event.currentTarget.valueAsNumber,
                    );
                  }}
                />
                {showSmithyRow && (
                  <div className="flex h-7 w-full items-center justify-center gap-1">
                    {canUpgrade && (
                      <>
                        <GiAnvil
                          aria-hidden="true"
                          className="size-3 shrink-0 text-muted-foreground"
                        />
                        <LevelInputPopover
                          className="h-7! w-9! px-0.5! text-center text-xs tabular-nums"
                          id={`combat-simulator-${id}-${unit.id}-smithy-improvement-level-mobile`}
                          inputSize="sm"
                          label={smithyImprovementLevelLabel}
                          title={t('{{unitName}} level', {
                            unitName: t(`UNITS.${unit.id}.NAME`),
                          })}
                          value={troop?.smithyImprovementLevel ?? 0}
                          onValueChange={(value) => {
                            onSmithyImprovementLevelChange(unit.id, value);
                          }}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {includeHero && (
          <div className="flex items-center justify-between border-t border-border bg-muted/25 px-3 py-2">
            <label
              className="flex cursor-pointer items-center gap-2 text-sm font-medium"
              htmlFor={`combat-simulator-${id}-include-hero-mobile`}
            >
              <Icon
                type={unitIdToUnitIconMapper('HERO')}
                className="size-5"
              />
              <span>{heroLabel}</span>
            </label>
            <Checkbox
              aria-label={heroLabel}
              checked={(heroTroop?.amount ?? 0) > 0}
              id={`combat-simulator-${id}-include-hero-mobile`}
              onCheckedChange={(checked) => {
                onTroopsChange(
                  updateTroopAmount(troops, 'HERO', checked === true ? 1 : 0),
                );
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
