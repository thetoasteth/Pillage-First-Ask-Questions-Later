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
            : 'fill-[#1A1A18] dark:fill-[#ECECEC]'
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
            : 'fill-[#2A7D47] dark:fill-[#6BCB8B]'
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
            : 'fill-[#64615B] dark:fill-[#7A7A76]'
        }
      />
    </svg>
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
        'inline-flex items-center border border-[#ECECEC]/15 bg-[#181816] text-[#ECECEC] shadow-xs transition-colors hover:border-[#6BCB8B]/55 hover:bg-[#222220] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6BCB8B]/60',
        size === 'xs'
          ? 'gap-1 rounded-sm px-1.5 py-0.5 text-[11px] leading-tight'
          : size === 'sm'
            ? 'gap-1.5 rounded-md px-2 py-1 text-xs'
            : 'gap-1.5 rounded-md px-2.5 py-1.5 text-xs',
        className,
      )}
    >
      <PocketsIcon
        tone="dark"
        className={
          size === 'xs' ? 'size-3' : size === 'sm' ? 'size-3.5' : 'size-4'
        }
      />
      <span className="font-mono font-semibold tracking-[-0.02em]">
        Pockets
      </span>
      <span className="font-medium text-[#6BCB8B]">{t('Edition')}</span>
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
