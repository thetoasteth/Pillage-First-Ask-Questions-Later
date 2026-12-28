import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { use, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft } from 'react-icons/lu';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import type { Resource } from '@pillage-first/types/models/resource';
import {
  type ResourceFieldComposition,
  resourceFieldCompositionSchema,
} from '@pillage-first/types/models/resource-field-composition';
import type { OasisBonusType } from '@pillage-first/types/models/tile';
import {
  calculateGridLayout,
  parseResourcesFromRFC,
} from '@pillage-first/utils/map';
import { BorderIndicator } from 'app/(game)/(village-slug)/components/border-indicator';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { Resources } from 'app/(game)/(village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useGamePageTitleSuffix } from 'app/(game)/(village-slug)/hooks/use-game-page-title-suffix';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { oasisBonusFinderCacheKey } from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Icon } from 'app/components/icon';
import {
  getOasisBonusIconType,
  getOasisBonusLabel,
} from 'app/components/icons/utils/icons';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Checkbox } from 'app/components/ui/checkbox';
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

type OasisBonus =
  | `25-${Resource}`
  | `50-${Resource}`
  | `25-${Exclude<Resource, 'wheat'>}-25-wheat`;

type BonusFinderSort =
  'distance' | 'totalBonus' | 'cropBonus' | 'unoccupiedFirst';

const oasisBonuses: OasisBonus[] = [
  '25-wheat',
  '50-wheat',
  '25-wood',
  '25-wood-25-wheat',
  '50-wood',
  '25-clay',
  '25-clay-25-wheat',
  '50-clay',
  '25-iron',
  '25-iron-25-wheat',
  '50-iron',
];

const splitOasisBonus = (oasisBonus: OasisBonus) => {
  return oasisBonus.split('-') as
    | [string, Resource, string, Resource]
    | [string, Resource];
};

const NO_OASIS_BONUS_KEY = 'no-oasis-bonus';

const parseOasisBonus = (
  oasisBonus: OasisBonus | typeof NO_OASIS_BONUS_KEY,
): Array<{ bonus: 25 | 50; resource: Resource }> => {
  if (oasisBonus === NO_OASIS_BONUS_KEY) {
    return [];
  }

  const [firstBonus, firstResource, secondBonus, secondResource] =
    splitOasisBonus(oasisBonus);

  const bonuses = [
    {
      bonus: Number.parseInt(firstBonus, 10) as 25 | 50,
      resource: firstResource,
    },
  ];

  if (secondBonus && secondResource) {
    bonuses.push({
      bonus: Number.parseInt(secondBonus, 10) as 25 | 50,
      resource: secondResource,
    });
  }

  return bonuses;
};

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

const getOasisCropBonus = (
  resource: Resource,
  bonusType: OasisBonusType,
): number => {
  if (resource === 'wheat') {
    return bonusType === 3 ? 50 : bonusType === 1 ? 25 : 0;
  }
  return bonusType === 2 ? 25 : 0;
};

const bonusSetSchema = z.enum(oasisBonuses).or(z.literal('no-oasis-bonus'));

const extendedRFCSchema = resourceFieldCompositionSchema.or(
  z.literal('any-cropper'),
);

const resourceFieldCompositions: ResourceFieldComposition[] = [
  '4446',
  '5436',
  '5346',
  '4536',
  '3546',
  '4356',
  '3456',
  '4437',
  '4347',
  '3447',
  '3339',
  '11115',
  '00018',
];

const RFCFieldValues = ['any-cropper', ...resourceFieldCompositions] as const;

const useOasisBonusItems = () => {
  const { t } = useTranslation();

  return [
    { value: NO_OASIS_BONUS_KEY, label: t('Any oasis bonus') },
    ...oasisBonuses.map((oasisBonus) => {
      const [
        firstBonusValue,
        firstBonusResource,
        secondBonusValue,
        secondBonusResource,
      ] = splitOasisBonus(oasisBonus);

      return {
        value: oasisBonus,
        label: (
          <span className="inline-flex items-center gap-2">
            <span>{`${firstBonusValue}%`}</span>
            <Icon
              className="size-4"
              type={firstBonusResource}
              shouldShowTooltip={false}
            />
            {secondBonusValue && secondBonusResource && (
              <>
                <span>{`${secondBonusValue}%`}</span>
                <Icon
                  className="size-4"
                  type={secondBonusResource}
                  shouldShowTooltip={false}
                />
              </>
            )}
          </span>
        ),
      };
    }),
  ];
};

type OasisBonusSelectContentProps = {
  items: ReturnType<typeof useOasisBonusItems>;
};

const OasisBonusSelectContent = ({ items }: OasisBonusSelectContentProps) => (
  <SelectContent>
    {items.map(({ value, label }) => (
      <SelectItem
        key={value}
        value={value}
      >
        {label}
      </SelectItem>
    ))}
  </SelectContent>
);

const OasisBonusFinderPage = () => {
  const pageTitleSuffix = useGamePageTitleSuffix();

  const { t } = useTranslation();
  const oasisBonusItems = useOasisBonusItems();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const { mapSize } = useServer();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sortBy, setSortBy] = useState<BonusFinderSort>('distance');

  const { halfSize } = calculateGridLayout(mapSize);

  const bonusFinderFormSchema = useMemo(
    () =>
      z.strictObject({
        origin: z.strictObject({
          x: z.number().int().min(-halfSize).max(halfSize),
          y: z.number().int().min(-halfSize).max(halfSize),
        }),
        resourceFieldComposition: extendedRFCSchema,
        firstOasisBonus: bonusSetSchema,
        secondOasisBonus: bonusSetSchema,
        thirdOasisBonus: bonusSetSchema,
        showOccupiedTiles: z.boolean(),
        onlyUseUnoccupiedOases: z.boolean(),
      }),
    [halfSize],
  );

  const title = `${t('Oasis bonus finder')} | ${pageTitleSuffix}`;

  const { coordinates } = currentVillage;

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
  const resourceFieldComposition = (searchParams.get('rfc') ??
    'any-cropper') as (typeof RFCFieldValues)[number];
  const firstOasisBonus = (searchParams.get('first-bonus') ??
    NO_OASIS_BONUS_KEY) as OasisBonus | typeof NO_OASIS_BONUS_KEY;
  const secondOasisBonus = (searchParams.get('second-bonus') ??
    NO_OASIS_BONUS_KEY) as OasisBonus | typeof NO_OASIS_BONUS_KEY;
  const thirdOasisBonus = (searchParams.get('third-bonus') ??
    NO_OASIS_BONUS_KEY) as OasisBonus | typeof NO_OASIS_BONUS_KEY;
  const showOccupiedTiles = searchParams.get('show-occupied-tiles') !== 'false';
  const onlyUseUnoccupiedOases =
    searchParams.get('only-unoccupied-oases') !== 'false';

  const [xDraft, setXDraft] = useState<string>(String(x));
  const [yDraft, setYDraft] = useState<string>(String(y));

  const form = useForm<z.infer<typeof bonusFinderFormSchema>>({
    resolver: zodResolver(bonusFinderFormSchema),
    defaultValues: {
      origin: {
        x,
        y,
      },
      resourceFieldComposition,
      firstOasisBonus,
      secondOasisBonus,
      thirdOasisBonus,
      showOccupiedTiles,
      onlyUseUnoccupiedOases,
    },
  });

  const watchedValues = useWatch({ control: form.control });
  const originX = watchedValues.origin?.x ?? x;
  const originY = watchedValues.origin?.y ?? y;

  const {
    data = [],
    isFetching,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: [
      oasisBonusFinderCacheKey,
      originX,
      originY,
      watchedValues.resourceFieldComposition ?? resourceFieldComposition,
      watchedValues.firstOasisBonus ?? firstOasisBonus,
      watchedValues.secondOasisBonus ?? secondOasisBonus,
      watchedValues.thirdOasisBonus ?? thirdOasisBonus,
      watchedValues.showOccupiedTiles ?? showOccupiedTiles,
      watchedValues.onlyUseUnoccupiedOases ?? onlyUseUnoccupiedOases,
    ],
    queryFn: async () => {
      const values = form.getValues();

      const { data } = await apiClient.query('/search/oases/by-bonus', {
        body: {
          x: values.origin.x,
          y: values.origin.y,
          resourceFieldComposition: values.resourceFieldComposition,
          bonuses: {
            firstOasis: parseOasisBonus(values.firstOasisBonus),
            secondOasis: parseOasisBonus(values.secondOasisBonus),
            thirdOasis: parseOasisBonus(values.thirdOasisBonus),
          },
          showOccupiedTiles: values.showOccupiedTiles,
          onlyUseUnoccupiedOases: values.onlyUseUnoccupiedOases,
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
      if (sortBy === 'totalBonus') {
        let aTotal = 0;
        for (const oasis of a.nearbyOases) {
          aTotal += getOasisTotalBonus(oasis.bonusType);
        }
        let bTotal = 0;
        for (const oasis of b.nearbyOases) {
          bTotal += getOasisTotalBonus(oasis.bonusType);
        }
        return bTotal - aTotal || a.distance - b.distance;
      }

      if (sortBy === 'cropBonus') {
        let aCrop = 0;
        for (const oasis of a.nearbyOases) {
          aCrop += getOasisCropBonus(oasis.resource, oasis.bonusType);
        }
        let bCrop = 0;
        for (const oasis of b.nearbyOases) {
          bCrop += getOasisCropBonus(oasis.resource, oasis.bonusType);
        }
        return bCrop - aCrop || a.distance - b.distance;
      }

      if (sortBy === 'unoccupiedFirst') {
        const aOccupied = a.ownerVillage === null ? 0 : 1;
        const bOccupied = b.ownerVillage === null ? 0 : 1;
        return aOccupied - bOccupied || a.distance - b.distance;
      }

      return a.distance - b.distance;
    });

    return items;
  }, [data, sortBy]);

  const pagination = usePagination(sortedData, 20, 1);
  const { currentPageItems, page, pageCount, resultsPerPage, setPage } =
    pagination;

  const onSubmit = async () => {
    setPage(1);
    await refetch();
  };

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

  const mapBackUrl =
    Number.isFinite(originX) && Number.isFinite(originY)
      ? `../map?x=${originX}&y=${originY}`
      : '../map';

  return (
    <PageContents>
      <title>{title}</title>
      <SectionHeader
        title={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text as="h1">{t('Oasis bonus finder')}</Text>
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
        <InformationPopover ariaLabel={t('Oasis bonus finder')}>
          <Text>
            {t(
              'Search for villages that offer your desired resources and oasis bonuses.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <Section>
        <SectionContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="flex gap-4 flex-col"
            >
              <div className="flex flex-col md:flex-row flex-wrap gap-4">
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
                      <Label htmlFor="bonus-finder-village-origin">
                        {t('Use village')}
                      </Label>
                      <Select
                        value={matchingOriginVillage?.id.toString() ?? ''}
                        onValueChange={applyVillageOrigin}
                      >
                        <SelectTrigger
                          id="bonus-finder-village-origin"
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
                <FormField
                  control={form.control}
                  name="resourceFieldComposition"
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2">
                      <FormLabel>{t('Resource field composition')}</FormLabel>
                      <Select
                        onValueChange={(v) => {
                          field.onChange(v);
                          setSearchParams(
                            (prev) => {
                              prev.set('rfc', v);
                              return prev;
                            },
                            { replace: true },
                          );
                        }}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue
                              placeholder={t('Select resource composition')}
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {RFCFieldValues.map((rfc) => {
                            if (rfc === 'any-cropper') {
                              return (
                                <SelectItem
                                  key={rfc}
                                  value={rfc}
                                >
                                  <Icon
                                    className="size-4"
                                    type="wheat"
                                    shouldShowTooltip={false}
                                  />
                                  <span>{t('Any cropper')}</span>
                                </SelectItem>
                              );
                            }

                            const resources = parseResourcesFromRFC(rfc);

                            return (
                              <SelectItem
                                key={rfc}
                                value={rfc}
                              >
                                <Resources
                                  iconClassName="size-4"
                                  resources={resources}
                                />
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                <FormField
                  control={form.control}
                  name="firstOasisBonus"
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2">
                      <FormLabel>{t('First oasis bonus')}</FormLabel>
                      <Select
                        items={oasisBonusItems}
                        onValueChange={(v) => {
                          field.onChange(v);
                          setSearchParams(
                            (prev) => {
                              prev.set('first-bonus', v);
                              return prev;
                            },
                            { replace: true },
                          );
                        }}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <OasisBonusSelectContent items={oasisBonusItems} />
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="secondOasisBonus"
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2">
                      <FormLabel>{t('Second oasis bonus')}</FormLabel>
                      <Select
                        items={oasisBonusItems}
                        onValueChange={(v) => {
                          field.onChange(v);
                          setSearchParams(
                            (prev) => {
                              prev.set('second-bonus', v);
                              return prev;
                            },
                            { replace: true },
                          );
                        }}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <OasisBonusSelectContent items={oasisBonusItems} />
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="thirdOasisBonus"
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2">
                      <FormLabel>{t('Third oasis bonus')}</FormLabel>
                      <Select
                        items={oasisBonusItems}
                        onValueChange={(v) => {
                          field.onChange(v);
                          setSearchParams(
                            (prev) => {
                              prev.set('third-bonus', v);
                              return prev;
                            },
                            { replace: true },
                          );
                        }}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <OasisBonusSelectContent items={oasisBonusItems} />
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="flex flex-col gap-3">
                <FormField
                  control={form.control}
                  name="showOccupiedTiles"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center gap-2">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(checked) => {
                            const value = checked;
                            field.onChange(value);
                            setSearchParams(
                              (prev) => {
                                prev.set(
                                  'show-occupied-tiles',
                                  value.toString(),
                                );
                                return prev;
                              },
                              { replace: true },
                            );
                          }}
                        />
                      </FormControl>
                      <FormLabel>{t('Show occupied tiles')}</FormLabel>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="onlyUseUnoccupiedOases"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center gap-2">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(checked) => {
                            const value = checked;
                            field.onChange(value);
                            setSearchParams(
                              (prev) => {
                                prev.set(
                                  'only-unoccupied-oases',
                                  value.toString(),
                                );
                                return prev;
                              },
                              { replace: true },
                            );
                          }}
                        />
                      </FormControl>
                      <FormLabel>
                        {t('Only take unoccupied oasis into account')}
                      </FormLabel>
                    </FormItem>
                  )}
                />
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
                    htmlFor="bonus-finder-sort"
                    className="text-xs text-muted-foreground shrink-0"
                  >
                    {t('Sort by')}
                  </Label>
                  <Select
                    value={sortBy}
                    onValueChange={(value) => {
                      setSortBy(value as BonusFinderSort);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      id="bonus-finder-sort"
                      className="h-8 w-44"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="distance">
                        {t('Distance (closest)')}
                      </SelectItem>
                      <SelectItem value="totalBonus">
                        {t('Total bonus %')}
                      </SelectItem>
                      <SelectItem value="cropBonus">
                        {t('Crop bonus %')}
                      </SelectItem>
                      <SelectItem value="unoccupiedFirst">
                        {t('Unoccupied first')}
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
                    <Text>{t('Resources')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Coordinates')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Owner village')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Oasis')}</Text>
                  </TableHeaderCell>
                  <TableHeaderCell>
                    <Text>{t('Distance')}</Text>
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
                        resourceFieldComposition,
                        ownerVillage,
                        nearbyOases,
                        distance,
                      },
                      index,
                    ) => {
                      const resources = parseResourcesFromRFC(
                        resourceFieldComposition,
                      );

                      return (
                        <TableRow key={tileId}>
                          <TableCell className="tabular-nums">
                            <Text className="text-sm font-medium">
                              {(page - 1) * resultsPerPage + index + 1}.
                            </Text>
                          </TableCell>
                          <TableCell>
                            <Text>
                              <span className="inline-flex gap-2">
                                <Resources
                                  className="justify-center"
                                  iconClassName="size-4"
                                  resources={resources}
                                />
                              </span>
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
                          <TableCell>
                            {ownerVillage === null && (
                              <Text className="text-muted-foreground">—</Text>
                            )}
                            {ownerVillage !== null && (
                              <Text variant="link">
                                <Link
                                  to={`../map?x=${ownerVillage.coordinates.x}&y=${ownerVillage.coordinates.y}`}
                                >
                                  {ownerVillage.name}
                                </Link>
                              </Text>
                            )}
                          </TableCell>
                          <TableCell>
                            {nearbyOases.length === 0 && (
                              <Text className="text-muted-foreground">—</Text>
                            )}
                            {nearbyOases.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {nearbyOases.map(
                                  ({
                                    tileId: oasisTileId,
                                    coordinates: oasisCoordinates,
                                    resource,
                                    bonusType,
                                    isOccupied,
                                  }) => {
                                    const resourceName = t(`ICONS.${resource}`);
                                    const bonusSummary =
                                      bonusType === 2
                                        ? `25% ${resourceName} / 25% ${t('ICONS.wheat')}`
                                        : `${getOasisBonusLabel(bonusType)} ${resourceName}`;
                                    const oasisLabel = `${bonusSummary} — ${t(
                                      isOccupied
                                        ? 'Occupied oasis at ({{x}}|{{y}})'
                                        : 'Unoccupied oasis at ({{x}}|{{y}})',
                                      {
                                        x: oasisCoordinates.x,
                                        y: oasisCoordinates.y,
                                      },
                                    )}`;

                                    return (
                                      <Link
                                        key={oasisTileId}
                                        to={`../map?x=${oasisCoordinates.x}&y=${oasisCoordinates.y}`}
                                        aria-label={oasisLabel}
                                        data-tooltip-id="general-tooltip"
                                        data-tooltip-content={oasisLabel}
                                      >
                                        <BorderIndicator
                                          variant={isOccupied ? 'red' : 'green'}
                                        >
                                          <Icon
                                            className="size-4"
                                            type={getOasisBonusIconType(
                                              resource,
                                              bonusType,
                                            )}
                                            shouldShowTooltip={false}
                                          />
                                        </BorderIndicator>
                                      </Link>
                                    );
                                  },
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            <Text>{distance}</Text>
                          </TableCell>
                        </TableRow>
                      );
                    },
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

export default OasisBonusFinderPage;
