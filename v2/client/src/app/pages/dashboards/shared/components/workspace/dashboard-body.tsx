import { WidgetGrid } from '@/app/pages/dashboards/shared/components/grid/widget-grid';
import { DashboardFilterBar } from '@/app/pages/dashboards/shared/components/workspace/dashboard-filter-bar';
import {
  DashboardSkeleton,
  DashboardsError,
  EmptyDashboard,
  NoDashboards,
} from '@/app/pages/dashboards/shared/components/workspace/dashboard-states';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';

/** Loading, error and empty states, then the time range and widget grid of the open dashboard. */
export function DashboardBody() {
  const { isLoading, isError, dashboard, filters, layout, canCreate, dialogs, addWidget } =
    useDashboardWorkspace();

  if (isLoading) {
    return <DashboardSkeleton />;
  }
  if (isError) {
    return <DashboardsError />;
  }
  if (!dashboard || !filters) {
    return <NoDashboards canCreate={canCreate} onCreate={dialogs.createDashboard} />;
  }

  // The time period only applies to widgets, so an empty dashboard has nothing to filter.
  if (layout.widgets.length === 0) {
    return <EmptyDashboard canEdit={dashboard.can_edit} onAddWidget={addWidget} />;
  }

  return (
    <>
      <DashboardFilterBar />
      <WidgetGrid />
    </>
  );
}
