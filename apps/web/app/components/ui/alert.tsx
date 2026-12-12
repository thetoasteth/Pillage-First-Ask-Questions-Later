import { clsx } from 'clsx';
import type { ComponentType, ReactNode } from 'react';
import {
  LuCircleAlert,
  LuCircleCheck,
  LuInfo,
  LuTriangleAlert,
} from 'react-icons/lu';

type AlertVariant = 'warning' | 'error' | 'info' | 'success';

const variantStyles: Record<
  AlertVariant,
  {
    bg: string;
    border: string;
    text: string;
    icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  warning: {
    bg: 'bg-yellow-100/80 dark:bg-yellow-900/25',
    border: 'border-yellow-300/80 dark:border-yellow-700/50',
    text: 'text-yellow-800 dark:text-yellow-300',
    icon: LuTriangleAlert,
  },
  error: {
    bg: 'bg-red-100/80 dark:bg-red-900/25',
    border: 'border-red-300/80 dark:border-red-700/50',
    text: 'text-red-800 dark:text-red-300',
    icon: LuCircleAlert,
  },
  info: {
    bg: 'bg-blue-100/80 dark:bg-blue-900/25',
    border: 'border-blue-300/80 dark:border-blue-700/50',
    text: 'text-blue-800 dark:text-blue-300',
    icon: LuInfo,
  },
  success: {
    bg: 'bg-green-100/80 dark:bg-green-900/25',
    border: 'border-green-300/80 dark:border-green-700/50',
    text: 'text-green-800 dark:text-green-300',
    icon: LuCircleCheck,
  },
};

type AlertProps = {
  variant?: AlertVariant;
  className?: string;
  children: ReactNode;
};

export const Alert = ({
  variant = 'warning',
  className,
  children,
}: AlertProps) => {
  const { bg, border, text, icon: VariantIcon } = variantStyles[variant];
  const role = variant === 'info' || variant === 'success' ? 'status' : 'alert';

  return (
    <div
      className={clsx(
        'flow-root rounded-lg border p-2.5 text-sm sm:flex',
        text,
        bg,
        border,
        className,
      )}
      role={role}
    >
      <VariantIcon
        aria-hidden={true}
        className="float-left mr-3 mt-0.5 size-5 shrink-0 sm:float-none"
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};
