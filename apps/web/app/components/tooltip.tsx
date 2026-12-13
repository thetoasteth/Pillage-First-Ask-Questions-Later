import { clsx } from 'clsx';
import { useEffect, useState } from 'react';
import {
  Tooltip as ReactTooltip,
  type ITooltip as ReactTooltipProps,
} from 'react-tooltip';

const HOVER_CAPABLE_QUERY = '(hover: hover) and (pointer: fine)';

export const Tooltip = (props: ReactTooltipProps) => {
  const { className, classNameArrow, opacity = 1, ...rest } = props;
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(HOVER_CAPABLE_QUERY);
    const update = () => setCanHover(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  if (!canHover) {
    return null;
  }

  return (
    <ReactTooltip
      opacity={opacity}
      className={clsx(
        // Above dropdowns, popovers and dialogs (z-50) so tooltips inside them stay visible.
        'z-100! rounded-lg! border! border-border! bg-popover! px-2.5! py-1.5! text-popover-foreground! shadow-lg!',
        className,
      )}
      classNameArrow={clsx(
        'border-r border-b border-border bg-popover!',
        classNameArrow,
      )}
      {...rest}
    />
  );
};
