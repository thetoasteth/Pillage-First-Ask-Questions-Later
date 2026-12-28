import { clsx } from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { FaHome } from 'react-icons/fa';
import { FaStar } from 'react-icons/fa6';
import { LuMinus, LuPlus, LuRotateCcw } from 'react-icons/lu';
import { Link } from 'react-router';
import {
  calculateHeroAttributePoints,
  calculateHeroLevel,
  getHeroInitialStrength,
} from '@pillage-first/game-assets/utils/hero';
import type { HeroResourceToProduce } from '@pillage-first/types/models/hero';
import { HeroRevival } from 'app/(game)/(village-slug)/(hero)/components/hero-revival';
import {
  allocateHeroAttributePoints,
  getHeroAllocationStats,
} from 'app/(game)/(village-slug)/(hero)/components/utils/hero-attribute-points';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useGameNavigation } from 'app/(game)/(village-slug)/hooks/routes/use-game-navigation';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Progress } from 'app/components/ui/progress';
import { Slider } from 'app/components/ui/slider';
import { useIntl } from 'app/hooks/use-intl';

// t('attackPower')
// t('resourceProduction')
// t('attackBonus')
// t('defenceBonus')

const RESOURCE_OPTIONS: Array<{
  value: HeroResourceToProduce;
  labelKey: 'Shared' | 'Wood' | 'Clay' | 'Iron' | 'Wheat';
  icons: Array<'wood' | 'clay' | 'iron' | 'wheat'>;
}> = [
  {
    value: 'shared',
    labelKey: 'Shared',
    icons: ['wood', 'clay', 'iron', 'wheat'],
  },
  { value: 'wood', labelKey: 'Wood', icons: ['wood'] },
  { value: 'clay', labelKey: 'Clay', icons: ['clay'] },
  { value: 'iron', labelKey: 'Iron', icons: ['iron'] },
  { value: 'wheat', labelKey: 'Wheat', icons: ['wheat'] },
];

type StatValueProps = {
  value: number;
  gain: number;
  percentage?: boolean;
};

const StatValue = ({ value, gain, percentage = false }: StatValueProps) => {
  const { i18n } = useTranslation();

  const format = (amount: number) => {
    return percentage
      ? `${amount.toFixed(1)}%`
      : amount.toLocaleString(i18n.language);
  };

  return (
    <span>
      {format(value)}
      {gain > 0 && (
        <span className="text-success whitespace-nowrap">{` (+${format(gain)})`}</span>
      )}
    </span>
  );
};

export const HeroAttributes = () => {
  const { formatNumber } = useIntl();
  const { t, i18n } = useTranslation();
  const {
    hero,
    isHeroAlive,
    updateHeroAttributes,
    isUpdatingHeroAttributes,
    updateHeroResourceToProduce,
    isUpdatingHeroResourceToProduce,
  } = useHero();
  const { server } = useServer();
  const { currentVillage } = useCurrentVillage();
  const tribe = useTribe();
  const { playerVillages } = usePlayerVillageListing();
  const { getNewVillageUrl } = useGameNavigation();

  const heroHomeVillage = playerVillages.find(({ id }) => {
    return hero.villageId === id;
  })!;
  const isHeroHomeVillageCurrent = currentVillage.id === hero.villageId;

  const isEgyptian = tribe === 'egyptians';
  const strengthPerPoint = getHeroInitialStrength(tribe);
  const sharedProductionPerPoint = isEgyptian ? 12 : 9;
  const focusedProductionPerPoint = isEgyptian ? 40 : 30;

  const {
    stats,
    selectableAttributes,
    resourceToProduce,
    nextHealthRegenerationAt,
  } = hero;
  const {
    experience,
    health,
    attackPower: baseAttackPower,
    experienceModifier,
    healthRegeneration,
    damageReduction,
    speed,
    natarianAttackBonus,
  } = stats;

  const { level, currentLevelExp, expToNextLevel, percentToNextLevel } =
    calculateHeroLevel(experience);
  const earnedXp = experience - currentLevelExp;
  const requiredXp = earnedXp + expToNextLevel;
  const gameWorldSpeed = server.configuration.speed;
  const effectiveHealthRegeneration = healthRegeneration * gameWorldSpeed;
  const [attributes, setAttributes] = useState(selectableAttributes);

  const {
    attackPower: selectableAttackPower,
    attackBonus: selectableAttackBonus,
    defenceBonus: selectableDefenceBonus,
    resourceProduction: selectableResourceProduction,
  } = selectableAttributes;

  useEffect(() => {
    setAttributes({
      attackPower: selectableAttackPower,
      attackBonus: selectableAttackBonus,
      defenceBonus: selectableDefenceBonus,
      resourceProduction: selectableResourceProduction,
    });
  }, [
    selectableAttackPower,
    selectableAttackBonus,
    selectableDefenceBonus,
    selectableResourceProduction,
  ]);

  const totalSpentPoints = useMemo(() => {
    let total = 0;

    for (const attribute of Object.values(attributes)) {
      total += attribute;
    }

    return total;
  }, [attributes]);

  const initialSpentPoints = useMemo(() => {
    let total = 0;

    for (const attribute of Object.values(selectableAttributes)) {
      total += attribute;
    }

    return total;
  }, [selectableAttributes]);

  const availableAttributePoints = calculateHeroAttributePoints(level);
  const isLevelUpAvailable = availableAttributePoints > totalSpentPoints;
  const freePoints = availableAttributePoints - totalSpentPoints;
  const hasStagedChanges = totalSpentPoints !== initialSpentPoints;

  const currentProductionPerPoint =
    resourceToProduce === 'shared'
      ? sharedProductionPerPoint
      : focusedProductionPerPoint;

  const allocationStats = getHeroAllocationStats({
    tribe,
    savedStrength: baseAttackPower,
    saved: selectableAttributes,
    allocation: attributes,
    gameWorldSpeed,
  });

  const currentProductionStat =
    resourceToProduce === 'shared'
      ? allocationStats.sharedProduction
      : allocationStats.focusedProduction;

  const handleAttributeChange = (
    key: keyof typeof selectableAttributes,
    value: number | ((current: number) => number),
  ) => {
    setAttributes((prev) =>
      allocateHeroAttributePoints(
        prev,
        selectableAttributes,
        availableAttributePoints,
        key,
        typeof value === 'function' ? value(prev[key]) : value,
      ),
    );
  };

  const getAttributeDeltaLabel = (key: keyof typeof selectableAttributes) => {
    const delta = attributes[key] - selectableAttributes[key];

    if (delta <= 0) {
      return null;
    }

    switch (key) {
      case 'attackPower':
        return `+${formatNumber(delta * strengthPerPoint)}`;
      case 'attackBonus':
      case 'defenceBonus':
        return `+${(delta * 0.2).toFixed(1)}%`;
      case 'resourceProduction':
        return `+${formatNumber(delta * currentProductionPerPoint * gameWorldSpeed)}/h`;
    }
  };

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Attributes')}</Text>}>
          <InformationPopover ariaLabel={t('Attributes')}>
            <Text>
              {t(
                'You can improve your hero by gaining experience and leveling up, which will give you ability points to spend on different attributes.',
              )}
            </Text>
            <Text className="mt-2">
              <strong>{t('Strength')}</strong> -{' '}
              {t(
                "Your hero's starting power, allocated strength points and equipment.",
              )}
            </Text>
            <Text className="mt-2">
              <strong>{t('attackPower')}</strong> -{' '}
              {t(
                'Strength with the attack bonus applied. Applies during offensive battles.',
              )}
            </Text>
            <Text className="mt-2">
              <strong>{t('Defence power')}</strong> -{' '}
              {t(
                'Strength with the defence bonus applied. Applies during defensive battles.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent className="gap-3">
        <div className="inline-flex gap-2 items-center font-medium">
          <FaStar className="size-5 shrink-0 text-amber-500" />
          <Text>{t('Your hero is level {{level}}.', { level })}</Text>
        </div>
        <div className="inline-flex gap-2 items-center font-medium">
          <FaHome className="size-5 min-w-5 shrink-0 text-muted-foreground" />
          <span>
            {isHeroHomeVillageCurrent && (
              <span>
                {t(
                  "Your hero's home village is set to the current village. Should your hero die, it can only be revived from here.",
                )}
              </span>
            )}
            {!isHeroHomeVillageCurrent && (
              <span>
                <Trans
                  i18nKey="Your hero's home village is set to <villageLink>{{name}}</villageLink>. Should your hero die, it can only be revived from its home village."
                  values={{ name: heroHomeVillage.name }}
                  components={{
                    villageLink: (
                      <Link
                        className="text-link font-medium"
                        to={getNewVillageUrl(heroHomeVillage.slug)}
                      />
                    ),
                  }}
                />
              </span>
            )}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/35 px-3 py-2.5">
            <div className="flex justify-between items-center gap-2">
              <Text className="text-xs font-medium text-muted-foreground uppercase">
                {t('Health')}
              </Text>
              <Text className="font-semibold text-sm tabular-nums">
                {health}%
              </Text>
            </div>
            <Progress
              value={health}
              className="h-2.5 border border-emerald-700/50 bg-background dark:border-emerald-500/40 [&_[data-slot=progress-indicator]]:bg-emerald-600 dark:[&_[data-slot=progress-indicator]]:bg-emerald-500"
            />
            {isHeroAlive &&
              health < 100 &&
              nextHealthRegenerationAt !== null && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('Next +1% health')}</span>
                  <Countdown
                    className="font-medium text-foreground"
                    endsAt={nextHealthRegenerationAt}
                  />
                </div>
              )}
          </div>
          <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/35 px-3 py-2.5">
            <div className="flex justify-between items-center gap-2">
              <Text className="text-xs font-medium text-muted-foreground uppercase">
                {t('Experience')}
              </Text>
              <Text className="font-semibold text-sm tabular-nums">
                {earnedXp.toLocaleString(i18n.language)}/
                {requiredXp.toLocaleString(i18n.language)} ({percentToNextLevel}
                %)
              </Text>
            </div>
            <Progress
              value={percentToNextLevel}
              className="h-2.5 border border-sky-700/50 bg-background dark:border-sky-500/40 [&_[data-slot=progress-indicator]]:bg-sky-600 dark:[&_[data-slot=progress-indicator]]:bg-sky-500"
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>{t('XP to next level')}</span>
              <span className="font-medium text-foreground">
                {formatNumber(expToNextLevel)} XP
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('attackPower')}
            </Text>
            <Text className="font-semibold tabular-nums">
              <StatValue {...allocationStats.attack} />
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Defence power')}
            </Text>
            <Text className="font-semibold tabular-nums">
              <StatValue {...allocationStats.defence} />
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Strength')}
            </Text>
            <Text className="font-semibold tabular-nums">
              <StatValue {...allocationStats.strength} />
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Attack bonus')}
            </Text>
            <Text className="font-semibold tabular-nums">
              <StatValue
                {...allocationStats.attackBonus}
                percentage
              />
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Defence bonus')}
            </Text>
            <Text className="font-semibold tabular-nums">
              <StatValue
                {...allocationStats.defenceBonus}
                percentage
              />
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Resource production')}
            </Text>
            <Text className="font-semibold tabular-nums">
              +<StatValue {...currentProductionStat} /> / h
              {resourceToProduce === 'shared' ? ` (${t('each')})` : ''}
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Health regeneration')}
            </Text>
            <Text className="font-semibold tabular-nums">
              {effectiveHealthRegeneration}% / {t('day')}
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Speed')}
            </Text>
            <Text className="font-semibold tabular-nums">
              {speed} {t('fields per hour')}
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Experience modifier')}
            </Text>
            <Text className="font-semibold tabular-nums">
              {experienceModifier}%
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Damage reduction')}
            </Text>
            <Text className="font-semibold tabular-nums">
              {damageReduction} / {t('battle')}
            </Text>
          </div>
          <div className="flex flex-col justify-between gap-0.5 rounded-lg border border-border bg-muted/35 px-3 py-2">
            <Text className="text-2xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Attack bonus against Natarians')}
            </Text>
            <Text className="font-semibold tabular-nums">
              {natarianAttackBonus}%
            </Text>
          </div>
        </div>
      </SectionContent>
      {!isHeroAlive && <HeroRevival />}
      {isHeroAlive && (
        <>
          <SectionContent>
            <SectionHeader
              title={
                <div className="flex flex-wrap justify-between items-center gap-x-4 gap-y-2">
                  <Text as="h2">{t('Ability points')}</Text>
                  {isLevelUpAvailable && (
                    <Text className="text-primary font-bold tabular-nums">
                      {t('Free ability points')}: {freePoints}
                    </Text>
                  )}
                </div>
              }
            >
              <InformationPopover ariaLabel={t('Ability points')}>
                <Text>
                  {t(
                    'Ability points can be used to improve your hero. Hero starts their journey with 4 ability points. Each time a hero gains a level they earn 4 additional ability points that can be used to increase any of the four abilities. Each ability can only be increased a hundred times.',
                  )}
                </Text>
              </InformationPopover>
            </SectionHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5 mt-2">
              {(
                Object.keys(selectableAttributes) as Array<
                  keyof typeof selectableAttributes
                >
              ).map((key) => {
                const label = t(key);
                const deltaLabel = getAttributeDeltaLabel(key);

                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <Text className="min-w-0 text-xs font-medium text-muted-foreground uppercase">
                        {label}
                      </Text>
                      <div className="inline-flex shrink-0 items-baseline gap-1.5 whitespace-nowrap tabular-nums">
                        {deltaLabel && (
                          <span className="whitespace-nowrap text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {deltaLabel}
                          </span>
                        )}
                        <Text className="whitespace-nowrap font-bold text-sm">
                          {attributes[key]}/100
                        </Text>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8 shrink-0"
                        aria-label={t('Decrease {{attribute}}', {
                          attribute: label,
                        })}
                        onClick={() =>
                          handleAttributeChange(key, (current) => current - 1)
                        }
                        disabled={
                          isUpdatingHeroAttributes ||
                          attributes[key] <= selectableAttributes[key]
                        }
                      >
                        <LuMinus />
                      </Button>
                      <Slider
                        aria-label={label}
                        value={[attributes[key]]}
                        max={100}
                        disabled={
                          isUpdatingHeroAttributes ||
                          (!isLevelUpAvailable &&
                            attributes[key] === selectableAttributes[key])
                        }
                        onValueChange={([val]) =>
                          handleAttributeChange(key, val)
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8 shrink-0"
                        aria-label={t('Increase {{attribute}}', {
                          attribute: label,
                        })}
                        onClick={() =>
                          handleAttributeChange(key, (current) => current + 1)
                        }
                        disabled={
                          isUpdatingHeroAttributes ||
                          !isLevelUpAvailable ||
                          attributes[key] >= 100
                        }
                      >
                        <LuPlus />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="fit"
                disabled={!hasStagedChanges || isUpdatingHeroAttributes}
                onClick={() => updateHeroAttributes(attributes)}
              >
                {t('Save changes')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="fit"
                disabled={!hasStagedChanges || isUpdatingHeroAttributes}
                onClick={() => setAttributes(selectableAttributes)}
              >
                <LuRotateCcw className="size-4" />
                {t('Reset')}
              </Button>
            </div>
          </SectionContent>
          <SectionContent>
            <SectionHeader
              title={<Text as="h2">{t('Resource production')}</Text>}
            >
              <InformationPopover ariaLabel={t('Resource production')}>
                <Text>
                  {t(
                    'Your hero can produce a specific resource or a shared amount of all resources. Shared production means your hero will produce an equal amount of wood, clay, iron, and wheat.',
                  )}
                </Text>
              </InformationPopover>
            </SectionHeader>
            <div className="flex flex-col gap-2.5 mt-2">
              <Text className="text-xs font-medium text-muted-foreground uppercase">
                {t('Select resource to produce')}
              </Text>
              <fieldset
                aria-label={t('Select resource to produce')}
                className="grid grid-cols-2 gap-2 sm:grid-cols-5 border-0 p-0 m-0"
              >
                {RESOURCE_OPTIONS.map((option) => {
                  const isSelected = resourceToProduce === option.value;
                  const optionStat =
                    option.value === 'shared'
                      ? allocationStats.sharedProduction
                      : allocationStats.focusedProduction;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isSelected}
                      disabled={isUpdatingHeroResourceToProduce}
                      onClick={() => {
                        if (!isSelected) {
                          updateHeroResourceToProduce(option.value);
                        }
                      }}
                      className={clsx(
                        'flex flex-col items-start gap-1 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
                        isSelected
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card hover:bg-accent/60 text-foreground',
                      )}
                    >
                      <div className="flex items-center gap-1">
                        {option.icons.map((iconType) => (
                          <Icon
                            key={iconType}
                            type={iconType}
                            className="size-4"
                          />
                        ))}
                      </div>
                      <span className="text-xs font-semibold">
                        {t(option.labelKey)}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        +<StatValue {...optionStat} /> / h
                      </span>
                    </button>
                  );
                })}
              </fieldset>
              {selectableAttributes.resourceProduction === 0 && (
                <Text className="text-xs text-muted-foreground">
                  {t(
                    'Allocate ability points to Resource production above to increase your hero’s hourly resource bonus.',
                  )}
                </Text>
              )}
            </div>
          </SectionContent>
        </>
      )}
    </Section>
  );
};
