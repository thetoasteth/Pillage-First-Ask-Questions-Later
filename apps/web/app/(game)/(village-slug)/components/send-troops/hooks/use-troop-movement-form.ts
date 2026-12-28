import type { FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  type TroopMission,
  useVillageTroops,
} from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { useDialog } from 'app/hooks/use-dialog';
import type { BaseTroopFormValues } from '../utils/schema';
import { type TroopFormOptions, useTroopForm } from './use-troop-form';

type UseTroopMovementFormOptions<T extends FieldValues & BaseTroopFormValues> =
  {
    schema: z.core.$ZodType<T>;
    formOptions: TroopFormOptions<T>;
    getMission: (data: T) => TroopMission;
    prepareConfirmation?: (data: T) => T;
    canConfirm?: (data: T) => boolean;
    onSuccess?: () => void;
  };

export const useTroopMovementForm = <
  T extends FieldValues & BaseTroopFormValues,
>({
  schema,
  formOptions,
  getMission,
  prepareConfirmation,
  canConfirm,
  onSuccess,
}: UseTroopMovementFormOptions<T>) => {
  const { t } = useTranslation();
  const gameToast = useGameToast();
  const { sendTroops, isSendingTroops } = useVillageTroops();
  const {
    form,
    getBaseEventArgs,
    isValidating,
    resetForm,
    validateTroopMovementAsync,
  } = useTroopForm(schema, formOptions);

  const {
    isOpen: isConfirmationStepOpen,
    openModal: openConfirmationStep,
    closeModal: closeConfirmationStep,
    data: confirmation,
  } = useDialog<{ original: T; validatedType: TroopMission['type'] }>();

  const dismissConfirmation = () => {
    if (confirmation && prepareConfirmation) {
      form.reset(confirmation.original, {
        keepDefaultValues: true,
        keepErrors: true,
      });
    }

    closeConfirmationStep();
  };

  const onFormSubmit = async (original: T) => {
    if (isValidating) {
      return;
    }

    const prepared = prepareConfirmation?.(original) ?? original;
    const mission = getMission(prepared);

    if (!(await validateTroopMovementAsync(prepared, mission))) {
      return;
    }

    if (prepared !== original) {
      form.reset(prepared, { keepDefaultValues: true });
    }

    openConfirmationStep({ original, validatedType: mission.type });
  };

  const onConfirm = form.handleSubmit(async (latestFormData) => {
    if (!confirmation || isValidating || isSendingTroops) {
      return;
    }

    if (canConfirm && !canConfirm(latestFormData)) {
      return;
    }

    const mission = getMission(latestFormData);

    if (
      mission.type !== confirmation.validatedType &&
      !(await validateTroopMovementAsync(latestFormData, mission))
    ) {
      dismissConfirmation();
      return;
    }

    sendTroops(
      {
        ...mission,
        ...getBaseEventArgs(latestFormData),
      },
      {
        onSuccess: () => {
          gameToast('troops-sent', t('Troops sent'), {
            variant: 'success',
          });
          resetForm();
          closeConfirmationStep();
          onSuccess?.();
        },
        onError: () => {
          gameToast(
            'troops-send-failed',
            t('Could not send troops. Please try again.'),
            { variant: 'error' },
          );
        },
      },
    );
  }, dismissConfirmation);

  return {
    form,
    formData: confirmation?.original ?? null,
    isConfirmationStepOpen,
    isPending: isValidating || isSendingTroops,
    isSendingTroops,
    isValidating,
    onConfirm,
    onFormSubmit,
    closeConfirmationStep: dismissConfirmation,
  };
};
