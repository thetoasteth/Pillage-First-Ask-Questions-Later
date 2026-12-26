import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { FaGithub } from 'react-icons/fa6';

export const POCKETS_URL = 'https://github.com/runpockets/pockets';
export const POCKETS_EDITION_REPO_URL =
  'https://github.com/thetoasteth/Pillage-First-Ask-Questions-Later';
export const UPSTREAM_REPO_URL =
  'https://github.com/jurerotar/Pillage-First-Ask-Questions-Later';

type PocketsIconProps = ComponentProps<'svg'> & {
  tone?: 'auto' | 'dark';
};

export const PocketsIcon = ({
  tone = 'auto',
  className,
  ...props
}: PocketsIconProps) => {
  return (
    <svg
      viewBox="0 0 500 500"
      fill="none"
      aria-hidden="true"
      className={clsx('shrink-0', className)}
      {...props}
    >
      <path
        d="M0 0 H500 V228 H92 V500 H0 V136 H408 V92 H0 Z"
        className={
          tone === 'dark'
            ? 'fill-[#ECECEC]'
            : 'fill-[#3D3C38] dark:fill-[#ECECEC]'
        }
      />
      <rect
        x="136"
        y="272"
        width="364"
        height="92"
        className={
          tone === 'dark'
            ? 'fill-[#6BCB8B]'
            : 'fill-[#35A866] dark:fill-[#6BCB8B]'
        }
      />
      <rect
        x="136"
        y="408"
        width="364"
        height="92"
        className={
          tone === 'dark'
            ? 'fill-[#7A7A76]'
            : 'fill-[#B8B5AC] dark:fill-[#7A7A76]'
        }
      />
    </svg>
  );
};

type PocketsIconTileProps = {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
};

export const PocketsIconTile = ({
  size = 'md',
  className,
}: PocketsIconTileProps) => {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center border border-[#DDDAD2] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:border-white/14 dark:bg-[#181818] dark:shadow-[0_1px_2px_rgba(0,0,0,0.35)]',
        size === 'xs'
          ? 'size-5 rounded-[5px] p-[3px]'
          : size === 'sm'
            ? 'size-5.5 rounded-[5px] p-[3.5px]'
            : 'size-6 rounded-[6px] p-1',
        className,
      )}
    >
      <PocketsIcon className="size-full" />
    </span>
  );
};

type PocketsEditionBadgeProps = {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  showTooltip?: boolean;
};

export const PocketsEditionBadge = ({
  size = 'md',
  className,
  showTooltip = false,
}: PocketsEditionBadgeProps) => {
  const { t } = useTranslation();
  const tooltip = t('Pockets Edition of Pillage First!');

  return (
    <a
      href={POCKETS_EDITION_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('Pockets Edition')}
      title={showTooltip ? undefined : tooltip}
      data-tooltip-id={showTooltip ? 'general-tooltip' : undefined}
      data-tooltip-content={showTooltip ? tooltip : undefined}
      className={clsx(
        'inline-flex items-center rounded-sm transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6BCB8B]/60',
        size === 'xs'
          ? 'gap-1.5 text-xs leading-none'
          : size === 'sm'
            ? 'gap-1.5 text-xs leading-none'
            : 'gap-2 text-xs leading-none',
        className,
      )}
    >
      <PocketsIconTile size={size} />
      <span className="inline-flex items-baseline gap-1">
        <span className="font-mono font-semibold tracking-[-0.02em] text-foreground">
          Pockets
        </span>
        <span className="font-medium text-[#2A7D47] dark:text-[#6BCB8B]">
          {t('Edition')}
        </span>
      </span>
    </a>
  );
};

type UpstreamAttributionLinkProps = {
  label?: string;
  showIcon?: boolean;
  className?: string;
};

export const UpstreamAttributionLink = ({
  label,
  showIcon = true,
  className,
}: UpstreamAttributionLinkProps) => {
  const { t } = useTranslation();

  return (
    <a
      href={UPSTREAM_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={clsx(
        'inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground',
        className,
      )}
    >
      {showIcon && <FaGithub className="size-3.5 shrink-0" />}
      <span>{label ?? t('Forked from Pillage First! by Jure Rotar')}</span>
    </a>
  );
};
