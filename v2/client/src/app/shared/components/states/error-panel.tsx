import { ErrorState, type ErrorStateProps } from '@/app/shared/components/states/error-state';
import { cn } from '@/app/shared/utils/cn';

/** An error message in a bordered panel, for a section or page whose content failed to load. */
export function ErrorPanel({
  className,
  ...props
}: Omit<ErrorStateProps, 'variant'> & { className?: string }) {
  return (
    <div className={cn('bg-card flex min-h-60 items-center justify-center rounded-lg border p-8', className)}>
      <ErrorState variant="inline" {...props} />
    </div>
  );
}
