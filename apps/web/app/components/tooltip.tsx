import { clsx } from 'clsx';
import {
  Tooltip as ReactTooltip,
  type ITooltip as ReactTooltipProps,
} from 'react-tooltip';

export const Tooltip = (props: ReactTooltipProps) => {
  const { className, classNameArrow, opacity = 1, ...rest } = props;

  return (
    <ReactTooltip
      opacity={opacity}
      className={clsx(
        'z-50! rounded-lg! border! border-border! bg-popover! px-2.5! py-1.5! text-popover-foreground! shadow-lg!',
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
