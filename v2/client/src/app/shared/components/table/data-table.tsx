import { AnimatePresence, motion } from 'motion/react';
import type * as React from 'react';
import { useNavigate } from 'react-router-dom';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/shared/components/ui/table';
import { cn } from '@/app/shared/utils/cn';
import { transition } from '@/app/shared/utils/motion';

const MotionTableRow = motion.create(TableRow);

/** Above this, insert/remove fades are skipped: they stop reading as feedback and start costing frames. */
const ANIMATED_ROW_LIMIT = 100;

/** A table column: its header and how to render the cell for each row. */
export type DataTableColumn<T> = {
  id: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Applied to both header and cell, e.g. 'w-24 text-right'. */
  className?: string;
};

type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Optional link path generator for whole-row navigation on click */
  getRowHref?: (row: T) => string;
  className?: string;
};

/** Each row is its own rounded card on the panel, under a quiet header. */
const ROW_CARD =
  'border-0 hover:bg-transparent [&>td]:bg-card/80 [&>td]:transition-colors [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl';

/** Column-driven table on top of shadcn <Table>. */
export function DataTable<T>({ columns, rows, getRowId, getRowHref, className }: DataTableProps<T>) {
  const navigate = useNavigate();

  const animateRows = rows.length <= ANIMATED_ROW_LIMIT;

  const handleRowClick = (event: React.MouseEvent, row: T) => {
    if (!getRowHref) {
      return;
    }

    // Do not intercept clicks if target is an interactive element (button, link, input, menu item, etc.)
    const target = event.target as HTMLElement | null;

    if (target?.closest('a, button, [role="button"], [role="menuitem"], input, select, textarea')) {
      return;
    }

    const href = getRowHref(row);

    if (href) {
      void navigate(href);
    }
  };

  return (
    <Table className={cn('border-separate border-spacing-y-1.5 px-2 pb-1 sm:min-w-120', className)}>
      <TableHeader>
        <TableRow className="border-0 hover:bg-transparent">
          {columns.map((column) => (
            <TableHead
              key={column.id}
              className={cn('text-muted-foreground h-9 px-4 text-xs font-normal', column.className)}
            >
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {/* initial={false}: the first page of rows appears instantly; only later inserts/removals fade. */}
        <AnimatePresence initial={false}>
          {rows.map((row) => (
            <MotionTableRow
              key={getRowId(row)}
              initial={animateRows ? { opacity: 0 } : false}
              animate={{ opacity: 1, transition: transition.enter }}
              exit={animateRows ? { opacity: 0, transition: transition.exit } : undefined}
              onClick={getRowHref ? (event) => handleRowClick(event, row) : undefined}
              className={cn('group', ROW_CARD, getRowHref && 'hover:[&>td]:bg-card cursor-pointer')}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.id}
                  className={cn('px-4 py-3 max-sm:whitespace-normal', column.className)}
                >
                  {column.cell(row)}
                </TableCell>
              ))}
            </MotionTableRow>
          ))}
        </AnimatePresence>
      </TableBody>
    </Table>
  );
}
