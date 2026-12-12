import { clsx } from 'clsx';
import { type ReactNode, useState } from 'react';

type GameErrorContentVariant = 'error' | 'info' | 'warning';

const bannerVariantClasses: Record<GameErrorContentVariant, string> = {
  error:
    'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
  info: 'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200',
  warning:
    'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
};

const ErrorMessage = ({ message }: { message: ReactNode }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isClipped, setIsClipped] = useState(false);

  const updateMessageRef = (messageElement: HTMLParagraphElement | null) => {
    if (!messageElement) {
      return;
    }

    setIsClipped(messageElement.scrollHeight > messageElement.clientHeight);
  };

  return (
    <>
      <p
        ref={updateMessageRef}
        className={clsx(
          'mt-1 whitespace-pre-wrap text-current',
          !isExpanded && 'line-clamp-2',
        )}
      >
        {message}
      </p>
      {isClipped && !isExpanded && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="mt-1 text-sm font-medium text-current underline"
        >
          see more
        </button>
      )}
    </>
  );
};

type GameErrorContentProps = {
  title: ReactNode;
  message: ReactNode;
  description?: ReactNode;
  steps: ReactNode;
  actions: ReactNode;
  technicalDetails?: ReactNode;
  variant?: GameErrorContentVariant;
};

export const GameErrorContent = ({
  title,
  message,
  description,
  steps,
  actions,
  technicalDetails,
  variant = 'error',
}: GameErrorContentProps) => {
  return (
    <main className="container mx-auto max-w-2xl p-2 flex flex-col gap-4">
      <div
        role={variant === 'info' ? 'status' : 'alert'}
        aria-live={variant === 'info' ? 'polite' : 'assertive'}
        className={clsx('rounded-md border p-3', bannerVariantClasses[variant])}
      >
        <h1 className="text-lg font-medium">{title}</h1>
        <ErrorMessage message={message} />
      </div>

      {description}

      <p className="text-foreground font-medium">Try these steps:</p>
      <ul className="list-disc pl-6 space-y-1 text-foreground">{steps}</ul>

      <div className="flex flex-wrap gap-2">{actions}</div>

      {technicalDetails}
    </main>
  );
};
