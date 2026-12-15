import { clsx } from 'clsx';
import type { HTMLProps, PropsWithChildren } from 'react';

export type BorderIndicatorBorderVariant =
  | 'green'
  | 'blue'
  | 'red'
  | 'gray'
  | 'yellow'
  | 'purple'
  | 'orange';

export type BorderIndicatorBackgroundVariant = 'orange' | 'white';

type BorderIndicatorProps = {
  variant?: BorderIndicatorBorderVariant;
  backgroundVariant?: BorderIndicatorBackgroundVariant;
  isOrbiting?: boolean;
  size?: 'default' | 'compact';
  forceLightSurface?: boolean;
} & Omit<HTMLProps<HTMLDivElement>, 'size'>;

const borderVariantToClassNameMap: Record<
  BorderIndicatorBorderVariant,
  string
> = {
  green: 'from-[#15803d] to-[#4ade80]',
  blue: 'from-[#0d648e] to-[#b1e4ff]',
  red: 'from-[#D40000] to-[#F58C8C]',
  yellow: 'from-[#a16207] to-[#facc15]',
  gray: 'from-[#606060] to-[#c8c8c8]',
  purple: 'from-[#6a0dad] to-[#dcb4ff]',
  orange: 'from-[#e67e22] to-[#ffd7a1]',
};

const backgroundVariantToClassNameMap: Record<
  BorderIndicatorBackgroundVariant,
  string
> = {
  orange: 'bg-yellow-400 dark:bg-yellow-600',
  white: 'bg-background',
};

const lightSurfaceBackgroundVariantToClassNameMap: Record<
  BorderIndicatorBackgroundVariant,
  string
> = {
  orange: 'bg-yellow-400 text-stone-900',
  white: 'bg-white text-stone-900',
};

export const BorderIndicator = (
  props: PropsWithChildren<BorderIndicatorProps>,
) => {
  const {
    variant = 'gray',
    backgroundVariant = 'white',
    isOrbiting = false,
    size = 'default',
    forceLightSurface = false,
    className,
    children,
    ...rest
  } = props;

  const isCompact = size === 'compact';
  const surfaceClassName = forceLightSurface
    ? lightSurfaceBackgroundVariantToClassNameMap[backgroundVariant]
    : backgroundVariantToClassNameMap[backgroundVariant];

  return (
    <span
      className={clsx(
        className,
        borderVariantToClassNameMap[variant],
        'relative inline-flex items-center justify-center rounded-full bg-linear-to-t shadow-sm',
        isCompact
          ? 'p-[2.5px] scale-85 md:scale-100'
          : 'p-1 scale-75 md:scale-100',
      )}
      {...rest}
    >
      {isOrbiting && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full animate-badge-orbit"
          viewBox="0 0 36 36"
        >
          <circle
            cx="18"
            cy="18"
            r={isCompact ? 16.2 : 15.75}
            fill="none"
            stroke="#fef9c3"
            strokeWidth={isCompact ? 3.2 : 3.5}
            strokeLinecap="round"
            strokeDasharray="24 76"
            opacity="0.92"
          />
        </svg>
      )}
      <span
        className={clsx(
          surfaceClassName,
          'relative inline-flex items-center justify-center rounded-full tabular-nums',
          isCompact
            ? 'size-4.5 text-[10px] leading-none font-bold'
            : 'size-5 text-xs font-semibold',
          !isOrbiting &&
            (forceLightSurface
              ? 'outline outline-white/50'
              : 'outline outline-white/50 dark:outline-transparent'),
        )}
      >
        {children}
      </span>
    </span>
  );
};
