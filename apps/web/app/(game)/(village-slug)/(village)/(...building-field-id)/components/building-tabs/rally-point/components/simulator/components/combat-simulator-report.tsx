import { useMutation } from '@tanstack/react-query';
import { use, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BattleReportTables,
  Report,
  ReportHeader,
} from 'app/(game)/(village-slug)/components/report';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { CombatSimulatorContext } from '../providers/combat-simulator-context';
import {
  type CombatSimulatorFormState,
  toCombatSimulatorRequest,
} from '../utils/combat-simulator-form';

export const CombatSimulatorReport = () => {
  const { t } = useTranslation();
  const { apiClient } = use(ApiContext);
  const { state } = use(CombatSimulatorContext)!;
  const [lastSimulatedKey, setLastSimulatedKey] = useState<string | null>(null);

  const currentStateKey = useMemo(() => JSON.stringify(state), [state]);

  const hasAnyTroops = useMemo(() => {
    const hasAttackerTroops = state.attacker.troops.some(
      ({ amount }) => amount > 0,
    );
    const hasDefenderTroops = state.defender.troops.some(
      ({ amount }) => amount > 0,
    );
    const hasReinforcementTroops = state.defender.reinforcements.some(
      (reinforcement) => reinforcement.troops.some(({ amount }) => amount > 0),
    );

    return hasAttackerTroops || hasDefenderTroops || hasReinforcementTroops;
  }, [state]);

  const {
    mutate,
    data: report,
    isError,
    isPending,
  } = useMutation({
    mutationFn: async ({
      formState,
    }: {
      formState: CombatSimulatorFormState;
      stateKey: string;
    }) => {
      const body = toCombatSimulatorRequest(formState);

      const { data } = await apiClient.query('/combat-simulator', { body });
      return data;
    },
    onSuccess: (_data, variables) => {
      setLastSimulatedKey(variables.stateKey);
    },
  });

  const scrollToReport = useCallback((element: HTMLDivElement | null) => {
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const hasInputsChanged =
    report !== undefined &&
    lastSimulatedKey !== null &&
    lastSimulatedKey !== currentStateKey;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
        {hasInputsChanged && (
          <Text className="text-xs text-warning">
            {t('Inputs changed — re-run simulation')}
          </Text>
        )}
        <Button
          className="w-fit"
          disabled={isPending || !hasAnyTroops}
          onClick={() =>
            mutate({ formState: state, stateKey: currentStateKey })
          }
        >
          {isPending ? t('Simulating...') : t('Simulate')}
        </Button>
      </div>
      {isError && (
        <Text role="alert">{t('Simulation failed. Please try again.')}</Text>
      )}
      {report && (
        <div ref={scrollToReport}>
          <Report report={report}>
            <ReportHeader />
            <BattleReportTables />
          </Report>
        </div>
      )}
    </div>
  );
};
