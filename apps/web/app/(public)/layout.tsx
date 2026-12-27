import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/grenze/latin-500.css';
import '@fontsource/grenze/latin-600.css';
import { MDXProvider } from '@mdx-js/react';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import {
  Links,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from 'react-router';
import type { Route } from '@react-router/types/app/(public)/+types/layout';
import { closeAllApiWorkers } from 'app/(game)/providers/utils/api-worker-manager';
import { DesktopNavigation } from 'app/(public)/components/desktop-navigation';
import { Footer } from 'app/(public)/components/footer';
import { MobileNavigation } from 'app/(public)/components/mobile-navigation';
import { HeadLinks } from 'app/components/head-links';
import { Text } from 'app/components/text';
import { ThemedDocument } from 'app/components/themed-document';
import { Tooltip } from 'app/components/tooltip';
import { Toaster } from 'app/components/ui/toaster';
import { CookieProvider } from 'app/providers/cookie-provider';

const mdxComponents: ComponentProps<typeof MDXProvider>['components'] = {
  h1: (props) => (
    <Text
      {...props}
      as="h1"
      className="text-3xl font-medium leading-tight lg:text-5xl"
    />
  ),
  h2: (props) => (
    <Text
      {...props}
      as="h2"
    />
  ),
  h3: (props) => (
    <Text
      {...props}
      as="h3"
    />
  ),
  h4: (props) => (
    <Text
      {...props}
      className="text-gray-400 font-medium text-sm"
      as="h4"
    />
  ),
  h5: (props) => (
    <Text
      {...props}
      as="h5"
    />
  ),
  h6: (props) => (
    <Text
      {...props}
      as="h6"
    />
  ),
  p: (props) => <Text {...props} />,
  ul: (props) => (
    <ul
      {...props}
      className="list-disc ml-4 flex flex-col gap-1 my-2"
    />
  ),
  ol: (props) => (
    <ol
      {...props}
      className="list-decimal ml-6 flex flex-col gap-2"
    />
  ),
  li: (props) => (
    <li
      {...props}
      className="text-foreground"
    />
  ),
};

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  closeAllApiWorkers,
];

// These pages bring their own header and footer, and always use the valley look.
const valleyPages = new Set([
  '/',
  '/game-worlds',
  '/game-worlds/create',
  '/getting-started',
  '/frequently-asked-questions',
]);

const LayoutContent = () => {
  const { pathname } = useLocation();
  const isValleyPage = valleyPages.has(pathname.replace(/(?<=.)\/+$/u, ''));

  return (
    <ThemedDocument
      lang="en-US"
      head={
        <>
          <HeadLinks />
          <Links />
        </>
      }
      bodyClassName={clsx(
        'bg-background px-safe text-foreground transition-colors',
        isValleyPage && 'dark valley',
      )}
    >
      {!isValleyPage && (
        <>
          <DesktopNavigation />
          <MobileNavigation />
        </>
      )}
      <Tooltip
        id="public-tooltip"
        className="text-xs!"
      />
      <MDXProvider components={mdxComponents}>
        <Outlet />
      </MDXProvider>
      {!isValleyPage && <Footer />}
      <Toaster position="bottom-right" />
      <ScrollRestoration />
      <Scripts />
    </ThemedDocument>
  );
};

export const Layout = () => {
  return (
    <CookieProvider>
      <LayoutContent />
    </CookieProvider>
  );
};

export default Layout;
