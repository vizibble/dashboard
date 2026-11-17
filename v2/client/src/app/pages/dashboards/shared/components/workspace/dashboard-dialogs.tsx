import {
  DeleteDashboardDialog,
  RemoveWidgetDialog,
} from '@/app/pages/dashboards/shared/components/dialogs/dashboard-confirm-dialogs';
import { DashboardDialog } from '@/app/pages/dashboards/shared/components/dialogs/dashboard-dialog';
import { ShareDashboardDialog } from '@/app/pages/dashboards/shared/components/dialogs/share-dashboard-dialog';
import { WidgetEditorDialog } from '@/app/pages/dashboards/shared/components/widget-editor/widget-editor-dialog';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';

/** Every dialog the dashboard workspace can open. */
export function DashboardDialogs() {
  const {
    target,
    dashboards,
    dashboard,
    filters,
    dialogs,
    openCreated: onCreated,
    clearSelection: onDeleted,
  } = useDashboardWorkspace();

  const isFirstDashboard = dashboards.length === 0;

  return (
    <>
      {dashboard && filters && (
        <WidgetEditorDialog
          dashboard={dashboard}
          filters={filters}
          target={dialogs.widgetTarget}
          onClose={dialogs.closeWidget}
        />
      )}
      <DashboardDialog
        target={target}
        dashboard={dialogs.dashboardTarget}
        isFirst={isFirstDashboard}
        onClose={dialogs.closeDashboard}
        onCreated={onCreated}
      />
      {dashboard && (
        <RemoveWidgetDialog
          dashboardId={dashboard.id}
          widget={dialogs.removingWidget}
          onClose={dialogs.closeRemoveWidget}
        />
      )}
      <DeleteDashboardDialog
        open={dialogs.removingDashboard}
        dashboard={dashboard}
        onClose={dialogs.closeDeleteDashboard}
        onDeleted={onDeleted}
      />
      <ShareDashboardDialog dashboard={dialogs.sharing} onClose={dialogs.closeShare} />
    </>
  );
}
