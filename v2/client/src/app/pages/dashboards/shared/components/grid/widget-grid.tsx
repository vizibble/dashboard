import { PlusIcon } from '@phosphor-icons/react';

import { DashboardGrid } from '@/app/pages/dashboards/shared/components/grid/dashboard-grid';
import { WidgetCard } from '@/app/pages/dashboards/shared/components/grid/widget-card';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import { useDuplicateWidget } from '@/app/pages/dashboards/shared/hooks/use-duplicate-widget';
import type { Widget } from '@/app/pages/dashboards/shared/types';
import { Button } from '@/app/shared/components/ui/button';

/** The open dashboard's widgets on the grid, with edit-mode controls. */
export function WidgetGrid() {
  const { dashboard, layout, results, dialogs, addWidget: onAdd } = useDashboardWorkspace();

  const duplicate = useDuplicateWidget(dashboard?.id ?? '');

  const canEdit = dashboard?.can_edit ?? false;

  const { resultById, isFetching: isLoading, isError } = results;

  const onEdit = dialogs.editWidget;

  const onDuplicate = (widget: Widget) => void duplicate(widget);

  const onDelete = dialogs.removeWidget;

  return (
    <div className="space-y-3">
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
            onEdit={() => onEdit(widget)}
            onDuplicate={() => onDuplicate(widget)}
            onDelete={() => onDelete(widget)}
            onResize={(size) => layout.resize(widget.id, size)}
          />
        )}
      />
      {layout.editing && (
        <Button
          type="button"
          variant="outline"
          onClick={onAdd}
          className="text-muted-foreground hover:border-primary/60 h-20 w-full border-dashed"
        >
          <PlusIcon aria-hidden="true" />
          Add widget
        </Button>
      )}
    </div>
  );
}
