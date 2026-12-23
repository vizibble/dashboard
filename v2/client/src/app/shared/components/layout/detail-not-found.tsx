import { Link } from 'react-router-dom';

import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Button } from '@/app/shared/components/ui/button';
import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { ApiClientError } from '@/app/shared/utils/api/api-request';

type DetailNotFoundProps = {
  /** Singular, capitalised: "Device". Used for the page title. */
  entity: string;
  /** The list page to return to. */
  back: { to: string; label: string };
  onRetry: () => void;
  /** The failed request. A 404 (or a bad id) means the record is gone; anything else is a failed load. */
  error?: unknown;
};

/** A detail page whose record could not be loaded or no longer exists. */
export function DetailNotFound({ entity, back, onRetry, error }: DetailNotFoundProps) {
  const status = error instanceof ApiClientError ? error.status : undefined;

  const gone = status === 404 || status === 400;

  return (
    <PageContainer>
      <PageHeader title={entity} back={{ to: back.to, label: back.label }} />
      <ErrorPanel
        title={
          gone || error === undefined ? `${entity} not found` : `Couldn't load this ${entity.toLowerCase()}`
        }
        message={
          gone || error === undefined
            ? `It may have been deleted or moved.`
            : 'Check your connection and try again.'
        }
        onRetry={gone ? undefined : onRetry}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={back.to}>Back to all {back.label.toLowerCase()}</Link>
          </Button>
        }
      />
    </PageContainer>
  );
}

/** Placeholder while a detail page loads. */
export function DetailSkeleton({ title, back }: { title: string; back: { to: string; label: string } }) {
  return (
    <PageContainer>
      <PageHeader title={title} back={back} />
      <div className="surface space-y-6 p-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
        <Skeleton className="h-32 w-full" />
      </div>
    </PageContainer>
  );
}
