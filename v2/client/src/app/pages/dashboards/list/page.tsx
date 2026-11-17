import { DashboardBody } from '@/app/pages/dashboards/shared/components/workspace/dashboard-body';
import { DashboardHeading } from '@/app/pages/dashboards/shared/components/workspace/dashboard-heading';
import { DashboardWorkspaceProvider } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import { PageContainer } from '@/app/shared/components/layout/page-container';

/** Organisation-wide dashboards. */
export function DashboardsListPage() {
  return (
    <DashboardWorkspaceProvider target={{ scope: 'organisation' }}>
      <DashboardsListContent />
    </DashboardWorkspaceProvider>
  );
}

function DashboardsListContent() {
  const { fullscreen } = useDashboardWorkspace();

  return (
    <PageContainer
      ref={fullscreen?.target}
      className="[&:fullscreen]:bg-background [&:fullscreen]:overflow-y-auto [&:fullscreen]:pt-6"
    >
      <DashboardHeading
        variant="page"
        title="Dashboards"
        description="Live views of your devices and readings."
      />
      <DashboardBody />
    </PageContainer>
  );
}
