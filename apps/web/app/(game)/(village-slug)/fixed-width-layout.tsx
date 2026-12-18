import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate, useParams } from 'react-router';

export type MainScreenTarget = 'resources' | 'village' | 'map';

const LAST_MAIN_SCREEN_STORAGE_KEY = 'pillage-first:last-main-screen';
const MAX_BACKDROP_DRAG_DISTANCE_PX = 8;

const NON_BACKDROP_ANCESTOR_SELECTOR = [
  'header',
  'aside',
  'a',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[role="tooltip"]',
  '[data-slot="dialog-content"]',
  '[data-slot="dialog-overlay"]',
  '[data-slot="popover-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-radix-popper-content-wrapper]',
  '[data-sonner-toaster]',
  '#general-tooltip',
].join(', ');

const OPEN_OVERLAY_SELECTOR = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[data-slot="dialog-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[data-radix-popper-content-wrapper]',
  '[data-dismissible-hud-open="true"]',
].join(', ');

let lastMainScreenMemory: MainScreenTarget | null = null;

const isMainScreenTarget = (value: string | null): value is MainScreenTarget =>
  value === 'resources' || value === 'village' || value === 'map';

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

export const getLastMainScreen = (): MainScreenTarget | null => {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.sessionStorage.getItem(LAST_MAIN_SCREEN_STORAGE_KEY);
      if (isMainScreenTarget(saved)) {
        lastMainScreenMemory = saved;
        return saved;
      }
      return null;
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }
  return lastMainScreenMemory;
};

export const resolveFixedWidthReturnTarget = (
  pathname: string,
  lastMainScreen: MainScreenTarget | null = null,
): MainScreenTarget => {
  if (lastMainScreen !== null) {
    return lastMainScreen;
  }
  if (/\/resources\/[^/]+\/?$/u.test(pathname)) {
    return 'resources';
  }
  if (/\/village\/[^/]+\/?$/u.test(pathname)) {
    return 'village';
  }
  return 'village';
};

const isAnyOverlayOpen = (): boolean => {
  if (typeof document === 'undefined') {
    return false;
  }
  return Boolean(document.querySelector(OPEN_OVERLAY_SELECTOR));
};

const isOutsideCardBackdropTarget = (
  target: EventTarget | null,
  cardElement: HTMLElement | null,
): boolean => {
  if (!(target instanceof Element)) {
    return false;
  }
  if (cardElement?.contains(target)) {
    return false;
  }
  if (target.closest(NON_BACKDROP_ANCESTOR_SELECTOR)) {
    return false;
  }
  return true;
};

const FixedWidthLayout = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { serverSlug, villageSlug } = useParams();
  const cardRef = useRef<HTMLDivElement>(null);
  const pointerDownRef = useRef<{
    active: boolean;
    x: number;
    y: number;
  }>({ active: false, x: 0, y: 0 });

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (
        (event.pointerType === 'mouse' && event.button !== 0) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        !isOutsideCardBackdropTarget(event.target, cardRef.current) ||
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
    };

    const handleClick = (event: MouseEvent) => {
      const pointerDown = { ...pointerDownRef.current };
      pointerDownRef.current.active = false;

      if (
        !pointerDown.active ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        !isOutsideCardBackdropTarget(event.target, cardRef.current) ||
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
    };

    document.addEventListener('pointerdown', handlePointerDown, {
      capture: true,
    });
    document.addEventListener('click', handleClick);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, {
        capture: true,
      });
      document.removeEventListener('click', handleClick);
    };
  }, [navigate, pathname, serverSlug, villageSlug]);

  return (
    <div className="flex flex-1 flex-col pt-2 lg:pt-20 pb-safe-offset-40 lg:pb-4 px-safe lg:px-0">
      <main className="mx-auto w-full max-w-xl xl:max-w-3xl">
        <div
          ref={cardRef}
          className="flex flex-col gap-4 p-2.5 bg-card lg:rounded-xl lg:border lg:border-border lg:shadow-xs relative transition-colors"
        >
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default FixedWidthLayout;
