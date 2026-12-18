import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { LuX } from 'react-icons/lu';

export const Dialog = (props: ComponentProps<typeof DialogPrimitive.Root>) => (
  <DialogPrimitive.Root {...props} />
);

export const DialogTrigger = (
  props: ComponentProps<typeof DialogPrimitive.Trigger>,
) => (
  <DialogPrimitive.Trigger
    data-slot="dialog-trigger"
    {...props}
  />
);

export const DialogPortal = ({
  ...props
}: ComponentProps<typeof DialogPrimitive.Portal>) => {
  return (
    <DialogPrimitive.Portal
      data-slot="dialog-portal"
      {...props}
    />
  );
};

export const DialogClose = ({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Close>) => {
  const { t } = useTranslation();

  return (
    <DialogPrimitive.Close
      aria-label={t('Close')}
      data-slot="dialog-close"
      className={clsx(
        'inline-flex size-8 items-center justify-center rounded-md opacity-70 transition-[opacity,background-color] hover:bg-accent hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none',
        className,
      )}
      {...props}
    >
      <LuX className="size-4" />
    </DialogPrimitive.Close>
  );
};

export const DialogOverlay = ({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Backdrop>) => {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={clsx(
        'fixed inset-0 z-50 bg-black/50 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0',
        className,
      )}
      {...props}
    />
  );
};

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Popup> & {
  closeDisabled?: boolean;
  hideCloseButton?: boolean;
  overlayClassName?: string;
  position?: 'center' | 'top';
};

export const DialogContent = ({
  className,
  overlayClassName,
  children,
  closeDisabled = false,
  hideCloseButton = false,
  position = 'center',
  ...props
}: DialogContentProps) => {
  const { t } = useTranslation();

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={clsx(
          'bg-background fixed left-[50%] z-50 grid w-full max-w-[calc(100%-1rem)] max-h-[calc(100dvh-1rem)] overflow-y-auto translate-x-[-50%] gap-4 rounded-lg border p-4 shadow-lg transition-[opacity,transform] duration-150 data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95 sm:max-w-lg',
          position === 'top'
            ? 'top-4 sm:top-10'
            : 'top-[50%] translate-y-[-50%]',
          className,
        )}
        {...props}
      >
        {children}
        {!hideCloseButton && (
          <DialogPrimitive.Close
            disabled={closeDisabled}
            aria-label={t('Close')}
            className="ring-offset-background focus-visible:ring-ring absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-md opacity-70 transition-[opacity,background-color] hover:bg-accent hover:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <span className="sr-only">{t('Close')}</span>
            <LuX className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
};

export const DialogHeader = ({
  className,
  ...props
}: ComponentProps<'div'>) => {
  return (
    <div
      data-slot="dialog-header"
      className={clsx('flex flex-col gap-2 text-left', className)}
      {...props}
    />
  );
};

export const DialogFooter = ({
  className,
  ...props
}: ComponentProps<'div'>) => {
  return (
    <div
      data-slot="dialog-footer"
      className={clsx('flex gap-2 flex-row justify-end', className)}
      {...props}
    />
  );
};

export const DialogTitle = ({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) => {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={clsx('text-lg leading-none font-semibold', className)}
      {...props}
    />
  );
};

export const DialogDescription = ({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) => {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={clsx('text-muted-foreground text-sm', className)}
      {...props}
    />
  );
};
