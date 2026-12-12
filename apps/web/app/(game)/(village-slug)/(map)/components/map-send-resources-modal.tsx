import { useTranslation } from 'react-i18next';
import {
  SendResourcesConfirmationStep,
  SendResourcesFormContent,
} from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/send-resources-form';
import { useSendResourcesForm } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/hooks/use-send-resources-form';
import type { VillageOption } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/utils/villages';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';

export type MapSendResourcesAction = {
  targetVillage: VillageOption;
};

type MapSendResourcesModalProps = {
  action: MapSendResourcesAction | null;
  isOpen: boolean;
  onClose: () => void;
};

type MapSendResourcesModalContentProps = {
  targetVillage: VillageOption;
  isOpen: boolean;
  onClose: () => void;
};

const MapSendResourcesModalContent = ({
  targetVillage,
  isOpen,
  onClose,
}: MapSendResourcesModalContentProps) => {
  const { t } = useTranslation();
  const formState = useSendResourcesForm({
    initialTargetVillage: targetVillage,
    onSuccess: onClose,
  });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        {formState.isConfirmationOpen ? (
          <SendResourcesConfirmationStep formState={formState} />
        ) : (
          <SendResourcesFormContent
            formState={formState}
            header={
              <DialogHeader>
                <DialogTitle>{t('Send resources')}</DialogTitle>
              </DialogHeader>
            }
            isTargetVillageSelectorDisabled
            onCancel={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

export const MapSendResourcesModal = ({
  action,
  isOpen,
  onClose,
}: MapSendResourcesModalProps) => {
  if (!action) {
    return null;
  }

  return (
    <MapSendResourcesModalContent
      key={action.targetVillage.id}
      targetVillage={action.targetVillage}
      isOpen={isOpen}
      onClose={onClose}
    />
  );
};
