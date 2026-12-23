import { motion, useReducedMotion } from 'motion/react';
import type * as React from 'react';

import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';
import { transition } from '@/app/shared/utils/motion';

type EmptyStateProps = {
  title: string;
  description?: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  className?: string;
};

export function EmptyState({ title, description, action, secondaryAction, className }: EmptyStateProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
      animate={{ opacity: 1, y: 0, transition: transition.enter }}
      className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}
    >
      <h3 className="text-foreground text-base font-semibold tracking-tight">{title}</h3>

      {description && (
        <p className="text-muted-foreground mt-2 max-w-sm text-sm leading-relaxed text-balance">
          {description}
        </p>
      )}

      {(action || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </motion.div>
  );
}

export function EmptySearchResult({
  query,
  onClear,
  className,
}: {
  query?: string;
  onClear?: () => void;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
      animate={{ opacity: 1, y: 0, transition: transition.enter }}
      className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}
    >
      <h3 className="text-foreground max-w-full text-base font-semibold tracking-tight">
        {query ? (
          <>
            No results for <span className="text-foreground">&ldquo;{query}&rdquo;</span>
          </>
        ) : (
          'No matching results'
        )}
      </h3>

      <p className="text-muted-foreground mt-2 max-w-sm text-sm leading-relaxed text-balance">
        {query
          ? 'Try a different search term or check the spelling.'
          : 'Try adjusting your search or removing some filters.'}
      </p>

      {onClear && (
        <Button size="sm" onClick={onClear} className="mt-5">
          {query ? 'Clear search' : 'Clear filters'}
        </Button>
      )}
    </motion.div>
  );
}
