import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PocketsIcon, UPSTREAM_REPO_URL } from 'app/components/pockets-brand';

const focusRingClassName =
  'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring';

export const valleyButtonClassName = clsx(
  'inline-flex items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground transition-colors hover:bg-[#ffd76e] disabled:pointer-events-none disabled:opacity-50',
  focusRingClassName,
);

export const valleyOutlineButtonClassName = clsx(
  'inline-flex items-center justify-center rounded-lg border bg-background font-bold text-foreground transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-50',
  focusRingClassName,
);

export const valleyLinkClassName = clsx(
  'rounded-sm underline underline-offset-4 transition-colors hover:text-primary',
  focusRingClassName,
);

export const PillageFirstLogo = ({ className }: { className?: string }) => {
  const { t } = useTranslation('public');

  return (
    <Link
      to="/"
      className={clsx('block shrink-0 rounded-sm', focusRingClassName)}
    >
      <img
        alt={t('Pillage First! logo')}
        src="/pillage-first-logo-horizontal.svg"
        width="210"
        height="31"
        className={clsx('block h-auto', className)}
      />
    </Link>
  );
};

/** Logo with the Pockets Edition badge beside it. */
export const ValleyBrand = () => {
  const { t } = useTranslation('public');

  return (
    <div className="flex items-center gap-3 md:gap-4.5">
      <PillageFirstLogo className="w-41 md:w-52.5" />
      <Link
        to="/#pockets"
        className={clsx(
          'inline-flex items-center gap-2.5 whitespace-nowrap rounded-lg border border-border bg-[#0f1812] px-2.5 py-2 text-base font-bold transition-colors hover:text-primary md:px-3.5 md:text-lg',
          focusRingClassName,
        )}
      >
        <PocketsIcon
          tone="dark"
          className="size-4.5"
        />
        {t('Pockets Edition')}
      </Link>
    </div>
  );
};

export const ValleyAttribution = ({ className }: { className?: string }) => {
  const { t } = useTranslation('public');

  return (
    <p className={className}>
      {t('Pockets Edition, open source under AGPL-3.0.')}{' '}
      <a
        href={UPSTREAM_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={clsx(valleyLinkClassName, 'text-foreground')}
      >
        {t('Forked from Pillage First! by Jure Rotar')}
      </a>
      . {t('Not affiliated with Travian Games GmbH.')}
    </p>
  );
};
