import type * as React from 'react';

import { cn } from '@/app/shared/utils/cn';

/**
 * ERPNext-style form/detail view: one bordered panel, split into <FormSection>s by dividers.
 */
export function FormView({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('surface divide-y overflow-hidden', className)}>{children}</div>;
}

const columnClasses = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
};

type FormSectionProps = {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  /** Field columns. Use 1 for tables or free content. */
  columns?: 1 | 2 | 3;
  children: React.ReactNode;
  className?: string;
};

export function FormSection({
  title,
  description,
  actions,
  columns = 2,
  children,
  className,
}: FormSectionProps) {
  return (
    <section className={cn('px-4 py-6 sm:px-6', className)}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && <h2 className="text-base font-semibold tracking-tight">{title}</h2>}
            {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn('grid gap-x-8 gap-y-4', columnClasses[columns])}>{children}</div>
    </section>
  );
}
