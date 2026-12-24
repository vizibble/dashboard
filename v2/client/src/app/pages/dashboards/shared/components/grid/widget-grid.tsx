import { DashboardGrid } from '@/app/pages/dashboards/shared/components/grid/dashboard-grid';
import { WidgetCard } from '@/app/pages/dashboards/shared/components/grid/widget-card';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import { useDuplicateWidget } from '@/app/pages/dashboards/shared/hooks/use-duplicate-widget';

/** The open dashboard's widgets on the grid, with edit-mode controls. */
export function WidgetGrid() {
  const { dashboard, layout, results, dialogs } = useDashboardWorkspace();

  const duplicate = useDuplicateWidget(dashboard?.id ?? '');

  const canEdit = dashboard?.can_edit ?? false;

  const { resultById, isFetching: isLoading, isError } = results;

  return (
    <DashboardGrid
      items={layout.widgets}
      editable={layout.editing}
      onLayoutChange={layout.change}
      renderItem={(widget) => (
        <WidgetCard
          widget={widget}
          result={resultById.get(widget.id)}
          isLoading={isLoading}
          isError={isError}
          editing={layout.editing}
          canEdit={canEdit}
          onEdit={() => dialogs.editWidget(widget)}
          onDuplicate={() => void duplicate(widget)}
          onDelete={() => dialogs.removeWidget(widget)}
          onResize={(size) => layout.resize(widget.id, size)}
        />
      )}
    />
  );
}
