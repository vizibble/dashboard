import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useSaveWidget } from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import { widgetToInput } from '@/app/pages/dashboards/shared/lib/widget-input';
import type { Widget } from '@/app/pages/dashboards/shared/types';
import { toast, toastError } from '@/app/shared/hooks/use-toast';

/** Copies a widget with all its settings. The server places the copy below the existing widgets. */
export function useDuplicateWidget(dashboardId: string) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: save } = useSaveWidget(organisation.id, dashboardId);

  return async (widget: Widget) => {
    try {
      await save({ values: { ...widgetToInput(widget), title: `${widget.title} (copy)` } });
      toast({ variant: 'success', title: 'Widget duplicated' });
    } catch (cause: unknown) {
      toastError("Couldn't duplicate widget", cause);
    }
  };
}
