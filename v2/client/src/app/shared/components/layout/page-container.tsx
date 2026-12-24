import type * as React from 'react';

import { cn } from '@/app/shared/utils/cn';

interface PageContainerProps extends React.ComponentProps<'div'> {
  children: React.ReactNode;
  size?: 'narrow' | 'normal' | 'wide' | 'full';
}

const sizeClasses = {
  narrow: 'max-w-4xl',
  normal: 'max-w-6xl',
  wide: 'max-w-7xl',
  full: 'max-w-full',
};

/**
 * Standard page frame: <PageHeader> first (it sticks to the top), then the page body.
 * Owns the horizontal gutter and vertical rhythm, so pages add no outer padding of their own.
 */
export function PageContainer({ children, className, size = 'full', ...props }: PageContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full flex-col gap-6 px-4 pb-10 max-md:pb-[calc(var(--mobile-nav-height)+1.5rem)] sm:px-6 lg:px-8',
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
