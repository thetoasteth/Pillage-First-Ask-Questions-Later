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
} & HTMLProps<HTMLDivElement>;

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

export const BorderIndicator = (
  props: PropsWithChildren<BorderIndicatorProps>,
) => {
  const {
    variant = 'gray',
    backgroundVariant = 'white',
    isOrbiting = false,
    className,
    children,
    ...rest
  } = props;

  return (
    <span
      className={clsx(
        className,
        borderVariantToClassNameMap[variant],
        'relative inline-flex items-center justify-center rounded-full bg-linear-to-t p-1 scale-75 md:scale-100 shadow-sm',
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
            r="15.75"
            fill="none"
            stroke="#fef9c3"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="24 76"
            opacity="0.92"
          />
        </svg>
      )}
      <span
        className={clsx(
          backgroundVariant
            ? backgroundVariantToClassNameMap[backgroundVariant]
            : 'bg-background',
          'relative inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
          !isOrbiting && 'outline outline-white/50 dark:outline-transparent',
        )}
      >
        {children}
      </span>
    </span>
  );
};
