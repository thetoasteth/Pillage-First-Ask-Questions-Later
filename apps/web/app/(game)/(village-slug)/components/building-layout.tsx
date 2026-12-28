import { clsx } from 'clsx';
import {
  type PropsWithChildren,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

type BuildingLayoutProps = PropsWithChildren<{
  className?: string;
}>;

export const Section = ({ children, className }: BuildingLayoutProps) => {
  return (
    <div className={clsx('relative flex flex-col gap-4', className)}>
      {children}
    </div>
  );
};

export const SectionContent = ({
  children,
  className,
}: BuildingLayoutProps) => {
  return (
    <div className={clsx('flex flex-col gap-2 relative', className)}>
      {children}
    </div>
  );
};

type DragScrollState = {
  pointerId: number;
  startX: number;
  scrollLeft: number;
  didDrag: boolean;
};

const dragActivationDistance = 4;

const interactiveSelector = [
  'a',
  'button',
  'input',
  'label',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  '[contenteditable="true"]',
].join(',');

const isInteractiveElement = (
  target: EventTarget | null,
  container: HTMLElement,
) => {
  if (!(target instanceof Element)) {
    return false;
  }

  const interactiveElement = target.closest(interactiveSelector);

  return interactiveElement !== null && container.contains(interactiveElement);
};

export const OverflowContainer = ({ children }: PropsWithChildren) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<DragScrollState | null>(null);
  const shouldBlockClickRef = useRef<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [scrollState, setScrollState] = useState({
    canScroll: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    const updateScrollState = () => {
      const maxScrollLeft = container.scrollWidth - container.clientWidth;
      const canScroll = maxScrollLeft > 1;
      const canScrollLeft = canScroll && container.scrollLeft > 2;
      const canScrollRight =
        canScroll && container.scrollLeft < maxScrollLeft - 2;

      setScrollState((prev) =>
        prev.canScroll === canScroll &&
        prev.canScrollLeft === canScrollLeft &&
        prev.canScrollRight === canScrollRight
          ? prev
          : { canScroll, canScrollLeft, canScrollRight },
      );
    };

    updateScrollState();
    container.addEventListener('scroll', updateScrollState, { passive: true });

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        container.removeEventListener('scroll', updateScrollState);
      };
    }

    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(container);

    const firstChild = container.firstElementChild;
    if (firstChild) {
      resizeObserver.observe(firstChild);
    }

    return () => {
      container.removeEventListener('scroll', updateScrollState);
      resizeObserver.disconnect();
    };
  }, []);

  const stopDragging = (event: ReactPointerEvent<HTMLDivElement>) => {
    const dragState = dragStateRef.current;

    if (dragState === null || dragState.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    shouldBlockClickRef.current = dragState.didDrag;
    window.setTimeout(() => {
      shouldBlockClickRef.current = false;
    }, 100);
    dragStateRef.current = null;
    setIsDragging(false);
  };

  return (
    <div className="relative w-full max-w-full">
      <div
        ref={containerRef}
        className={clsx(
          'w-full max-w-full overflow-x-auto scrollbar-hidden rounded-lg',
          scrollState.canScroll && 'md:cursor-grab md:active:cursor-grabbing',
          isDragging && 'select-none',
        )}
        onClickCapture={(event) => {
          if (
            !event.currentTarget.contains(event.target as Node) ||
            !shouldBlockClickRef.current
          ) {
            return;
          }

          event.preventDefault();
          event.stopPropagation();
          shouldBlockClickRef.current = false;
        }}
        onPointerCancel={stopDragging}
        onPointerDown={(event) => {
          const container = containerRef.current;

          if (
            container === null ||
            !container.contains(event.target as Node) ||
            event.pointerType !== 'mouse' ||
            event.button !== 0 ||
            isInteractiveElement(event.target, event.currentTarget) ||
            container.scrollWidth <= container.clientWidth
          ) {
            return;
          }

          event.currentTarget.setPointerCapture(event.pointerId);
          dragStateRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            scrollLeft: container.scrollLeft,
            didDrag: false,
          };
        }}
        onPointerMove={(event) => {
          const container = containerRef.current;
          const dragState = dragStateRef.current;

          if (
            container === null ||
            dragState === null ||
            dragState.pointerId !== event.pointerId
          ) {
            return;
          }

          const deltaX = event.clientX - dragState.startX;

          if (Math.abs(deltaX) >= dragActivationDistance) {
            dragState.didDrag = true;
            setIsDragging(true);
          }

          if (dragState.didDrag) {
            event.preventDefault();
            container.scrollLeft = dragState.scrollLeft - deltaX;
          }
        }}
        onPointerUp={stopDragging}
        onLostPointerCapture={() => {
          dragStateRef.current = null;
          setIsDragging(false);
        }}
      >
        {children}
      </div>
      {scrollState.canScrollLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-linear-to-r from-card/90 to-transparent"
        />
      )}
      {scrollState.canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-linear-to-l from-card/90 to-transparent"
        />
      )}
    </div>
  );
};
