import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';

/** Organisation-wide dashboards. */
export function DashboardsListPage() {
  return (
    <DashboardSection
      target={{ scope: 'organisation' }}
      variant="page"
      title="Dashboards"
      description="Live views of your machines and readings."
    />
  );
}
