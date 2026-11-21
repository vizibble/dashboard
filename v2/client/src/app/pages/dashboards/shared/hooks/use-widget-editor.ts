import { dashboardScope, sourcesScope } from '@vizibble/shared/analytics';
import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useSaveWidget } from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import { useDiscoverMetrics } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { aggregationOptions, defaultMetric } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import {
  defaultBucketSize,
  emptyWidgetInput,
  initialSourceMode,
  validateWidgetData,
  widgetToInput,
  withDashboardPeriod,
  withSuggestedMetric,
  withWidgetType,
  type SourceMode,
} from '@/app/pages/dashboards/shared/lib/widget-input';
import { previewResult } from '@/app/pages/dashboards/shared/lib/widget-preview';
import type {
  DashboardDetail,
  DashboardFilters,
  TimeRange,
  Widget,
  WidgetInput,
  WidgetType,
} from '@/app/pages/dashboards/shared/types';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/error-message';

type UseWidgetEditorOptions = {
  dashboard: DashboardDetail;
  /** The dashboard's current period, which a widget starts with. */
  filters: DashboardFilters;
  /** The widget being edited, or null when adding one. */
  editing: Widget | null;
  onClose: () => void;
};

/** State, defaults, preview and submit of the single-screen widget editor. */
export function useWidgetEditor({ dashboard, filters, editing, onClose }: UseWidgetEditorOptions) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: save, isPending: isSaving } = useSaveWidget(organisation.id, dashboard.id);

  const [draft, setDraft] = useState<WidgetInput>(() =>
    withDashboardPeriod(editing ? widgetToInput(editing) : emptyWidgetInput('line'), filters),
  );

  // Until the user picks a chart type, it follows the chosen parameter.
  const [typeChosen, setTypeChosen] = useState(editing !== null);

  const [sourceMode, setSourceMode] = useState<SourceMode>(() => initialSourceMode(draft));

  const [error, setError] = useState<string | null>(null);

  const sources = useMemo(() => draft.sources ?? [], [draft.sources]);

  // Parameters are discovered on the widget's own sources, or the dashboard's scope.
  const scope = useMemo(() => {
    if (sources.length === 0) {
      return dashboardScope(dashboard);
    }

    return { ...sourcesScope(sources), include_child_locations: true };
  }, [dashboard, sources]);

  const { data: metrics = [], isPending: isMetricsPending } = useDiscoverMetrics(organisation.id, scope);

  // A new widget opens with a parameter, chart type and title already chosen, so it can be added at once.
  const values = useMemo(() => {
    const starting = defaultMetric(metrics);

    if (editing || draft.metric_key || !starting) {
      return draft;
    }

    return withSuggestedMetric(draft, starting, { metrics, keepType: false, resetSize: true });
  }, [draft, editing, metrics]);

  const metric = metrics.find((item) => item.key === values.metric_key);

  const aggregations = aggregationOptions(values.type, metric);

  const update = (change: (current: WidgetInput) => WidgetInput) => setDraft(change(values));

  const set = <K extends keyof WidgetInput>(key: K, value: WidgetInput[K]) =>
    update((current) => ({ ...current, [key]: value }));

  // The preview illustrates the chosen settings with sample readings; it never reads real ones.
  const preview = {
    result: previewResult(values, metric),
  };

  const chooseType = (type: WidgetType) => {
    setTypeChosen(true);
    update((current) => withWidgetType(current, type, metrics, editing === null));
  };

  const chooseMetric = (key: string) => {
    const next = metrics.find((item) => item.key === key);

    if (!next) {
      return;
    }
    update((current) =>
      withSuggestedMetric(current, next, { metrics, keepType: typeChosen, resetSize: editing === null }),
    );
  };

  const changeTimeRange = (range: TimeRange) =>
    update((current) => ({ ...current, time_range: range, bucket_size: defaultBucketSize(range) }));

  const chooseSourceMode = (mode: SourceMode) => {
    setSourceMode(mode);
    set('sources', []);
  };

  const changeTitle = (title: string) => {
    set('title', title);
    if (title.trim()) {
      setError(null);
    }
  };

  const submit = async () => {
    const problem =
      validateWidgetData(values, { aggregations, sourceMode }) ??
      (values.title.trim() ? null : 'Give the widget a title.');

    if (problem) {
      setError(problem);

      return;
    }
    try {
      await save({
        widgetId: editing?.id,
        values: {
          ...values,
          title: values.title.trim(),
          sources: sourceMode === 'dashboard' ? [] : sources,
        },
      });
      toast({
        variant: 'success',
        title: editing ? 'Widget updated' : 'Widget added',
      });
      onClose();
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "Couldn't save widget."));
    }
  };

  return {
    values,
    set,
    sources,
    sourceMode,
    error,
    isSaving,
    metrics,
    metric,
    isMetricsPending,
    aggregations,
    preview,
    chooseType,
    chooseMetric,
    chooseSourceMode,
    changeTimeRange,
    changeTitle,
    submit,
  };
}

/** State and actions of the widget editor dialog. */
export type WidgetEditor = ReturnType<typeof useWidgetEditor>;
