import { Skeleton } from '@/app/shared/components/ui/skeleton';

/** Shown while a page's code loads: a header and a panel, so the layout doesn't jump when it arrives. */
export function RouteFallback() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="mx-auto flex w-full flex-col gap-6 px-4 py-4 sm:px-6 lg:px-8"
    >
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}
