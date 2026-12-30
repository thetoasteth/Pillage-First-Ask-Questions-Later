import { clsx } from 'clsx';
import { type ReactNode, useCallback, useState } from 'react';
import { LuCircleAlert, LuPackage } from 'react-icons/lu';
import type { ScheduledBuildingUpgradeReadiness } from 'app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  VERTICAL_ONLY_COLLISION_AVOIDANCE,
} from 'app/components/ui/popover';

type ScheduledUpgradeReadinessPopoverProps = {
  readiness?: ScheduledBuildingUpgradeReadiness;
  message?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
};

export const ScheduledUpgradeReadinessPopover = ({
  readiness,
  message,
  open,
  onOpenChange,
  side = 'top',
  align = 'start',
  className,
  ariaLabel,
  children,
}: ScheduledUpgradeReadinessPopoverProps) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange],
  );

  if (!message) {
    return children;
  }

  const isMissingResources = readiness?.status === 'missing-resources';
  const isCancelledByEarlierUpgrade =
    readiness?.status === 'cancelled-by-earlier-upgrade';
  const isAtRisk = isMissingResources || isCancelledByEarlierUpgrade;

  return (
    <Popover
      open={isOpen}
      onOpenChange={handleOpenChange}
    >
      <PopoverTrigger
        render={
          <button
            aria-label={ariaLabel ?? message}
            className={clsx(
              'cursor-pointer text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-xs',
              className,
            )}
            data-tooltip-content={!isOpen ? message : undefined}
            data-tooltip-id={!isOpen ? 'general-tooltip' : undefined}
            type="button"
          >
            {children}
          </button>
        }
      />
      <PopoverContent
        align={align}
        className="w-max max-w-[min(18rem,calc(100vw-2rem))] px-3 py-2 text-left text-xs leading-snug"
        collisionAvoidance={VERTICAL_ONLY_COLLISION_AVOIDANCE}
        side={side}
        sideOffset={6}
      >
        <div className="flex items-start gap-2">
          {isAtRisk ? (
            <LuCircleAlert
              aria-hidden="true"
              className={clsx(
                'mt-0.5 size-4 shrink-0',
                isMissingResources ? 'text-destructive' : 'text-warning',
              )}
            />
          ) : (
            <LuPackage
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
          )}
          <span>{message}</span>
        </div>
      </PopoverContent>
    </Popover>
  );
};
