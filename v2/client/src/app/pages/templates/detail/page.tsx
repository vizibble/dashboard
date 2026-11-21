import { useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { TemplateDetails } from '@/app/pages/templates/detail/components/template-details';
import { TemplateDialogs } from '@/app/pages/templates/shared/components/template-dialogs';
import { useFetchTemplate } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { DetailNotFound } from '@/app/shared/components/layout/detail-not-found';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

const BACK = { to: '/templates', label: 'Templates' };

export function TemplateDetailPage() {
  const { organisation } = useOrganisationContext();

  const { templateId } = useParams();

  const { data: template, isPending, isError, refetch } = useFetchTemplate(organisation.id, templateId);

  if (isPending) {
    return (
      <PageContainer>
        <PageHeader title="Template" back={BACK} />
        <div className="bg-card space-y-6 rounded-lg border p-6">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
          <div className="space-y-2 pt-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (isError || !template) {
    return <DetailNotFound entity="Template" back={BACK} onRetry={() => void refetch()} />;
  }

  return (
    <PageContainer>
      <TemplateDetails template={template} />
      <DashboardSection target={{ scope: 'template', templateId: template.id }} title="Dashboard" />
      <TemplateDialogs />
    </PageContainer>
  );
}
