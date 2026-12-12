import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { skipActiveAssetPreload } from 'app/utils/pocket-asset-preloader';
import {
  getPocketSyncState,
  subscribePocketSyncState,
} from 'app/utils/pocket-sync';

const SPLASH_DURATION_MS = 1200;
const MIN_CONTENT_FADE_DURATION_MS = 180;
const BACKDROP_FADE_DURATION_MS = 180;

type SplashPhase = 'loading' | 'fading' | 'hidden';

const GameStartupReadyContext = createContext<(() => void) | null>(null);

export const GameStartupContentReady = () => {
  const onReady = use(GameStartupReadyContext);

  useLayoutEffect(() => {
    onReady?.();
  }, [onReady]);

  return null;
};

const formatMegabytes = (bytes: number): string => {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(0)} MB` : `${mb.toFixed(1)} MB`;
};

const noopSubscribe = () => () => {};

type GameStartupSplashProps = PropsWithChildren<{
  serverSlug?: string;
}>;

export const GameStartupSplash = ({
  children,
  serverSlug,
}: GameStartupSplashProps) => {
  const [phase, setPhase] = useState<SplashPhase>('loading');
  const splashRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef<number>(0);

  const syncState = useSyncExternalStore(
    useCallback(
      (onChange) =>
        serverSlug
          ? subscribePocketSyncState(serverSlug, onChange)
          : noopSubscribe(),
      [serverSlug],
    ),
    () => (serverSlug ? getPocketSyncState(serverSlug) : null),
    () => null,
  );

  const startupProgress = syncState?.startupProgress;

  const onReady = useCallback(() => {
    setPhase((current) => (current === 'loading' ? 'fading' : current));
  }, []);

  useLayoutEffect(() => {
    startedAt.current = performance.now();
  }, []);

  useLayoutEffect(() => {
    const splash = splashRef.current;
    const content = contentRef.current;
    if (phase !== 'fading' || !splash || !content) {
      return;
    }

    const elapsed = performance.now() - startedAt.current;
    const contentFadeDuration = Math.max(
      MIN_CONTENT_FADE_DURATION_MS,
      SPLASH_DURATION_MS - elapsed - BACKDROP_FADE_DURATION_MS,
    );

    const fadeOut = [{ opacity: 1 }, { opacity: 0 }];
    const contentFade = content.animate(fadeOut, {
      duration: contentFadeDuration,
      easing: 'ease-out',
      fill: 'forwards',
    });
    const backdropFade = splash.animate(fadeOut, {
      delay: contentFadeDuration,
      duration: BACKDROP_FADE_DURATION_MS,
      easing: 'ease-out',
      fill: 'forwards',
    });

    backdropFade.onfinish = () => setPhase('hidden');

    return () => {
      contentFade.cancel();
      backdropFade.cancel();
    };
  }, [phase]);

  const hasDeterminateProgress =
    startupProgress !== undefined && startupProgress.percent !== null;

  const statsParts: string[] = [];
  if (
    startupProgress?.completedFiles !== undefined &&
    startupProgress?.totalFiles !== undefined
  ) {
    statsParts.push(
      `${startupProgress.completedFiles} / ${startupProgress.totalFiles} files`,
    );
  }
  if (
    startupProgress?.completedBytes !== undefined &&
    startupProgress?.totalBytes !== undefined &&
    startupProgress.totalBytes > 0
  ) {
    statsParts.push(
      `${formatMegabytes(startupProgress.completedBytes)} / ${formatMegabytes(startupProgress.totalBytes)}`,
    );
  }
  if (hasDeterminateProgress) {
    statsParts.push(`${startupProgress.percent}%`);
  }

  return (
    <GameStartupReadyContext value={onReady}>
      <div inert={phase !== 'hidden'}>{children}</div>
      {phase !== 'hidden' && (
        <div
          ref={splashRef}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,var(--color-amber-50),var(--background)_58%)] px-6 dark:bg-[radial-gradient(circle_at_center,var(--color-stone-900),var(--background)_58%)]"
          aria-hidden={phase === 'fading' || undefined}
        >
          <div
            ref={contentRef}
            className="w-full max-w-md"
            role="status"
            aria-live="polite"
          >
            <div className="animate-api-provider-splash flex flex-col items-center gap-6 text-center">
              <img
                src="/pillage-first-logo-horizontal.svg"
                alt="Pillage First! logo"
                className="animate-api-provider-splash-logo h-auto w-56 max-w-full sm:w-72"
              />
              <div className="animate-api-provider-splash-logo flex w-full max-w-72 flex-col gap-2.5 sm:max-w-xs">
                {startupProgress && (
                  <div className="text-sm font-medium text-foreground">
                    {startupProgress.label}
                  </div>
                )}
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  {hasDeterminateProgress ? (
                    <div
                      className="h-full rounded-full bg-linear-to-r from-yellow-500 via-amber-400 to-yellow-500 transition-[width] duration-150 ease-out"
                      style={{
                        width: `${Math.max(2, startupProgress.percent ?? 0)}%`,
                      }}
                    />
                  ) : (
                    <div className="animate-api-provider-splash-progress h-full w-1/2 rounded-full bg-linear-to-r from-yellow-500 via-amber-400 to-yellow-500" />
                  )}
                </div>
                {statsParts.length > 0 && (
                  <div className="text-xs font-mono tabular-nums text-muted-foreground">
                    {statsParts.join(' · ')}
                  </div>
                )}
                {startupProgress?.detail && (
                  <p className="text-xs text-muted-foreground">
                    {startupProgress.detail}
                  </p>
                )}
                {startupProgress?.canSkip && (
                  <button
                    type="button"
                    onClick={skipActiveAssetPreload}
                    className="mx-auto mt-1 text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
                  >
                    Skip for now
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </GameStartupReadyContext>
  );
};
