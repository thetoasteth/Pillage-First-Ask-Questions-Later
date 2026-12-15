import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuList, LuSearch, LuTrash2 } from 'react-icons/lu';
import { Link } from 'react-router';
import {
  isOasisTile,
  isOccupiableOasisTile,
  isOccupiedOasisTile,
  isOccupiedOccupiableTile,
} from '@pillage-first/utils/guards/map';
import {
  calculateDistanceBetweenPoints,
  roundToNDecimalPoints,
} from '@pillage-first/utils/math';
import { useMapMarkers } from 'app/(game)/(village-slug)/(map)/hooks/use-map-markers';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMap } from 'app/(game)/(village-slug)/hooks/use-map';
import { usePagination } from 'app/(game)/(village-slug)/hooks/use-pagination';
import { Icon } from 'app/components/icon';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from 'app/components/ui/dialog';
import { Input } from 'app/components/ui/input';
import { Pagination } from 'app/components/ui/pagination';

export const MapMarkers = () => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const { mapMarkers, deleteMapMarker, isDeletingMapMarker } = useMapMarkers();
  const { currentVillage } = useCurrentVillage();
  const { map } = useMap();

  const enrichedMarkers = useMemo(() => {
    return mapMarkers.flatMap((marker) => {
      const tile = map.at(marker.tileId - 1);
      if (!tile) {
        return [];
      }

      const tileName = isOasisTile(tile)
        ? !isOccupiableOasisTile(tile)
          ? t('Wilderness')
          : isOccupiedOasisTile(tile)
            ? t('Occupied oasis')
            : t('Unoccupied oasis')
        : isOccupiedOccupiableTile(tile)
          ? tile.ownerVillage.name
          : t('Abandoned valley');

      const distance = roundToNDecimalPoints(
        calculateDistanceBetweenPoints(
          currentVillage.coordinates,
          tile.coordinates,
        ),
      );

      return [{ marker, tile, tileName, distance }];
    });
  }, [currentVillage.coordinates, map, mapMarkers, t]);

  const filteredMarkers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return enrichedMarkers;
    }

    return enrichedMarkers.filter(({ marker, tile, tileName }) => {
      const coords = `${tile.coordinates.x}|${tile.coordinates.y}`;
      return (
        marker.description.toLowerCase().includes(query) ||
        tileName.toLowerCase().includes(query) ||
        coords.includes(query)
      );
    });
  }, [enrichedMarkers, searchQuery]);

  const pagination = usePagination(filteredMarkers, 5);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (!open) {
          setSearchQuery('');
        }
      }}
    >
      <DialogTrigger
        render={
          <button
            type="button"
            className="pointer-events-auto relative inline-flex size-10 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent md:size-12"
            aria-label={t('Map markers')}
            data-tooltip-id="general-tooltip"
            data-tooltip-content={t('Map markers')}
            data-testid="map-markers-button"
          >
            <LuList className="size-5" />
            {mapMarkers.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-primary px-1 text-2xs font-semibold tabular-nums text-primary-foreground shadow-sm ring-2 ring-background">
                {mapMarkers.length > 99 ? '99+' : mapMarkers.length}
              </span>
            )}
          </button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Map markers')}</DialogTitle>
          <DialogDescription>
            {t('Select a marker to go to its map tile.')}
          </DialogDescription>
        </DialogHeader>
        {mapMarkers.length > 5 && (
          <div className="relative">
            <LuSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                pagination.setPage(1);
              }}
              placeholder={t('Filter markers by label, tile, or coordinates')}
              aria-label={t('Filter markers')}
              className="pl-8"
            />
          </div>
        )}
        {mapMarkers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('No map markers yet. Add a marker from a map tile.')}
          </p>
        ) : filteredMarkers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('No matching markers found.')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {pagination.currentPageItems.map(
              ({ marker, tile, tileName, distance }) => {
                const { x, y } = tile.coordinates;

                return (
                  <li
                    key={marker.tileId}
                    className="flex items-center gap-2 py-2"
                  >
                    <Link
                      to={`?x=${x}&y=${y}`}
                      onClick={() => setIsOpen(false)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 hover:bg-accent focus-visible:outline focus-visible:outline-ring"
                    >
                      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-muted/80 border border-border/60">
                        <Icon
                          type={marker.icon}
                          style={{
                            color: marker.color,
                            filter:
                              'drop-shadow(0 1px 1px rgba(0, 0, 0, 0.55))',
                          }}
                          className="size-4"
                          shouldShowTooltip={false}
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block whitespace-pre-wrap wrap-break-word text-sm font-medium">
                          {marker.description || tileName}
                        </span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {marker.description ? `${tileName} · ` : ''}({x}|{y})
                          {' · '}
                          {t('{{count}} fields', { count: distance })}
                        </span>
                      </span>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('Remove marker at ({{x}}|{{y}})', { x, y })}
                      disabled={isDeletingMapMarker}
                      onClick={() => deleteMapMarker({ tileId: marker.tileId })}
                    >
                      <LuTrash2 className="size-4" />
                    </Button>
                  </li>
                );
              },
            )}
          </ul>
        )}
        {pagination.pageCount > 1 && (
          <div className="flex justify-end">
            <Pagination {...pagination} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
