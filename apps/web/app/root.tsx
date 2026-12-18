import {
  isRouteErrorResponse,
  Links,
  Outlet,
  Scripts,
  useRouteError,
} from 'react-router';
import { HeadLinks } from 'app/components/head-links';
import { ThemedDocument } from 'app/components/themed-document';
import { useAppUpdate } from 'app/hooks/use-app-update';
import { initFaro } from 'app/instrumentation/faro';
import { StateProvider } from 'app/providers/state-provider';
import './localization/i18n';
import './styles/app.css';
import type { Route } from '@react-router/types/app/+types/root';
import { clientSessionMiddleware } from 'app/middleware/client-session-middleware';

await initFaro();

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  clientSessionMiddleware,
];

export const HydrateFallback = () => (
  <ThemedDocument
    lang="en"
    head={
      <>
        <meta
          name="viewport"
          content="width=device-width,initial-scale=1,viewport-fit=cover"
        />
        <title>Loading...</title>
      </>
    }
  >
    <Scripts />
  </ThemedDocument>
);

export const ErrorBoundary = () => {
  const error = useRouteError();

  let title = 'Something went wrong';
  let detail: string | null = null;

  if (isRouteErrorResponse(error)) {
    title = `${error.status} ${error.statusText}`.trim() || title;
    detail = typeof error.data === 'string' ? error.data : null;
  } else if (error instanceof Error) {
    title = error.name || title;
    detail = error.message || null;
  } else if (typeof error === 'string') {
    detail = error;
  }

  return (
    <ThemedDocument
      lang="en"
      head={
        <>
          <meta
            name="viewport"
            content="width=device-width,initial-scale=1,viewport-fit=cover"
          />
          <title>Error | Pillage First!</title>
          <HeadLinks />
          <Links />
        </>
      }
      bodyClassName="bg-background text-foreground"
    >
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6 py-12">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">
          The page could not finish loading. Try reloading or returning to your
          game worlds.
        </p>
        {detail && (
          <pre className="overflow-x-auto rounded-md border border-border bg-muted p-3 text-xs">
            {detail}
          </pre>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Reload
          </button>
          <a
            href="/game-worlds"
            className="inline-flex h-9 items-center justify-center rounded-md border border-border px-4 text-sm font-medium"
          >
            Your game worlds
          </a>
        </div>
      </main>
      <Scripts />
    </ThemedDocument>
  );
};

const AppContent = () => {
  useAppUpdate();

  return <Outlet />;
};

const App = () => {
  return (
    <StateProvider>
      <AppContent />
    </StateProvider>
  );
};

export default App;
