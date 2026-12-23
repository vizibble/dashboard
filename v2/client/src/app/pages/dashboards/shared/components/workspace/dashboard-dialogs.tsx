import {
  DashboardCreateDialog,
  DashboardEditDialog,
  DeleteDashboardDialog,
  RemoveWidgetDialog,
} from '@/app/pages/dashboards/shared/components/dialogs/dashboard-action-dialogs';
import { ShareDashboardDialog } from '@/app/pages/dashboards/shared/components/dialogs/share-dashboard-dialog';
import { WidgetEditorDialog } from '@/app/pages/dashboards/shared/components/widget-editor/widget-editor-dialog';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';

/** Every dialog the dashboard workspace can open. */
export function DashboardDialogs() {
  const { target, dashboards, dashboard, filters, dialogs, openCreated, clearSelection } =
    useDashboardWorkspace();

  const isFirstDashboard = dashboards.length === 0;

  return (
    <>
      {dashboard && filters && (
        <WidgetEditorDialog
          dashboard={dashboard}
          target={dialogs.widgetTarget}
          onClose={dialogs.closeWidget}
        />
      )}
      <DashboardCreateDialog
        target={target}
        open={dialogs.dashboardTarget === 'new'}
        isFirst={isFirstDashboard}
        onClose={dialogs.closeDashboard}
        onCreated={openCreated}
      />
      <DashboardEditDialog
        target={target}
        dashboard={dialogs.dashboardTarget !== 'new' ? dialogs.dashboardTarget : null}
        onClose={dialogs.closeDashboard}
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
        onDeleted={clearSelection}
      />
      <ShareDashboardDialog dashboard={dialogs.sharing} onClose={dialogs.closeShare} />
    </>
  );
}
