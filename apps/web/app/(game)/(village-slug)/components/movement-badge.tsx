import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { Separator } from 'app/components/ui/separator';

type MovementBadgeProps = {
  icon: ReactNode;
  tooltipContent: string;
  count: number;
  earliestResolvesAt: number;
  href?: string;
  isDangerous?: boolean;
};

export const MovementBadge = ({
  icon,
  tooltipContent,
  count,
  earliestResolvesAt,
  href,
  isDangerous = false,
}: MovementBadgeProps) => {
  const content = (
    <div
      data-tooltip-id="general-tooltip"
      data-tooltip-content={tooltipContent}
      className={clsx(
        'inline-flex gap-1.5 backdrop-blur-md border border-l-0 items-center rounded-r-md py-1 px-2.5 lg:py-1.5 shadow-md font-semibold text-xs lg:text-sm tabular-nums transition-[background-color,border-color,box-shadow]',
        isDangerous
          ? 'border-destructive/70 bg-destructive/10 text-destructive hover:bg-destructive/20'
          : 'bg-card/95 border-border hover:bg-accent',
      )}
    >
      {!href && <span className="sr-only">{tooltipContent}</span>}
      <span className="inline-flex gap-2 min-w-16">
        {icon}
        <Countdown endsAt={earliestResolvesAt} />
      </span>
      <Separator orientation="vertical" />
      <span className="inline-flex min-w-4 lg:min-w-6 justify-end">
        {count > 9 ? '9+' : count}
      </span>
    </div>
  );

  if (href) {
    return (
      <Link
        aria-label={tooltipContent}
        to={href}
        relative="path"
      >
        {content}
      </Link>
    );
  }

  return content;
};
