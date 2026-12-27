import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PocketsIcon, UPSTREAM_REPO_URL } from 'app/components/pockets-brand';

const focusRingClassName =
  'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring';

export const valleyButtonClassName = clsx(
  'inline-flex items-center justify-center rounded-lg bg-primary font-semibold text-primary-foreground transition-colors hover:bg-[#ffd76e] disabled:pointer-events-none disabled:opacity-50',
  focusRingClassName,
);

export const valleyOutlineButtonClassName = clsx(
  'inline-flex items-center justify-center rounded-lg border bg-background font-semibold text-foreground transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-50',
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
          'inline-flex items-center gap-2.5 whitespace-nowrap rounded-lg border border-border bg-[#0f1812] px-2.5 py-2 text-sm font-semibold transition-colors hover:text-primary md:px-3.5 md:text-base',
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

// Keeps the hero and every section on the same 76rem column at any width.
export const valleyContainerClassName =
  'px-5 md:px-[max(5vw,calc((100%-76rem)/2))]';
export const valleyHeadingClassName =
  'font-grenze text-5xl leading-none font-semibold text-balance md:text-[56px]';
export const valleySubheadingClassName = 'text-xl leading-tight font-semibold';
export const valleyTwoColumnClassName = 'grid gap-x-14 gap-y-10 md:grid-cols-2';

const navigationLinkClassName =
  'rounded-md px-3 py-2.5 transition-colors outline-none hover:text-primary focus-visible:outline-3 focus-visible:outline-ring';

export const ValleyHeader = () => {
  return (
    <header className="relative flex flex-wrap items-center justify-between gap-4 py-6.5">
      <ValleyBrand />
      <nav
        aria-label="Main"
        className="hidden rounded-lg bg-background px-2.5 text-base font-semibold md:flex md:gap-2"
      >
        <Link
          to="/game-worlds"
          className={navigationLinkClassName}
        >
          Game worlds
        </Link>
        <Link
          to="/#tribes"
          className={navigationLinkClassName}
        >
          Tribes
        </Link>
        <Link
          to="/getting-started"
          className={navigationLinkClassName}
        >
          Getting started
        </Link>
        <Link
          to="/frequently-asked-questions"
          className={navigationLinkClassName}
        >
          FAQ
        </Link>
      </nav>
    </header>
  );
};

/** Row of stakes along the bottom of a picture. */
export const PalisadeEdge = () => {
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="30"
      className="absolute -bottom-px left-0 hidden md:block"
    >
      <defs>
        <pattern
          id="palisade"
          width="24"
          height="30"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M1 30V11L12 0L23 11V30Z"
            fill="#17231b"
          />
        </pattern>
      </defs>
      <rect
        width="100%"
        height="30"
        fill="url(#palisade)"
      />
    </svg>
  );
};

export const ValleyFooter = () => {
  return (
    <footer className="border-t border-[#40513f] pb-safe">
      <div
        className={clsx(
          valleyContainerClassName,
          'flex flex-wrap justify-between gap-x-10 gap-y-4 pt-7.5 pb-10 text-[15px] text-muted-foreground',
        )}
      >
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-6 gap-y-1.5 text-foreground"
        >
          <Link
            to="/game-worlds"
            className={valleyLinkClassName}
          >
            Your game worlds
          </Link>
          <Link
            to="/game-worlds/import"
            className={valleyLinkClassName}
          >
            Import game world
          </Link>
          <Link
            to="/getting-started"
            className={valleyLinkClassName}
          >
            Getting started
          </Link>
          <Link
            to="/frequently-asked-questions"
            className={valleyLinkClassName}
          >
            FAQ
          </Link>
        </nav>
        <ValleyAttribution className="max-w-[62ch]" />
      </div>
    </footer>
  );
};
