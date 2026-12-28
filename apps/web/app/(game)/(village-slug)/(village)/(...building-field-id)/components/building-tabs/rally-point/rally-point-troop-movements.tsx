import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { troopMovementCategorySchema } from '@pillage-first/types/dtos/troop-movement';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { TroopMovementFilters } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/troop-movement-filters';
import { TroopMovementTable } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/troop-movement-table';
import { useTroopMovementFilters } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-troop-movement-filters';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { useVillageTroopMovementStats } from 'app/(game)/(village-slug)/hooks/use-village-troop-movement-stats';
import { useVillageTroopMovements } from 'app/(game)/(village-slug)/hooks/use-village-troop-movements';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Pagination } from 'app/components/ui/pagination';

export const RallyPointTroopMovements = () => {
  const { t } = useTranslation();
  const stats = useVillageTroopMovementStats();
  const { troopMovements } = useVillageTroopMovements();
  const {
    filters: troopMovementFilters,
    onFiltersChange: onTroopMovementFiltersChange,
    page,
    handlePageChange,
  } = useTroopMovementFilters();

  const filteredTroopMovements = useMemo(() => {
    const activeFilters = new Set(troopMovementFilters);
    return troopMovements.filter(({ category }) => activeFilters.has(category));
  }, [troopMovementFilters, troopMovements]);

  const pagination = usePagination(filteredTroopMovements, 20, page);
  const areMovementsHiddenByFilters =
    filteredTroopMovements.length === 0 && troopMovements.length > 0;

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Troop movements')}</Text>}>
          <Bookmark tab="troop-movements" />
          <InformationPopover ariaLabel={t('Troop movements')}>
            <Text>
              {t(
                'This is a view of troop movements related to this village. You may toggle different types through filters below.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <TroopMovementFilters
          stats={stats}
          troopMovementFilters={troopMovementFilters}
          onChange={onTroopMovementFiltersChange}
        />
        {filteredTroopMovements.length === 0 ? (
          areMovementsHiddenByFilters ? (
            <div className="flex flex-wrap items-center gap-3">
              <Text className="text-muted-foreground">
                {t('No troop movements match the selected filters.')}
              </Text>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onTroopMovementFiltersChange([
                    ...troopMovementCategorySchema.options,
                  ])
                }
              >
                {t('Reset filters')}
              </Button>
            </div>
          ) : (
            <Text>{t('There are currently no troop movements.')}</Text>
          )
        ) : (
          <>
            <div className="flex flex-col gap-4">
              {pagination.currentPageItems.map((movement) => (
                <TroopMovementTable
                  key={movement.id}
                  movement={movement}
                />
              ))}
            </div>
            <div className="flex w-full justify-end">
              <Pagination
                {...pagination}
                setPage={handlePageChange}
              />
            </div>
          </>
        )}
      </SectionContent>
    </Section>
  );
};
