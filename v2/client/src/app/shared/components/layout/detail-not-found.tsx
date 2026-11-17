import { Link } from 'react-router-dom';

import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Button } from '@/app/shared/components/ui/button';

type DetailNotFoundProps = {
  /** Singular, capitalised: "Device". Used for the page title. */
  entity: string;
  /** The list page to return to. */
  back: { to: string; label: string };
  onRetry: () => void;
};

/** A detail page whose record could not be loaded or no longer exists. */
export function DetailNotFound({ entity, back, onRetry }: DetailNotFoundProps) {
  return (
    <PageContainer>
      <PageHeader title={entity} back={{ to: back.to, label: back.label }} />
      <ErrorPanel
        title={`${entity} not found`}
        message={`This ${entity.toLowerCase()} could not be loaded. It may have been deleted or moved.`}
        onRetry={onRetry}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={back.to}>Back to all {back.label.toLowerCase()}</Link>
          </Button>
        }
      />
    </PageContainer>
  );
}
