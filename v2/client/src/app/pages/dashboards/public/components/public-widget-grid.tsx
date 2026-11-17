import { DashboardGrid } from '@/app/pages/dashboards/shared/components/grid/dashboard-grid';
import { WidgetCard } from '@/app/pages/dashboards/shared/components/grid/widget-card';
import type { AnalyticsResult, Widget } from '@/app/pages/dashboards/shared/types';

type PublicWidgetGridProps = {
  widgets: Widget[];
  resultById: Map<string, AnalyticsResult>;
  isLoading: boolean;
  isError: boolean;
};

const noop = () => undefined;

/** The dashboard grid without edit mode: same cards and placement as for members. */
export function PublicWidgetGrid({ widgets, resultById, isLoading, isError }: PublicWidgetGridProps) {
  return (
    <DashboardGrid
      items={widgets}
      editable={false}
      renderItem={(widget) => (
        <WidgetCard
          widget={widget}
          result={resultById.get(widget.id)}
          isLoading={isLoading}
          isError={isError}
          editing={false}
          canEdit={false}
          onEdit={noop}
          onDuplicate={noop}
          onDelete={noop}
          onResize={noop}
        />
      )}
    />
  );
}
