import type { FieldValues, SubmitHandler } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  type SendTroopsEventType,
  useVillageTroops,
} from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { useDialog } from 'app/hooks/use-dialog';
import type { BaseTroopFormValues } from '../utils/schema';
import { type TroopFormOptions, useTroopForm } from './use-troop-form';

type MovementValidationType =
  | 'reinforcements'
  | 'relocation'
  | 'findNewVillage'
  | 'attack'
  | 'raid'
  | 'oasisOccupation';

type UseTroopMovementFormOptions<T extends FieldValues & BaseTroopFormValues> =
  {
    schema: z.core.$ZodType<T>;
    formOptions: TroopFormOptions<T>;
    getMovementValidationType: (data: T) => MovementValidationType;
    getEventType: (data: T) => SendTroopsEventType;
    canConfirm?: (data: T) => boolean;
    onSuccess?: () => void;
  };

export const useTroopMovementForm = <
  T extends FieldValues & BaseTroopFormValues,
>({
  schema,
  formOptions,
  getMovementValidationType,
  getEventType,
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
    data: formData,
  } = useDialog<T>();

  const onFormSubmit: SubmitHandler<T> = async (data) => {
    if (isValidating) {
      return;
    }

    const isValid = await validateTroopMovementAsync(
      data,
      getMovementValidationType(data),
    );

    if (isValid) {
      openConfirmationStep(data);
    }
  };

  const onConfirm = form.handleSubmit((latestFormData) => {
    if (!formData || isSendingTroops) {
      return;
    }

    if (canConfirm && !canConfirm(latestFormData)) {
      return;
    }

    sendTroops(
      {
        type: getEventType(latestFormData),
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
  }, closeConfirmationStep);

  return {
    form,
    formData,
    isConfirmationStepOpen,
    isPending: isValidating || isSendingTroops,
    isSendingTroops,
    isValidating,
    onConfirm,
    onFormSubmit,
    closeConfirmationStep,
  };
};
