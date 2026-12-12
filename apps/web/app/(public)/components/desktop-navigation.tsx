import { clsx } from 'clsx';
import { type PropsWithChildren, type ReactNode, use } from 'react';
import { useTranslation } from 'react-i18next';
import { BiWorld } from 'react-icons/bi';
import { CiImport } from 'react-icons/ci';
import { FaChevronDown } from 'react-icons/fa';
import { GrHelpBook } from 'react-icons/gr';
import { IoIosChatbubbles } from 'react-icons/io';
import { IoCreate } from 'react-icons/io5';
import { LuBookMarked, LuMoon, LuSun } from 'react-icons/lu';
import { Link, type LinkProps, useLocation } from 'react-router';
import { PocketsVersionBadge } from 'app/components/pockets-brand';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { CookieContext } from 'app/providers/cookie-context';
import { setCookie, UI_COLOR_SCHEME_COOKIE_NAME } from 'app/utils/device';

type DropdownLinkContentProps = {
  label: string;
  description: string;
  icon: ReactNode;
};

const DropdownLinkContent = ({
  label,
  description,
  icon,
}: DropdownLinkContentProps) => {
  return (
    <>
      <span className="mt-0.5 text-lg text-muted-foreground">{icon}</span>
      <span className="flex flex-col">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground mt-0.5">
          {description}
        </span>
      </span>
    </>
  );
};

type NavMenuProps = {
  label: string;
};

const NavMenu = ({ label, children }: PropsWithChildren<NavMenuProps>) => {
  return (
    <Popover>
      <PopoverTrigger
        className="group inline-flex items-center gap-1 rounded-sm text-sm font-medium text-foreground/80 hover:text-foreground py-4 px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {label}
        <FaChevronDown
          aria-hidden="true"
          className="size-3 mt-0.5 transition-transform group-data-popup-open:rotate-180"
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        className="w-64 rounded-lg border border-border bg-card py-2 px-0 shadow-xl"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
};

const NavLink = (props: PropsWithChildren<LinkProps>) => {
  return (
    <Link
      className="rounded-sm text-sm font-medium text-foreground/80 hover:text-foreground py-4 px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      {...props}
    />
  );
};

const dropdownItemClassName =
  'flex w-full items-start gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none transition-colors';

const DesktopNavigationContent = () => {
  const { t } = useTranslation('public');
  const { uiColorScheme } = use(CookieContext);
  const nextColorScheme = uiColorScheme === 'dark' ? 'light' : 'dark';
  const themeToggleLabel =
    uiColorScheme === 'dark'
      ? t('Switch to light mode')
      : t('Switch to dark mode');

  return (
    <nav className="hidden lg:flex max-w-7xl mx-auto px-4 w-[calc(100%-1rem)] bg-card justify-between my-4 mb-6 border border-border rounded-md shadow-xl z-20 transition-colors">
      <div className="flex items-center justify-between w-full">
        <div className="flex items-center gap-8">
          <Link to="/">
            <img
              alt={t('Pillage First! logo')}
              width="200"
              height="30"
              src="/pillage-first-logo-horizontal.svg"
            />
          </Link>

          <div className="flex items-center gap-6">
            <NavMenu label={t('Game')}>
              <PopoverClose
                nativeButton={false}
                render={
                  <Link
                    to="/game-worlds/create"
                    className={dropdownItemClassName}
                  >
                    <DropdownLinkContent
                      label={t('Create a new game world')}
                      description={t('Create and configure a new world')}
                      icon={<IoCreate />}
                    />
                  </Link>
                }
              />
              <PopoverClose
                nativeButton={false}
                render={
                  <Link
                    to="/game-worlds"
                    className={dropdownItemClassName}
                  >
                    <DropdownLinkContent
                      label={t('Your game worlds')}
                      description={t('Manage your existing game worlds')}
                      icon={<BiWorld />}
                    />
                  </Link>
                }
              />
              <PopoverClose
                nativeButton={false}
                render={
                  <Link
                    to="/game-worlds/import"
                    className={dropdownItemClassName}
                  >
                    <DropdownLinkContent
                      label={t('Import game world')}
                      description={t('Import existing game world')}
                      icon={<CiImport />}
                    />
                  </Link>
                }
              />
            </NavMenu>

            <NavMenu label={t('Resources')}>
              <PopoverClose
                nativeButton={false}
                render={
                  <Link
                    to="/getting-started"
                    className={dropdownItemClassName}
                  >
                    <DropdownLinkContent
                      label={t('Getting started')}
                      description={t('Learn how to play your first world')}
                      icon={<LuBookMarked />}
                    />
                  </Link>
                }
              />
              <PopoverClose
                nativeButton={false}
                render={
                  <Link
                    to="/frequently-asked-questions"
                    className={dropdownItemClassName}
                  >
                    <DropdownLinkContent
                      label={t('Frequently asked questions')}
                      description={t('Answers to common questions')}
                      icon={<IoIosChatbubbles />}
                    />
                  </Link>
                }
              />
              <div
                className={clsx(
                  dropdownItemClassName,
                  'cursor-default opacity-50',
                )}
              >
                <DropdownLinkContent
                  label={t('Wiki (coming soon)')}
                  description={t('Learn about the game')}
                  icon={<GrHelpBook />}
                />
              </div>
            </NavMenu>

            <NavLink to="/latest-updates">{t('Latest updates')}</NavLink>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <PocketsVersionBadge />
          <Button
            variant="outline"
            size="icon"
            aria-label={themeToggleLabel}
            title={themeToggleLabel}
            onClick={() => {
              void setCookie(UI_COLOR_SCHEME_COOKIE_NAME, nextColorScheme);
            }}
          >
            {uiColorScheme === 'dark' ? (
              <LuSun className="size-4" />
            ) : (
              <LuMoon className="size-4" />
            )}
          </Button>
          <Link
            to="/game-worlds/create"
            className={buttonVariants()}
          >
            {t('Create new world')}
          </Link>
        </div>
      </div>
    </nav>
  );
};

export const DesktopNavigation = () => {
  const { key } = useLocation();

  return <DesktopNavigationContent key={key} />;
};
