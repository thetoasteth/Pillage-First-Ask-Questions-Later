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
  const [canScroll, setCanScroll] = useState<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    const updateCanScroll = () => {
      setCanScroll(container.scrollWidth > container.clientWidth + 1);
    };

    updateCanScroll();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const resizeObserver = new ResizeObserver(updateCanScroll);
    resizeObserver.observe(container);

    const firstChild = container.firstElementChild;
    if (firstChild) {
      resizeObserver.observe(firstChild);
    }

    return () => {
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
    <div
      ref={containerRef}
      className={clsx(
        'w-full max-w-full overflow-x-auto scrollbar-hidden rounded-lg',
        canScroll && 'md:cursor-grab md:active:cursor-grabbing',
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
  );
};
