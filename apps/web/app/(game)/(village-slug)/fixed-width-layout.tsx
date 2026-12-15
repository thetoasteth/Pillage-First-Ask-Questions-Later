import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useRef,
} from 'react';
import { Outlet, useLocation, useNavigate, useParams } from 'react-router';

export type MainScreenTarget = 'resources' | 'village';

const LAST_MAIN_SCREEN_STORAGE_KEY = 'pillage-first:last-main-screen';
const MAX_BACKDROP_DRAG_DISTANCE_PX = 8;

let lastMainScreenMemory: MainScreenTarget = 'village';

export const recordLastMainScreen = (target: MainScreenTarget): void => {
  lastMainScreenMemory = target;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(LAST_MAIN_SCREEN_STORAGE_KEY, target);
  } catch {
    // Ignore storage access errors in restricted environments
  }
};

export const getLastMainScreen = (): MainScreenTarget => {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.sessionStorage.getItem(LAST_MAIN_SCREEN_STORAGE_KEY);
      if (saved === 'resources' || saved === 'village') {
        lastMainScreenMemory = saved;
        return saved;
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }
  return lastMainScreenMemory;
};

export const resolveFixedWidthReturnTarget = (
  pathname: string,
  fallback: MainScreenTarget = 'village',
): MainScreenTarget => {
  if (/\/resources\/[^/]+\/?$/u.test(pathname)) {
    return 'resources';
  }
  if (/\/village\/[^/]+\/?$/u.test(pathname)) {
    return 'village';
  }
  return fallback;
};

const isAnyOverlayOpen = (): boolean => {
  if (typeof document === 'undefined') {
    return false;
  }
  return Boolean(
    document.querySelector(
      '[role="dialog"], [data-slot="dialog-content"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]',
    ),
  );
};

const FixedWidthLayout = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { serverSlug, villageSlug } = useParams();
  const backdropRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const pointerDownRef = useRef<{
    active: boolean;
    x: number;
    y: number;
  }>({ active: false, x: 0, y: 0 });

  const isBackdropTarget = useCallback(
    (target: EventTarget | null): boolean =>
      target !== null &&
      (target === backdropRef.current || target === mainRef.current),
    [],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (
        (event.pointerType === 'mouse' && event.button !== 0) ||
        !isBackdropTarget(event.target) ||
        isAnyOverlayOpen()
      ) {
        pointerDownRef.current.active = false;
        return;
      }

      pointerDownRef.current = {
        active: true,
        x: event.clientX,
        y: event.clientY,
      };
    },
    [isBackdropTarget],
  );

  const handleBackdropClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const pointerDown = pointerDownRef.current;
      pointerDownRef.current.active = false;

      if (
        !pointerDown.active ||
        event.defaultPrevented ||
        !isBackdropTarget(event.target) ||
        isAnyOverlayOpen()
      ) {
        return;
      }

      const movedDistance = Math.hypot(
        event.clientX - pointerDown.x,
        event.clientY - pointerDown.y,
      );
      if (movedDistance > MAX_BACKDROP_DRAG_DISTANCE_PX) {
        return;
      }

      if (typeof window !== 'undefined') {
        const selectionText = window.getSelection()?.toString().trim();
        if (selectionText) {
          return;
        }
      }

      const target = resolveFixedWidthReturnTarget(
        pathname,
        getLastMainScreen(),
      );
      if (serverSlug && villageSlug) {
        void navigate(`/game/${serverSlug}/${villageSlug}/${target}`);
      } else {
        void navigate(`../${target}`);
      }
    },
    [isBackdropTarget, navigate, pathname, serverSlug, villageSlug],
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop click returns to Village/Resources without stealing focus from card content
    // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard users navigate back via browser/header shortcuts
    <div
      ref={backdropRef}
      onPointerDown={handlePointerDown}
      onClick={handleBackdropClick}
      className="flex flex-1 flex-col pt-2 lg:pt-20 pb-safe-offset-40 lg:pb-4 px-safe lg:px-0"
    >
      <main
        ref={mainRef}
        className="mx-auto w-full max-w-xl xl:max-w-3xl"
      >
        <div className="flex flex-col gap-4 p-2.5 bg-card lg:rounded-xl lg:border lg:border-border lg:shadow-xs relative transition-colors">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default FixedWidthLayout;
