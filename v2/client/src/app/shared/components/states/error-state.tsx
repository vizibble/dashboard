import type * as React from 'react';

import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';
import { transition } from '@/app/shared/utils/motion';
import { ArrowClockwiseIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { motion, useReducedMotion } from 'motion/react';

export type ErrorStateProps = {
  title?: string;
  message?: string;
  /** Technical reference such as a request ID or error digest, shown in a small mono box. */
  details?: string;
  action?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  variant?: 'fullscreen' | 'inline' | 'card';
  className?: string;
};

export function ErrorState({
  title = 'Something went wrong',
  message = 'An unexpected error occurred. Please try again.',
  details,
  action,
  onRetry,
  retryLabel = 'Try again',
  isRetrying = false,
  variant = 'inline',
  className,
}: ErrorStateProps) {
  const reduceMotion = useReducedMotion();

  const isFullscreen = variant === 'fullscreen';

  const Heading = isFullscreen ? 'h1' : 'h3';

  const iconContainerSize = variant === 'fullscreen' ? 'size-14' : 'size-12';

  const iconSize = variant === 'fullscreen' ? 'size-7' : 'size-6';

  const icon = (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        'bg-(--status-critical-bg) text-(--status-critical)',
        iconContainerSize,
      )}
    >
      <WarningCircleIcon weight="duotone" className={iconSize} aria-hidden="true" />
    </div>
  );

  const retryButton = onRetry ? (
    <Button
      variant="outline"
      size="sm"
      onClick={onRetry}
      disabled={isRetrying}
      aria-busy={isRetrying}
      className="transition-interactive press gap-1.5"
    >
      <ArrowClockwiseIcon className={cn('size-3.5', isRetrying && 'animate-spin')} aria-hidden="true" />
      {isRetrying ? 'Retrying…' : retryLabel}
    </Button>
  ) : null;

  const hasActions = Boolean(action || retryButton);

  const text = (
    <div className="min-w-0 text-center">
      <Heading
        className={cn('text-foreground font-semibold tracking-tight', isFullscreen ? 'text-xl' : 'text-base')}
      >
        {title}
      </Heading>
      <p className="text-muted-foreground mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-balance">
        {message}
      </p>
      {details && (
        <code className="bg-muted text-muted-foreground mt-3 inline-block max-w-full rounded-md px-2 py-1 font-mono text-[11px] leading-4 break-all">
          {details}
        </code>
      )}
    </div>
  );

  const actions = hasActions ? (
    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
      {action}
      {retryButton}
    </div>
  ) : null;

  const content = (
    <motion.div
      role="alert"
      className={cn(
        'flex w-full flex-col items-center text-center',
        variant === 'card' && 'bg-card max-w-md rounded-xl border p-8 shadow-xs',
        isFullscreen && 'bg-card max-w-lg rounded-xl border p-10 shadow-xs',
        className,
      )}
      initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
      animate={{ opacity: 1, y: 0, transition: transition.enter }}
    >
      {icon}
      <div className="mt-4 w-full">{text}</div>
      {actions}
    </motion.div>
  );

  if (isFullscreen) {
    return (
      <main className="bg-background flex min-h-svh items-center justify-center px-5 py-10">{content}</main>
    );
  }

  return content;
}
