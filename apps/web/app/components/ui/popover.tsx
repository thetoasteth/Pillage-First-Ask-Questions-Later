import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';

export const Popover = ({
  ...props
}: ComponentProps<typeof PopoverPrimitive.Root>) => {
  return (
    <PopoverPrimitive.Root
      data-slot="popover"
      {...props}
    />
  );
};

export const PopoverTrigger = (
  props: ComponentProps<typeof PopoverPrimitive.Trigger>,
) => (
  <PopoverPrimitive.Trigger
    data-slot="popover-trigger"
    {...props}
  />
);

/**
 * Keeps tall popovers above/below their trigger (scrolling within the
 * available height) instead of flipping sideways when space is tight.
 */
export const VERTICAL_ONLY_COLLISION_AVOIDANCE = {
  side: 'flip',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const;

export const PopoverContent = ({
  className,
  align = 'center',
  disableAnchorTracking,
  sideOffset = 4,
  side,
  collisionAvoidance,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Popup> &
  Pick<
    ComponentProps<typeof PopoverPrimitive.Positioner>,
    | 'align'
    | 'collisionAvoidance'
    | 'disableAnchorTracking'
    | 'side'
    | 'sideOffset'
  >) => {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        side={side}
        collisionPadding={8}
        collisionAvoidance={collisionAvoidance}
        disableAnchorTracking={disableAnchorTracking}
        sideOffset={sideOffset}
        className="z-50"
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={clsx(
            'bg-popover text-popover-foreground z-50 origin-(--transform-origin) rounded-md border p-1 shadow-md outline-hidden transition-[opacity,transform] duration-150 data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95',
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
};

export const PopoverClose = (
  props: ComponentProps<typeof PopoverPrimitive.Close>,
) => (
  <PopoverPrimitive.Close
    data-slot="popover-close"
    {...props}
  />
);

export const PopoverArrow = ({
  className,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Arrow>) => {
  return (
    <PopoverPrimitive.Arrow
      data-slot="popover-arrow"
      className={clsx('fill-popover stroke-border', className)}
      {...props}
    />
  );
};
