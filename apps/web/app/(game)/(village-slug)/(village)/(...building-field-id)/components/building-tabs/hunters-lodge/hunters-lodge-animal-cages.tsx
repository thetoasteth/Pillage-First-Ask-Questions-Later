import { use } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuClock } from 'react-icons/lu';
import {
  ANIMAL_CAGE_BASE_DURATION,
  ANIMAL_CAGE_COST,
} from '@pillage-first/game-assets/utils/hunters-lodge';
import { calculateMaxUnits } from '@pillage-first/game-assets/utils/units';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { CageProductionTable } from 'app/(game)/(village-slug)/components/cage-production-table';
import { ErrorBag } from 'app/(game)/(village-slug)/components/error-bag';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useResourceAvailability } from 'app/(game)/(village-slug)/hooks/current-village/use-has-enough-resources';
import { useCageProductionQueue } from 'app/(game)/(village-slug)/hooks/use-cage-production-queue';
import { useCreateEvent } from 'app/(game)/(village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(village-slug)/hooks/use-developer-settings';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(village-slug)/providers/current-village-live-resources-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { currentVillageCacheKey } from 'app/(game)/constants/query-keys';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Slider } from 'app/components/ui/slider';
import { randomUuid } from 'app/utils/random-uuid';
import { formatTime } from 'app/utils/time';

export const HuntersLodgeAnimalCages = () => {
  const { t } = useTranslation();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { serverSpeed } = useServer();
  const { createEvent } = useCreateEvent('animalCageProduction');
  const { batches } = useCageProductionQueue('animalCageProduction');
  const { developerSettings } = useDeveloperSettings();
  const { isFreeUnitTrainingEnabled, isInstantUnitTrainingEnabled } =
    developerSettings;

  const form = useForm({ defaultValues: { amount: 0 } });
  const { register, handleSubmit, setValue, watch } = form;
  const rawAmount = watch('amount');
  const amount = Number.isFinite(rawAmount)
    ? Math.max(0, Math.trunc(rawAmount))
    : 0;

  const individualCageCost = isFreeUnitTrainingEnabled
    ? [0, 0, 0, 0]
    : ANIMAL_CAGE_COST;
  const maxCages = isFreeUnitTrainingEnabled
    ? 1000
    : calculateMaxUnits(currentResources, individualCageCost);
  const sliderAmount = Math.min(amount, maxCages);
  const isAmountValid =
    Number.isFinite(rawAmount) && amount > 0 && amount <= maxCages;
  const totalCost = individualCageCost.map((cost) => cost * amount);
  const { errorBag } = useResourceAvailability(totalCost);
  const durationPerCage = isInstantUnitTrainingEnabled
    ? 0
    : ANIMAL_CAGE_BASE_DURATION / serverSpeed;
  const totalDuration = durationPerCage * amount;

  const quickPresets = [
    { label: '25%', value: Math.max(1, Math.floor(maxCages * 0.25)) },
    { label: '50%', value: Math.max(1, Math.floor(maxCages * 0.5)) },
    { label: t('Max'), value: maxCages },
  ];

  const onSubmit = ({ amount: submittedAmount }: { amount: number }) => {
    const validAmount = Number.isFinite(submittedAmount)
      ? Math.trunc(submittedAmount)
      : 0;

    if (validAmount <= 0 || validAmount > maxCages) {
      return;
    }

    form.reset();

    createEvent({
      amount: validAmount,
      batchId: randomUuid(),
      cachesToClearImmediately: [[currentVillageCacheKey]],
    });
  };

  const buttonLabel = (() => {
    if (errorBag.length > 0 || maxCages === 0) {
      return t('Not enough resources');
    }
    if (!isAmountValid) {
      return t('Select the amount of animal cages to build');
    }

    return t('Build {{count}} {{item}}', {
      count: amount,
      item: t('ITEMS.ANIMAL_CAGE.NAME', { count: amount }),
    });
  })();

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Animal cages')}</Text>}>
          <Bookmark tab="animal-cages" />
          <InformationPopover ariaLabel={t('Animal cages')}>
            <Text>
              {t(
                'Animal cages are used by your Hero to capture animals from oasis. Each cage is delivered to your hero inventory as it finishes production.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
        <Alert variant="warning">
          {t(
            'Hero inventory is not yet implemented. You will not be able to use your cages until then.',
          )}
        </Alert>
      </SectionContent>
      <SectionContent>
        <CageProductionTable
          type="animalCageProduction"
          batches={batches}
        />
      </SectionContent>
      <SectionContent>
        <div className="rounded-lg border border-border bg-card p-3">
          <article className="flex flex-col gap-2 relative">
            <section>
              <SectionHeader
                title={
                  <div className="flex gap-2 items-center font-semibold">
                    <Icon
                      className="size-6 shrink-0"
                      type="trapperCapacity"
                    />
                    <Text as="h2">
                      {t('ITEMS.ANIMAL_CAGE.NAME', { count: 2 })}
                    </Text>
                  </div>
                }
              >
                <InformationPopover
                  ariaLabel={t('ITEMS.ANIMAL_CAGE.NAME', { count: 2 })}
                >
                  <Text>
                    {t(
                      'A reinforced cage designed for capturing and transporting wild animals.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </section>
            <section className="flex flex-col gap-2">
              <Text as="h3">{t('Cost and production duration')}</Text>
              <div className="flex gap-2 items-start justify-start flex-wrap">
                <Resources
                  availableResources={currentResources}
                  resources={individualCageCost}
                />
                <div className="flex gap-1 items-center">
                  <LuClock
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                  {formatTime(durationPerCage)}
                </div>
              </div>
            </section>
            <section className="flex flex-col gap-2">
              <Text as="h3">{t('Build cages')}</Text>
              <div className="flex items-start gap-2 justify-start flex-wrap">
                <Resources
                  availableResources={currentResources}
                  resources={totalCost}
                />
                <div className="flex gap-1 items-center">
                  <LuClock
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                  {formatTime(totalDuration)}
                </div>
              </div>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-2"
              >
                <div className="flex items-center gap-2">
                  <Slider
                    aria-label={t('Animal cage amount slider')}
                    min={0}
                    max={maxCages}
                    value={[sliderAmount]}
                    disabled={maxCages === 0}
                    onValueChange={([val]) => setValue('amount', val)}
                  />
                  <div className="flex w-30">
                    <Input
                      aria-label={t('Animal cage amount')}
                      type="number"
                      min={0}
                      max={maxCages}
                      {...register('amount', { valueAsNumber: true })}
                      value={amount}
                      disabled={maxCages === 0}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10);
                        setValue(
                          'amount',
                          Number.isNaN(parsed) ? 0 : Math.max(0, parsed),
                        );
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="fit"
                    aria-label={t('Set maximum animal cages ({{max}})', {
                      max: maxCages,
                    })}
                    className="px-1.5 py-1 h-full"
                    disabled={maxCages === 0}
                    onClick={() => setValue('amount', maxCages)}
                  >
                    ({maxCages})
                  </Button>
                </div>
                {maxCages > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quickPresets.map(({ label, value }) => (
                      <Button
                        key={label}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={maxCages === 0}
                        onClick={() => setValue('amount', value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                )}
                <Button
                  size="fit"
                  type="submit"
                  disabled={maxCages === 0 || !isAmountValid}
                >
                  {buttonLabel}
                </Button>
              </form>
              <ErrorBag errorBag={errorBag} />
            </section>
          </article>
        </div>
      </SectionContent>
    </Section>
  );
};
