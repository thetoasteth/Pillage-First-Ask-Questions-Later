import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FaLock } from 'react-icons/fa6';
import { ImHammer } from 'react-icons/im';
import { IoIosArrowRoundForward } from 'react-icons/io';
import { LuCircleAlert, LuConstruction, LuPackage } from 'react-icons/lu';
import { OverflowContainer } from 'app/(game)/(village-slug)/components/building-layout';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { ScheduledUpgradeReadinessPopover } from 'app/(game)/(village-slug)/components/scheduled-upgrade-readiness-popover';
import { useCancelConstruction } from 'app/(game)/(village-slug)/hooks/use-cancel-construction';
import { useScheduledBuildingUpgradeReadiness } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import { useScheduledBuildingUpgrades } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrades';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import {
  CurrentVillageBuildingQueueContext,
  getBuildingUpgradeQueueEntryKey,
} from 'app/(game)/(village-slug)/providers/current-village-building-queue-context';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

export const VillageConstructionTable = () => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const { buildingUpgradeEvents } = use(CurrentVillageBuildingQueueContext);

  const totalSlotsCount = 5;
  const availableSlotsCount = tribe === 'romans' ? 2 : 1;

  const slots = useMemo(() => {
    const emptySlotsCount = Math.max(
      0,
      totalSlotsCount - buildingUpgradeEvents.length,
    );
    const base = buildingUpgradeEvents.map((event) => ({
      type: 'building' as const,
      event,
    }));
    const empties = Array.from({ length: emptySlotsCount }, (_, i) => {
      const slotIndex = buildingUpgradeEvents.length + i;
      const isFree = slotIndex < availableSlotsCount;
      return {
        type: 'empty' as const,
        id: `empty-slot-${slotIndex}`,
        status: isFree ? 'free' : ('locked' as const),
      };
    });
    return [...base, ...empties];
  }, [buildingUpgradeEvents, availableSlotsCount]);

  const { mutate: cancelConstruction } = useCancelConstruction();
  const { cancelScheduledBuildingUpgrade } = useScheduledBuildingUpgrades();
  const { readinessById, getReadinessTooltip } =
    useScheduledBuildingUpgradeReadiness();

  return (
    <OverflowContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell className="text-left">
              {t('Building')}
            </TableHeaderCell>
            <TableHeaderCell className="text-center">
              {t('Level')}
            </TableHeaderCell>
            <TableHeaderCell className="text-right">
              {t('Time remaining')}
            </TableHeaderCell>
            <TableHeaderCell className="w-20 text-right">
              {t('Actions')}
            </TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {slots.slice(0, totalSlotsCount).map((slot) => {
            if (slot.type === 'building') {
              const isScheduled =
                slot.event.type === 'scheduledBuildingUpgrade';
              const readiness = isScheduled
                ? readinessById.get(slot.event.id)
                : undefined;
              const readinessTooltip = getReadinessTooltip(readiness);

              const buildingName = t(`BUILDINGS.${slot.event.buildingId}.NAME`);
              const cancelAriaLabel = t('Cancel {{building}} level {{level}}', {
                building: buildingName,
                level: slot.event.level,
              });

              return (
                <TableRow key={getBuildingUpgradeQueueEntryKey(slot.event)}>
                  <TableCell className="text-left">
                    <span className="inline-flex items-center gap-2">
                      <LuConstruction className="size-4 shrink-0 text-muted-foreground" />
                      <span className="font-medium">{buildingName}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap tabular-nums">
                    {slot.event.level - 1}{' '}
                    <IoIosArrowRoundForward className="inline" />{' '}
                    {slot.event.level}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {'startsAt' in slot.event ? (
                      <Countdown
                        endsAt={slot.event.startsAt + slot.event.duration}
                      />
                    ) : readiness?.status === 'missing-resources' ? (
                      <ScheduledUpgradeReadinessPopover
                        align="end"
                        className="inline-flex items-center gap-1.5 text-destructive"
                        message={readinessTooltip}
                        readiness={readiness}
                      >
                        <LuCircleAlert
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        <span>{t('Insufficient resources at start')}</span>
                      </ScheduledUpgradeReadinessPopover>
                    ) : readiness?.status === 'cancelled-by-earlier-upgrade' ? (
                      <ScheduledUpgradeReadinessPopover
                        align="end"
                        className="inline-flex items-center gap-1.5 text-warning"
                        message={readinessTooltip}
                        readiness={readiness}
                      >
                        <LuCircleAlert
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        <span>{t('Blocked by earlier upgrade')}</span>
                      </ScheduledUpgradeReadinessPopover>
                    ) : readiness?.reliesOnDeliveryAt !== undefined ? (
                      <ScheduledUpgradeReadinessPopover
                        align="end"
                        className="inline-flex items-center gap-1.5 text-muted-foreground"
                        message={readinessTooltip}
                        readiness={readiness}
                      >
                        <LuPackage
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        <span>{t('Awaiting delivery')}</span>
                      </ScheduledUpgradeReadinessPopover>
                    ) : (
                      <span className="text-muted-foreground">
                        {t('In queue')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {isScheduled ? (
                      <Button
                        aria-label={cancelAriaLabel}
                        onClick={() => {
                          cancelScheduledBuildingUpgrade({
                            scheduledUpgradeId: slot.event.id,
                          });
                        }}
                        size="sm"
                        variant="outline"
                      >
                        {t('Cancel')}
                      </Button>
                    ) : (
                      <Popover>
                        <PopoverTrigger
                          render={
                            <Button
                              aria-label={cancelAriaLabel}
                              size="sm"
                              variant="outline"
                            >
                              {t('Cancel')}
                            </Button>
                          }
                        />
                        <PopoverContent
                          align="end"
                          className="w-64 p-3 text-left"
                        >
                          <div className="flex flex-col gap-2.5">
                            <Text className="text-sm font-medium whitespace-normal">
                              {t('Cancel {{building}} (Lv. {{level}})?', {
                                building: buildingName,
                                level: slot.event.level,
                              })}
                            </Text>
                            <Text className="text-xs text-muted-foreground whitespace-normal">
                              {t(
                                'Cancelling an active construction stops progress immediately.',
                              )}
                            </Text>
                            <div className="flex justify-end gap-2">
                              <PopoverClose
                                render={
                                  <Button
                                    size="sm"
                                    variant="outline"
                                  >
                                    {t('Keep')}
                                  </Button>
                                }
                              />
                              <PopoverClose
                                render={
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => {
                                      cancelConstruction({
                                        eventId: slot.event.id,
                                      });
                                    }}
                                  >
                                    {t('Cancel construction')}
                                  </Button>
                                }
                              />
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                  </TableCell>
                </TableRow>
              );
            }

            return (
              <TableRow
                key={slot.id}
                className="opacity-70"
              >
                <TableCell className="text-left">
                  <span className="inline-flex items-center gap-2 text-muted-foreground">
                    {slot.status === 'free' ? (
                      <ImHammer className="size-3.5 shrink-0" />
                    ) : (
                      <FaLock className="size-3.5 shrink-0" />
                    )}
                    <span>{t('Empty')}</span>
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">—</TableCell>
                <TableCell className="text-right text-muted-foreground">
                  —
                </TableCell>
                <TableCell className="text-right text-muted-foreground">
                  —
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </OverflowContainer>
  );
};
