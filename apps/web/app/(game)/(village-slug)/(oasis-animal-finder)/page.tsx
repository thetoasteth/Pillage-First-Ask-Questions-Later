import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { use, useMemo, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FaTrash } from 'react-icons/fa6';
import { LuArrowLeft, LuSwords } from 'react-icons/lu';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { natureUnits } from '@pillage-first/game-assets/units';
import type { OasisBonusType } from '@pillage-first/types/models/tile';
import { natureUnitIdSchema } from '@pillage-first/types/models/unit';
import { calculateGridLayout } from '@pillage-first/utils/map';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useVillageBuilding } from 'app/(game)/(village-slug)/hooks/current-village/use-village-building';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { buildOasisSimulatorUrl } from 'app/(game)/(village-slug)/utils/combat-simulator-params';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { oasisAnimalFinderCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import {
  getOasisBonusIconType,
  getOasisBonusLabel,
} from 'app/components/icons/utils/icons';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from 'app/components/ui/form';
import { Input } from 'app/components/ui/input';
import { Label } from 'app/components/ui/label';
import { Pagination } from 'app/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { Spinner } from 'app/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

type AnimalFinderSort = 'distance' | 'totalAnimals' | 'totalBonus';

const animalFilterSchema = z.strictObject({
  animal: natureUnitIdSchema,
  amount: z.number().int().min(1),
});

const parseClampedCoordinate = (
  raw: string | null,
  fallback: number,
  halfSize: number,
): number => {
  if (raw === null || raw.trim() === '') {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(halfSize, Math.max(-halfSize, Math.trunc(parsed)));
};

const getOasisTotalBonus = (bonusType: OasisBonusType): number => {
  if (bonusType === 2 || bonusType === 3) {
    return 50;
  }
  if (bonusType === 1) {
    return 25;
  }
  return 0;
};

const OasisAnimalFinderPage = () => {
  const pageTitleSuffix = useGamePageTitleSuffix();
  const { t } = useTranslation();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const { mapSize } = useServer();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sortBy, setSortBy] = useState<AnimalFinderSort>('distance');

  const { halfSize } = calculateGridLayout(mapSize);

  const formSchema = useMemo(
    () =>
      z.strictObject({
        origin: z.strictObject({
          x: z.number().int().min(-halfSize).max(halfSize),
          y: z.number().int().min(-halfSize).max(halfSize),
        }),
        animalFilters: z.array(animalFilterSchema).min(1),
      }),
    [halfSize],
  );

  const { coordinates } = currentVillage;
  const rallyPointField = useVillageBuilding('RALLY_POINT', 1);

  const x = parseClampedCoordinate(
    searchParams.get('x'),
    coordinates.x,
    halfSize,
  );
  const y = parseClampedCoordinate(
    searchParams.get('y'),
    coordinates.y,
    halfSize,
  );

  const [xDraft, setXDraft] = useState<string>(String(x));
  const [yDraft, setYDraft] = useState<string>(String(y));

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      origin: {
        x,
        y,
      },
      animalFilters: [{ animal: 'ELEPHANT', amount: 1 }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'animalFilters',
  });

  const watchedOrigin = useWatch({ control: form.control, name: 'origin' });
  const watchedAnimalFilters = useWatch({
    control: form.control,
    name: 'animalFilters',
  });

  const originX = watchedOrigin?.x ?? x;
  const originY = watchedOrigin?.y ?? y;

  const {
    data = [],
    isFetching,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: [
      oasisAnimalFinderCacheKey,
      originX,
      originY,
      watchedAnimalFilters,
    ],
    queryFn: async () => {
      const values = form.getValues();
      const { data } = await apiClient.query('/search/oases/by-animals', {
        body: {
          x: values.origin.x,
          y: values.origin.y,
          animalFilters: values.animalFilters,
        },
      });

      return data;
    },
    staleTime: 2000,
    enabled: false,
    placeholderData: keepPreviousData,
  });

  const sortedData = useMemo(() => {
    const items = [...data];

    items.sort((a, b) => {
      if (sortBy === 'totalAnimals') {
        let aTotal = 0;
        for (const { amount } of a.animals) {
          aTotal += amount;
        }
        let bTotal = 0;
        for (const { amount } of b.animals) {
          bTotal += amount;
        }
        return bTotal - aTotal || a.distance - b.distance;
      }

      if (sortBy === 'totalBonus') {
        const aBonus = getOasisTotalBonus(a.bonusType);
        const bBonus = getOasisTotalBonus(b.bonusType);
        return bBonus - aBonus || a.distance - b.distance;
      }

      return a.distance - b.distance;
    });

    return items;
  }, [data, sortBy]);

  const pagination = usePagination(sortedData, 20, 1);
  const { currentPageItems, page, pageCount, resultsPerPage, setPage } =
    pagination;

  const applyVillageOrigin = (villageIdStr: string) => {
    const village = playerVillages.find(
      (candidate) => candidate.id.toString() === villageIdStr,
    );
    if (!village) {
      return;
    }

    const nextX = village.coordinates.x;
    const nextY = village.coordinates.y;
    setXDraft(String(nextX));
    setYDraft(String(nextY));
    form.setValue('origin.x', nextX, { shouldValidate: true });
    form.setValue('origin.y', nextY, { shouldValidate: true });
    setSearchParams(
      (prev) => {
        prev.set('x', String(nextX));
        prev.set('y', String(nextY));
        return prev;
      },
      { replace: true },
    );
  };

  const matchingOriginVillage = playerVillages.find(
    (village) =>
      village.coordinates.x === originX && village.coordinates.y === originY,
  );

  const handleAppendAnimalFilter = () => {
    const usedAnimals = new Set(
      (form.getValues('animalFilters') ?? []).map(({ animal }) => animal),
    );
    const nextUnusedAnimal =
      natureUnitIdSchema.options.find((id) => !usedAnimals.has(id)) ?? 'RAT';

    append({ animal: nextUnusedAnimal, amount: 1 });
  };

  const mapBackUrl =
    Number.isFinite(originX) && Number.isFinite(originY)
      ? `../map?x=${originX}&y=${originY}`
      : '../map';

  const title = `${t('Oasis animal finder')} | ${pageTitleSuffix}`;

  return (
    <PageContents>
      <title>{title}</title>
      <SectionHeader
        title={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text as="h1">{t('Oasis animal finder')}</Text>
            <Link
              to={mapBackUrl}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <LuArrowLeft className="size-4" />
              {t('Back to map')}
            </Link>
          </div>
        }
      >
        <InformationPopover ariaLabel={t('Oasis animal finder')}>
          <Text>
            {t('Search for oasis tiles with specific nature troops.')}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <Section>
        <SectionContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(async () => {
                setPage(1);
                await refetch();
              })}
              className="flex gap-4 flex-col"
            >
              <div className="flex flex-wrap gap-4 items-end">
                <FormField
                  control={form.control}
                  name="origin.x"
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2">
                      <FormLabel>{t('Start position (x)')}</FormLabel>
                      <FormControl>
                        <Input
                          className="max-w-20 tabular-nums"
                          type="text"
                          inputMode="numeric"
                          name={field.name}
                          ref={field.ref}
                          value={xDraft}
                          onChange={(event) => {
                            const raw = event.target.value.trim();
                            if (
                              raw !== '' &&
                              raw !== '-' &&
                              !/^-?\d+$/.test(raw)
                            ) {
                              return;
                            }
                            setXDraft(raw);
                            if (raw === '' || raw === '-') {
                              field.onChange(Number.NaN);
                              return;
                            }
                            const parsed = Number.parseInt(raw, 10);
                            field.onChange(parsed);
                            setSearchParams(
                              (prev) => {
                                prev.set('x', String(parsed));
                                return prev;
                              },
                              { replace: true },
                            );
                          }}
                          onBlur={() => {
                            field.onBlur();
                            if (xDraft === '' || xDraft === '-') {
                              return;
                            }
                            const parsed = Number.parseInt(xDraft, 10);
                            if (Number.isFinite(parsed)) {
                              const clamped = Math.min(
                                halfSize,
                                Math.max(-halfSize, parsed),
                              );
                              setXDraft(String(clamped));
                              field.onChange(clamped);
                              setSearchParams(
                                (prev) => {
                                  prev.set('x', String(clamped));
                                  return prev;
                                },
                                { replace: true },
                              );
                            }
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="origin.y"
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2">
                      <FormLabel>{t('Start position (y)')}</FormLabel>
                      <FormControl>
                        <Input
                          className="max-w-20 tabular-nums"
                          type="text"
                          inputMode="numeric"
                          name={field.name}
                          ref={field.ref}
                          value={yDraft}
                          onChange={(event) => {
                            const raw = event.target.value.trim();
                            if (
                              raw !== '' &&
                              raw !== '-' &&
                              !/^-?\d+$/.test(raw)
                            ) {
                              return;
                            }
                            setYDraft(raw);
                            if (raw === '' || raw === '-') {
                              field.onChange(Number.NaN);
                              return;
                            }
                            const parsed = Number.parseInt(raw, 10);
                            field.onChange(parsed);
                            setSearchParams(
                              (prev) => {
                                prev.set('y', String(parsed));
                                return prev;
                              },
                              { replace: true },
                            );
                          }}
                          onBlur={() => {
                            field.onBlur();
                            if (yDraft === '' || yDraft === '-') {
                              return;
                            }
                            const parsed = Number.parseInt(yDraft, 10);
                            if (Number.isFinite(parsed)) {
                              const clamped = Math.min(
                                halfSize,
                                Math.max(-halfSize, parsed),
                              );
                              setYDraft(String(clamped));
                              field.onChange(clamped);
                              setSearchParams(
                                (prev) => {
                                  prev.set('y', String(clamped));
                                  return prev;
                                },
                                { replace: true },
                              );
                            }
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {playerVillages.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="animal-finder-village-origin">
                      {t('Use village')}
                    </Label>
                    <Select
                      value={matchingOriginVillage?.id.toString() ?? ''}
                      onValueChange={applyVillageOrigin}
                    >
                      <SelectTrigger
                        id="animal-finder-village-origin"
                        className="w-48"
                      >
                        <SelectValue placeholder={t('Select village')} />
                      </SelectTrigger>
                      <SelectContent>
                        {playerVillages.map((village) => (
                          <SelectItem
                            key={village.id}
                            value={village.id.toString()}
                          >
                            {village.name} ({village.coordinates.x}|
                            {village.coordinates.y})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3">
                {fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="flex flex-wrap gap-2 items-end"
                  >
                    <FormField
                      control={form.control}
                      name={`animalFilters.${index}.animal`}
                      render={({ field: animalField }) => (
                        <FormItem className="flex flex-col gap-2">
                          <FormLabel>{t('Animal')}</FormLabel>
                          <Select
                            onValueChange={animalField.onChange}
                            value={animalField.value}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {natureUnits.map((unit) => (
                                <SelectItem
                                  key={unit.id}
                                  value={unit.id}
                                >
                                  <Icon
                                    type={unitIdToUnitIconMapper(unit.id)}
                                    shouldShowTooltip={false}
                                  />
                                  <span>{t(`UNITS.${unit.id}.NAME`)}</span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`animalFilters.${index}.amount`}
                      render={({ field: amountField }) => (
                        <FormItem className="flex flex-col gap-2 w-24">
                          <FormLabel>{t('Min amount')}</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              className="tabular-nums"
                              {...amountField}
                              value={
                                Number.isNaN(amountField.value)
                                  ? ''
                                  : amountField.value
                              }
                              onChange={(event) => {
                                amountField.onChange(
                                  event.target.valueAsNumber,
                                );
                              }}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={t('Remove animal filter')}
                        onClick={() => remove(index)}
                      >
                        <FaTrash className="text-red-500" />
                      </Button>
                    )}
                  </div>
                ))}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAppendAnimalFilter}
                  >
                    {t('Add animal filter')}
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3">
                {isFetching && (
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Spinner className="size-4" />
                    {t('Searching...')}
                  </span>
                )}
                <Button
                  size="fit"
                  disabled={isFetching}
                  type="submit"
                >
                  {t('Search')}
                </Button>
              </div>
            </form>
          </Form>
        </SectionContent>

        <SectionContent>
          {isFetched && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Text className="font-semibold">
                {t(
                  'Found a total of {{amount}} tiles that match your criteria.',
                  {
                    amount: sortedData.length,
                  },
                )}
              </Text>
              {sortedData.length > 1 && (
                <div className="flex items-center gap-2">
                  <Label
                    htmlFor="animal-finder-sort"
                    className="text-xs text-muted-foreground shrink-0"
                  >
                    {t('Sort by')}
                  </Label>
                  <Select
                    value={sortBy}
                    onValueChange={(value) => {
                      setSortBy(value as AnimalFinderSort);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      id="animal-finder-sort"
                      className="h-8 w-44"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="distance">
                        {t('Distance (closest)')}
                      </SelectItem>
                      <SelectItem value="totalAnimals">
                        {t('Total animals')}
                      </SelectItem>
                      <SelectItem value="totalBonus">
                        {t('Total bonus %')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          <OverflowContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>
                    <Text>#</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Coordinates')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Distance')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Oasis bonuses')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Animals')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Actions')}</Text>
                  </TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!isFetched && (
                  <TableRow>
                    <TableCell
                      className="text-left"
                      colSpan={6}
                    >
                      <Text className="text-muted-foreground">
                        {t('Define your criteria and click search.')}
                      </Text>
                    </TableCell>
                  </TableRow>
                )}
                {isFetched && sortedData.length === 0 && (
                  <TableRow>
                    <TableCell
                      className="text-left"
                      colSpan={6}
                    >
                      <Text className="text-muted-foreground">
                        {t('No matching tiles found.')}
                      </Text>
                    </TableCell>
                  </TableRow>
                )}
                {isFetched &&
                  currentPageItems.map(
                    (
                      {
                        tileId,
                        coordinates,
                        distance,
                        resource,
                        bonusType,
                        animals,
                      },
                      index,
                    ) => (
                      <TableRow key={tileId}>
                        <TableCell className="tabular-nums">
                          <Text className="text-sm font-medium">
                            {(page - 1) * resultsPerPage + index + 1}.
                          </Text>
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          <Text variant="link">
                            <Link
                              to={`../map?x=${coordinates.x}&y=${coordinates.y}`}
                            >
                              ({coordinates.x}|{coordinates.y})
                            </Link>
                          </Text>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          <Text>{distance}</Text>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Text className="inline-flex gap-2">
                            <span className="flex gap-1 items-center">
                              <Icon
                                className="size-4"
                                type={getOasisBonusIconType(
                                  resource,
                                  bonusType,
                                )}
                              />
                              {getOasisBonusLabel(bonusType)}
                            </span>
                          </Text>
                        </TableCell>
                        <TableCell>
                          {animals.length === 0 ? (
                            <Text className="text-muted-foreground">—</Text>
                          ) : (
                            <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                              {animals.map(({ unitId, amount }) => (
                                <span
                                  key={unitId}
                                  className="inline-flex items-center gap-1 text-sm"
                                >
                                  <Icon
                                    className="size-4 shrink-0"
                                    type={unitIdToUnitIconMapper(unitId)}
                                  />
                                  {amount}
                                </span>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {rallyPointField ? (
                            <Link
                              to={buildOasisSimulatorUrl(
                                rallyPointField.id,
                                animals,
                              )}
                              className={buttonVariants({
                                variant: 'outline',
                                size: 'sm',
                              })}
                            >
                              <LuSwords className="size-3.5" />
                              {t('Simulate')}
                            </Link>
                          ) : (
                            <span
                              className="text-muted-foreground"
                              data-tooltip-id="general-tooltip"
                              data-tooltip-content={t(
                                'You need a Rally Point of level 1 or higher before you can use the simulator',
                              )}
                            >
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ),
                  )}
              </TableBody>
            </Table>
          </OverflowContainer>
        </SectionContent>
        {isFetched && pageCount > 1 && (
          <SectionContent>
            <div className="flex w-full justify-end">
              <Pagination {...pagination} />
            </div>
          </SectionContent>
        )}
      </Section>
    </PageContents>
  );
};

export default OasisAnimalFinderPage;
