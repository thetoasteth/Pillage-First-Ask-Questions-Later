import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Resources } from '@pillage-first/types/models/resource';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from 'app/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from 'app/components/ui/form';
import { Slider } from 'app/components/ui/slider';
import { useIntl } from 'app/hooks/use-intl';
import { formatTime } from 'app/utils/time';
import { useSendResourcesForm } from '../hooks/use-send-resources-form';
import {
  getLowerResources,
  getTotalResources,
  resourceTypes,
} from '../utils/resources';
import { getFillAllocation, getOverflow } from '../utils/target-room';
import type { VillageOption } from '../utils/villages';
import { ResourceTransferConfirmationContent } from './confirmation-modal';
import { QueueImpactWarning } from './queue-impact-warning';
import { ResourceAmounts } from './resource-amounts';
import { ResourceSelector } from './resource-selector';
import { TargetVillageSelector } from './target-village-selector';

type SendResourcesFormProps = {
  initialTargetVillage?: VillageOption;
  isTargetVillageSelectorDisabled?: boolean;
  onCancel?: () => void;
  onSuccess?: () => void;
  title?: string;
};

type SendResourcesFormState = ReturnType<typeof useSendResourcesForm>;

type SendResourcesFormContentProps = {
  formState: SendResourcesFormState;
  header?: ReactNode;
  isTargetVillageSelectorDisabled?: boolean;
  onCancel?: () => void;
};

export const SendResourcesFormContent = ({
  formState,
  header,
  isTargetVillageSelectorDisabled = false,
  onCancel,
}: SendResourcesFormContentProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const {
    affectedUpgrades,
    availableMerchantAmount,
    availableResources,
    canSubmit,
    duration,
    form,
    marketplaceLevel,
    merchant,
    merchantAmount,
    onFormSubmit,
    repeatCount,
    safeResources,
    selectedResources,
    targetRoom,
    targetVillage,
    targetVillages,
    totalCapacity,
  } = formState;

  const totalSelectedResources = getTotalResources(selectedResources);

  const overflow = targetRoom
    ? getOverflow(selectedResources, targetRoom.room)
    : null;
  const hasOverflow = overflow !== null && getTotalResources(overflow) > 0;
  const hasReservedRoom =
    targetRoom !== null && getTotalResources(targetRoom.reserved) > 0;

  const reducedResources = safeResources
    ? getLowerResources(selectedResources, safeResources)
    : selectedResources;

  // Refills the space the reduction freed, never more than was selected.
  const rebalancedResources =
    safeResources && targetRoom
      ? getFillAllocation({
          availableResources: getLowerResources(
            availableResources,
            safeResources,
          ),
          minimumResources: reducedResources,
          targetRoom,
          totalCapacity: totalSelectedResources,
        })
      : null;
  const canRebalance =
    rebalancedResources !== null &&
    getTotalResources(rebalancedResources) >
      getTotalResources(reducedResources);

  const applyResources = (resources: Resources) => {
    for (const resource of resourceTypes) {
      form.setValue(`resources.${resource}`, resources[resource], {
        shouldValidate: true,
      });
    }
  };

  const disabledReason = (() => {
    if (canSubmit) {
      return null;
    }

    if (availableMerchantAmount === 0) {
      return t('No free merchants available.');
    }

    if (totalSelectedResources === 0) {
      return t('Select resources to send.');
    }

    if (totalSelectedResources > totalCapacity) {
      return t('Selected resources exceed available merchant capacity.');
    }

    if (!targetVillage) {
      return t('Select a target village.');
    }

    return t('Check resource amounts and try again.');
  })();

  return (
    <>
      {header}

      <Form {...form}>
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit(onFormSubmit)}
        >
          <Text className="font-medium">
            {t('Free merchants')}: {formatNumber(availableMerchantAmount)} /{' '}
            {formatNumber(marketplaceLevel)}
          </Text>

          <ResourceSelector
            availableResources={availableResources}
            merchantCapacity={merchant.merchantCapacity}
            safeResources={safeResources}
            selectedResources={selectedResources}
            targetRoom={targetRoom}
            totalCapacity={totalCapacity}
          />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs tabular-nums">
            <span>
              <span className="text-muted-foreground">{t('Selected')}: </span>
              <strong className="font-medium">
                {formatNumber(totalSelectedResources)} /{' '}
                {formatNumber(totalCapacity)}
              </strong>
            </span>
            <span>
              <span className="text-muted-foreground">{t('Merchants')}: </span>
              <strong className="font-medium">
                {formatNumber(merchantAmount)} /{' '}
                {formatNumber(availableMerchantAmount)}
              </strong>
            </span>
            {targetVillage && duration > 0 && (
              <span>
                <span className="text-muted-foreground">
                  {t('Travel time')}:{' '}
                </span>
                <strong className="font-medium">{formatTime(duration)}</strong>
              </span>
            )}
          </div>

          {affectedUpgrades.length > 0 && (
            <QueueImpactWarning
              affectedUpgrades={affectedUpgrades}
              onApply={applyResources}
              reducedResources={reducedResources}
              rebalancedResources={canRebalance ? rebalancedResources : null}
            />
          )}

          {hasOverflow && (
            <div
              role="status"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-warning tabular-nums"
            >
              <span>
                {t("Won't fit in {{villageName}} and may be lost:", {
                  villageName: targetVillage?.name,
                })}
              </span>
              <ResourceAmounts resources={overflow} />
            </div>
          )}

          {hasReservedRoom && (
            <Text className="text-xs text-muted-foreground">
              {t('Room on arrival leaves space for deliveries landing later.')}
            </Text>
          )}

          {targetRoom && repeatCount > 1 && (
            <Text className="text-xs text-muted-foreground">
              {t(
                'Room on arrival is for the first trip. Repeat trips may not fit.',
              )}
            </Text>
          )}

          <div className="flex flex-col gap-4 sm:flex-row">
            <TargetVillageSelector
              disabled={isTargetVillageSelectorDisabled}
              targetVillages={targetVillages}
            />

            <FormField
              control={form.control}
              name="repeatCount"
              render={({ field }) => (
                <FormItem className="flex max-w-48 w-full flex-col gap-2">
                  <div className="flex items-center justify-between gap-4">
                    <FormLabel>{t('Repeat')}</FormLabel>
                    <Text className="text-sm font-medium">
                      {formatNumber(field.value)}x
                    </Text>
                  </div>
                  <FormControl>
                    <div className="flex gap-2">
                      <Slider
                        min={1}
                        max={5}
                        step={1}
                        marks={[1, 5]}
                        value={[field.value]}
                        onValueChange={([value]) => {
                          field.onChange(value);
                        }}
                      />
                    </div>
                  </FormControl>
                </FormItem>
              )}
            />
          </div>

          {disabledReason && (
            <Text className="text-xs text-muted-foreground">
              {disabledReason}
            </Text>
          )}

          <DialogFooter>
            {onCancel ? (
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
              >
                {t('Cancel')}
              </Button>
            ) : null}
            <Button
              type="submit"
              disabled={!canSubmit}
            >
              {t('Send resources')}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
};

type SendResourcesConfirmationStepProps = {
  formState: SendResourcesFormState;
};

export const SendResourcesConfirmationStep = ({
  formState,
}: SendResourcesConfirmationStepProps) => {
  return (
    <ResourceTransferConfirmationContent
      onBack={formState.closeConfirmationStep}
      onConfirm={() => formState.onConfirm()}
      targetVillage={formState.targetVillage}
      resources={formState.selectedResources}
      repeatCount={formState.repeatCount}
      duration={formState.duration}
      merchantAmount={formState.merchantAmount}
      isPending={formState.isPending}
    />
  );
};

export const SendResourcesForm = ({
  initialTargetVillage,
  isTargetVillageSelectorDisabled = false,
  onCancel,
  onSuccess,
  title,
}: SendResourcesFormProps) => {
  const formState = useSendResourcesForm({ initialTargetVillage, onSuccess });

  return (
    <>
      <SendResourcesFormContent
        formState={formState}
        header={title ? <Text as="h2">{title}</Text> : null}
        isTargetVillageSelectorDisabled={isTargetVillageSelectorDisabled}
        onCancel={onCancel}
      />

      <Dialog
        open={formState.isConfirmationOpen}
        onOpenChange={(open) => !open && formState.closeConfirmationStep()}
      >
        <DialogContent>
          <SendResourcesConfirmationStep formState={formState} />
        </DialogContent>
      </Dialog>
    </>
  );
};
