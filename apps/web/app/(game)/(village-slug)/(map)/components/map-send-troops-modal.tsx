import { useTranslation } from 'react-i18next';
import type { Tile } from '@pillage-first/types/models/tile';
import type { Tribe } from '@pillage-first/types/models/tribe';
import { tileIdToCoordinates } from '@pillage-first/utils/map';
import { AttackOrRaidModal } from 'app/(game)/(village-slug)/(map)/components/attack-or-raid-modal';
import { TroopMovementConfirmationContent } from 'app/(game)/(village-slug)/components/send-troops/components/confirmation-modal';
import { ReinforcementRelocationActionSelector } from 'app/(game)/(village-slug)/components/send-troops/components/reinforcement-relocation-action-selector';
import { SendTroopsModalContent } from 'app/(game)/(village-slug)/components/send-troops/components/send-troops-modal';
import { useFoundNewVillageTroopForm } from 'app/(game)/(village-slug)/components/send-troops/hooks/use-found-new-village-troop-form';
import { useReinforcementRelocationTroopForm } from 'app/(game)/(village-slug)/components/send-troops/hooks/use-reinforcement-relocation-troop-form';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { Dialog, DialogContent } from 'app/components/ui/dialog';

type MapSendTroopsTarget = {
  tileId: Tile['id'];
  tribe?: Tribe;
  isUnoccupiedOasis?: boolean;
  isOasis?: boolean;
};

export type MapSendTroopsAction = {
  mode: 'attack-or-raid' | 'found-new-village' | 'reinforcement';
  offensiveAction?: 'attack' | 'raid';
  isOffensiveActionSelectionEnabled?: boolean;
  isRelocationEnabled?: boolean;
  target: MapSendTroopsTarget;
};

type MapSendTroopsModalProps = {
  action: MapSendTroopsAction | null;
  isOpen: boolean;
  onClose: () => void;
};

type FoundNewVillageModalProps = {
  isOpen: boolean;
  onClose: () => void;
  targetTileId: Tile['id'];
};

const FoundNewVillageModal = ({
  isOpen,
  onClose,
  targetTileId,
}: FoundNewVillageModalProps) => {
  const { t } = useTranslation();
  const {
    closeConfirmationStep,
    disabledUnitTiers,
    form,
    formData,
    isConfirmationStepOpen,
    isSendingTroops,
    isValidating,
    maxUnits,
    onConfirm,
    onFormSubmit,
    tribe,
  } = useFoundNewVillageTroopForm({ targetTileId, onSuccess: onClose });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        {isConfirmationStepOpen && formData ? (
          <TroopMovementConfirmationContent
            onBack={closeConfirmationStep}
            onConfirm={onConfirm}
            formData={formData}
            title={t('Found a new village')}
            tribe={tribe}
            backLabel={t('Back')}
            isPending={isSendingTroops}
          />
        ) : (
          <SendTroopsModalContent
            onClose={onClose}
            onSubmit={onFormSubmit}
            title={t('Found a new village')}
            form={form}
            units={{
              disabledUnitTiers,
              maxUnits,
            }}
            target={{
              selector: 'coordinates',
              isDisabled: true,
            }}
            footer={{
              isSubmitDisabled: isValidating,
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

type ReinforceVillageModalProps = {
  isOpen: boolean;
  isOasisTarget?: boolean;
  isRelocationEnabled?: boolean;
  onClose: () => void;
  targetTileId: Tile['id'];
};

const ReinforceVillageModal = ({
  isOpen,
  isOasisTarget = false,
  isRelocationEnabled = true,
  onClose,
  targetTileId,
}: ReinforceVillageModalProps) => {
  const { t } = useTranslation();
  const { mapSize } = useServer();
  const {
    closeConfirmationStep,
    form,
    formData,
    isConfirmationStepOpen,
    isSendingTroops,
    isValidating,
    onConfirm,
    onFormSubmit,
    tribe,
  } = useReinforcementRelocationTroopForm({
    action: 'reinforcement',
    targetTileId,
    onSuccess: onClose,
  });

  const targetCoordinates = tileIdToCoordinates(targetTileId, mapSize);
  const confirmationTitle =
    formData?.action === 'reinforcement' ? t('Reinforcement') : t('Relocation');

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        {isConfirmationStepOpen && formData ? (
          <TroopMovementConfirmationContent
            onBack={closeConfirmationStep}
            onConfirm={onConfirm}
            formData={formData}
            title={confirmationTitle}
            tribe={tribe}
            backLabel={t('Back')}
            isPending={isSendingTroops}
          />
        ) : (
          <SendTroopsModalContent
            onClose={onClose}
            onSubmit={onFormSubmit}
            title={
              isRelocationEnabled
                ? t('Reinforce or relocate')
                : t('Reinforcement')
            }
            form={form}
            target={
              isOasisTarget
                ? {
                    selector: null,
                    extraContent: (
                      <>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-medium text-muted-foreground">
                            {t('Target')}
                          </span>
                          <span className="inline-flex h-8 items-center rounded-md border border-border bg-muted/50 px-2.5 text-sm font-medium tabular-nums">
                            {t('Occupied oasis')} ({targetCoordinates.x}|
                            {targetCoordinates.y})
                          </span>
                        </div>
                        <ReinforcementRelocationActionSelector
                          isRelocationEnabled={isRelocationEnabled}
                        />
                      </>
                    ),
                  }
                : {
                    selector: 'playerVillage',
                    isDisabled: true,
                    extraContent: (
                      <ReinforcementRelocationActionSelector
                        isRelocationEnabled={isRelocationEnabled}
                      />
                    ),
                  }
            }
            footer={{
              isSubmitDisabled: isValidating,
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

export const MapSendTroopsModal = ({
  action,
  isOpen,
  onClose,
}: MapSendTroopsModalProps) => {
  if (!action) {
    return null;
  }

  const key = `${action.mode}-${action.target.tileId}-${action.offensiveAction ?? 'attack'}-${action.isOffensiveActionSelectionEnabled ?? true}-${action.isRelocationEnabled ?? true}-${action.target.tribe ?? 'unknown'}-${action.target.isUnoccupiedOasis ?? false}-${action.target.isOasis ?? false}`;

  if (action.mode === 'found-new-village') {
    return (
      <FoundNewVillageModal
        key={key}
        isOpen={isOpen}
        onClose={onClose}
        targetTileId={action.target.tileId}
      />
    );
  }

  if (action.mode === 'attack-or-raid') {
    return (
      <AttackOrRaidModal
        key={key}
        action={action.offensiveAction}
        isActionSelectionEnabled={action.isOffensiveActionSelectionEnabled}
        isOpen={isOpen}
        onClose={onClose}
        target={action.target}
      />
    );
  }

  return (
    <ReinforceVillageModal
      key={key}
      isOpen={isOpen}
      isOasisTarget={action.target.isOasis ?? !action.isRelocationEnabled}
      isRelocationEnabled={action.isRelocationEnabled}
      onClose={onClose}
      targetTileId={action.target.tileId}
    />
  );
};
