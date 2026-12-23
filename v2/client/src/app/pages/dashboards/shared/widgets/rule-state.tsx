import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Loading, error, or the calm note that the template has no running rule yet. */
export function RuleState({ isPending, error }: { isPending: boolean; error: unknown }) {
  if (isPending) {
    return <Skeleton className="size-full" />;
  }

  return (
    <div className="text-muted-foreground flex h-full items-center justify-center p-4 text-center text-sm">
      {error ? getErrorMessage(error) : 'Set a running rule on the machine template to see this.'}
    </div>
  );
}
