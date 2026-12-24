import { useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { TemplateDetails } from '@/app/pages/templates/detail/components/template-details';
import { TemplateDialogs } from '@/app/pages/templates/shared/components/template-dialogs';
import { useFetchTemplate } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { DetailNotFound, DetailSkeleton } from '@/app/shared/components/layout/detail-not-found';
import { PageContainer } from '@/app/shared/components/layout/page-container';

const BACK = { to: '/templates', label: 'Templates' };

export function TemplateDetailPage() {
  const { organisation } = useOrganisationContext();

  const { templateId } = useParams();

  const {
    data: template,
    isPending,
    isError,
    error,
    refetch,
  } = useFetchTemplate(organisation.id, templateId);

  if (isPending) {
    return <DetailSkeleton title="Template" back={BACK} />;
  }

  if (isError || !template) {
    return <DetailNotFound error={error} entity="Template" back={BACK} onRetry={() => void refetch()} />;
  }

  return (
    <PageContainer>
      <TemplateDetails template={template} />
      <DashboardSection target={{ scope: 'template', templateId: template.id }} title="Dashboard" />
      <TemplateDialogs />
    </PageContainer>
  );
}
