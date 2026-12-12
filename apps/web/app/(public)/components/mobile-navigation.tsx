import { use, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BiWorld } from 'react-icons/bi';
import { CiImport } from 'react-icons/ci';
import { FaRegNewspaper } from 'react-icons/fa6';
import { GrHelpBook } from 'react-icons/gr';
import { HiOutlineMenu } from 'react-icons/hi';
import { IoIosChatbubbles } from 'react-icons/io';
import { IoCreate } from 'react-icons/io5';
import { LuBookMarked, LuMoon, LuSun } from 'react-icons/lu';
import { Link, useLocation } from 'react-router';
import {
  PocketsVersionBadge,
  UpstreamAttributionLink,
} from 'app/components/pockets-brand';
import { Text } from 'app/components/text';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { useDialog } from 'app/hooks/use-dialog';
import { CookieContext } from 'app/providers/cookie-context';
import { setCookie, UI_COLOR_SCHEME_COOKIE_NAME } from 'app/utils/device';

const navItemClassName =
  'flex w-full items-center gap-2.5 rounded-md px-2 py-2.5 text-sm font-medium text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none transition-colors';

export const MobileNavigation = () => {
  const { t } = useTranslation('public');
  const { key } = useLocation();
  const { isOpen, openModal, closeModal } = useDialog();
  const { uiColorScheme } = use(CookieContext);
  const nextColorScheme = uiColorScheme === 'dark' ? 'light' : 'dark';
  const themeToggleLabel =
    uiColorScheme === 'dark'
      ? t('Switch to light mode')
      : t('Switch to dark mode');

  // biome-ignore lint/correctness/useExhaustiveDependencies: Key is expected
  useEffect(() => {
    closeModal();
  }, [key, closeModal]);

  return (
    <header className="flex lg:hidden mt-2 mb-4 mx-2 p-2 w-[calc(100%-1rem)] justify-between items-center shadow-2xl border border-border rounded-lg bg-card transition-colors">
      <Link to="/">
        <img
          alt={t('Pillage First! logo')}
          width="200"
          height="30"
          src="/pillage-first-logo-horizontal.svg"
        />
      </Link>
      <div className="flex items-center gap-1.5">
        <button
          className="p-2 bg-muted rounded-md text-foreground transition-transform active:scale-95 active:shadow-inner"
          type="button"
          aria-label={themeToggleLabel}
          onClick={() => {
            void setCookie(UI_COLOR_SCHEME_COOKIE_NAME, nextColorScheme);
          }}
        >
          {uiColorScheme === 'dark' ? (
            <LuSun className="text-xl" />
          ) : (
            <LuMoon className="text-xl" />
          )}
        </button>
        <button
          className="p-2 bg-muted rounded-md transition-transform active:scale-95 active:shadow-inner"
          type="button"
          aria-label={t('Open navigation menu')}
          aria-expanded={isOpen}
          onClick={openModal}
        >
          <HiOutlineMenu className="text-xl text-foreground" />
        </button>
        <Dialog
          open={isOpen}
          onOpenChange={(open) => {
            if (open) {
              openModal();
            } else {
              closeModal();
            }
          }}
        >
          <DialogContent className="bg-card h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] sm:max-w-md flex flex-col gap-3 overflow-y-auto scrollbar-hidden">
            <DialogHeader className="pr-8">
              <DialogTitle className="sr-only">
                {t('Navigation menu')}
              </DialogTitle>
              <Link
                to="/"
                className="inline-flex w-fit"
              >
                <img
                  alt={t('Pillage First! logo')}
                  width="200"
                  height="30"
                  src="/pillage-first-logo-horizontal.svg"
                />
              </Link>
            </DialogHeader>

            <div className="border-t border-dashed border-border w-full" />
            <div className="flex flex-col gap-1">
              <Text className="px-2 text-2xs font-semibold uppercase text-muted-foreground">
                {t('Game')}
              </Text>
              <ul className="flex flex-col gap-0.5">
                <li>
                  <Link
                    className={navItemClassName}
                    to="/game-worlds/create"
                  >
                    <IoCreate className="text-muted-foreground text-lg shrink-0" />
                    <span>{t('Create a new game world')}</span>
                  </Link>
                </li>
                <li>
                  <Link
                    className={navItemClassName}
                    to="/game-worlds"
                  >
                    <BiWorld className="text-muted-foreground text-lg shrink-0" />
                    <span>{t('Your game worlds')}</span>
                  </Link>
                </li>
                <li>
                  <Link
                    className={navItemClassName}
                    to="/game-worlds/import"
                  >
                    <CiImport className="text-muted-foreground text-lg shrink-0" />
                    <span>{t('Import game world')}</span>
                  </Link>
                </li>
              </ul>
            </div>

            <div className="border-t border-dashed border-border w-full" />

            <ul className="flex flex-col gap-0.5">
              <li>
                <Link
                  className={navItemClassName}
                  to="/latest-updates"
                >
                  <FaRegNewspaper className="text-muted-foreground text-lg shrink-0" />
                  <span>{t('Latest updates')}</span>
                </Link>
              </li>
            </ul>

            <div className="border-t border-dashed border-border w-full" />
            <div className="flex flex-col gap-1">
              <Text className="px-2 text-2xs font-semibold uppercase text-muted-foreground">
                {t('Resources')}
              </Text>
              <ul className="flex flex-col gap-0.5">
                <li>
                  <Link
                    className={navItemClassName}
                    to="/getting-started"
                  >
                    <LuBookMarked className="text-muted-foreground text-lg shrink-0" />
                    <span>{t('Getting started')}</span>
                  </Link>
                </li>
                <li>
                  <Link
                    className={navItemClassName}
                    to="/frequently-asked-questions"
                  >
                    <IoIosChatbubbles className="text-muted-foreground text-lg shrink-0" />
                    <span>{t('Frequently asked questions')}</span>
                  </Link>
                </li>
                <li>
                  <span className="flex w-full items-center gap-2.5 px-2 py-2.5 text-sm font-medium text-foreground opacity-50">
                    <GrHelpBook className="text-muted-foreground text-lg shrink-0" />
                    <span>{t('Wiki (coming soon)')}</span>
                  </span>
                </li>
              </ul>
            </div>

            <div className="border-t border-dashed border-border w-full" />
            <div className="flex flex-col gap-2 px-2">
              <Text className="text-2xs font-semibold uppercase text-muted-foreground">
                {t('Edition')}
              </Text>
              <div className="flex flex-col items-start gap-2">
                <PocketsVersionBadge />
                <UpstreamAttributionLink
                  label={t('Forked from Pillage First! by Jure Rotar')}
                />
              </div>
            </div>
            <div className="flex flex-1" />
            <div className="border-t border-dashed border-border w-full" />
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to="/game-worlds/create"
                className={buttonVariants()}
              >
                {t('Create new world')}
              </Link>
              <Link
                to="/game-worlds"
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('Your game worlds')}
              </Link>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
};
