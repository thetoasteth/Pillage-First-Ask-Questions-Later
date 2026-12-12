import { clsx } from 'clsx';
import type {
  HTMLAttributes,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';

const hasTextAlignmentClass = (className?: string) =>
  className !== undefined &&
  /\b(?:[a-z0-9-]+:)?text-(?:left|right|center|start|end)\b/.test(className);

const hasBorderNoneClass = (className?: string) =>
  className !== undefined && /\bborder-0\b/.test(className);

type TableProps = TableHTMLAttributes<HTMLTableElement>;

export const Table = ({ className, ...props }: TableProps) => (
  <table
    className={clsx(
      'w-full table-auto border-separate border-spacing-0 overflow-hidden rounded-lg bg-card text-sm',
      !hasBorderNoneClass(className) && 'border border-border',
      className,
    )}
    {...props}
  />
);

type TableHeaderProps = HTMLAttributes<HTMLTableSectionElement> & {
  sticky?: boolean;
};

export const TableHeader = ({
  className,
  sticky,
  ...props
}: TableHeaderProps) => (
  <thead
    className={clsx(
      'bg-muted/50 text-xs font-medium text-muted-foreground',
      '[&_th]:border-b [&_th]:border-border [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground',
      '[&_th_p]:text-xs [&_th_p]:font-medium [&_th_p]:text-muted-foreground [&_th_p]:leading-4',
      '[&_tr:hover]:bg-transparent',
      sticky && 'sticky top-0 z-10',
      className,
    )}
    {...props}
  />
);

type TableBodyProps = HTMLAttributes<HTMLTableSectionElement>;

export const TableBody = ({ className, ...props }: TableBodyProps) => (
  <tbody
    className={clsx(
      '[&_tr:not(:last-child)>td]:border-b [&_tr:not(:last-child)>td]:border-border',
      '[&_tr:not(:last-child)>th]:border-b [&_tr:not(:last-child)>th]:border-border',
      className,
    )}
    {...props}
  />
);

type TableRowProps = HTMLAttributes<HTMLTableRowElement>;

export const TableRow = ({ className, ...props }: TableRowProps) => (
  <tr
    className={clsx('transition-colors hover:bg-muted/40', className)}
    {...props}
  />
);

type TableCellProps = TdHTMLAttributes<HTMLTableCellElement>;

export const TableCell = ({ className, ...props }: TableCellProps) => (
  <td
    className={clsx(
      'px-2.5 py-2 align-middle tabular-nums [&_p]:text-sm [&_p]:leading-snug',
      !hasTextAlignmentClass(className) && 'text-center',
      className,
    )}
    {...props}
  />
);

type TableHeaderCellProps = ThHTMLAttributes<HTMLTableCellElement>;

export const TableHeaderCell = ({
  className,
  ...props
}: TableHeaderCellProps) => (
  <th
    className={clsx(
      'px-2.5 py-2 font-medium align-middle tabular-nums [&_p]:text-sm [&_p]:font-medium [&_p]:leading-snug',
      !hasTextAlignmentClass(className) && 'text-center',
      className,
    )}
    {...props}
  />
);
