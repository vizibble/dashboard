import { dashboardScope, sourcesScope } from '@vizibble/shared/analytics';
import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useSaveWidget } from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import { useDiscoverMetrics } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import {
  aggregationOptions,
  defaultMetric,
  isRuleType,
} from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import {
  emptyWidgetInput,
  initialSourceMode,
  validateWidgetData,
  widgetToInput,
  withSuggestedMetric,
  withWidgetType,
  type SourceMode,
} from '@/app/pages/dashboards/shared/lib/widget-input';
import { previewResult } from '@/app/pages/dashboards/shared/lib/widget-preview';
import type {
  DashboardDetail,
  TimeRange,
  Widget,
  WidgetInput,
  WidgetType,
} from '@/app/pages/dashboards/shared/types';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

type UseWidgetEditorOptions = {
  dashboard: DashboardDetail;
  /** The widget being edited, or null when adding one. */
  editing: Widget | null;
  onClose: () => void;
};

/** State, defaults, preview and submit of the single-screen widget editor. */
export function useWidgetEditor({ dashboard, editing, onClose }: UseWidgetEditorOptions) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: save, isPending: isSaving } = useSaveWidget(organisation.id, dashboard.id);

  // A widget follows the dashboard's time filter unless its own period is chosen.
  const [draft, setDraft] = useState<WidgetInput>(() =>
    editing ? widgetToInput(editing) : emptyWidgetInput('line'),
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
    // Rule widgets read the template's running rule; the API still wants a valid reading.
    if (isRuleType(draft.type)) {
      const first = metrics[0];

      return first && !metrics.some((item) => item.key === draft.metric_key)
        ? { ...draft, metric_key: first.key }
        : draft;
    }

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
  const preview = previewResult(values, metric);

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

  // Interval stays automatic so it suits whatever period ends up applying.
  const changeTimeRange = (range: TimeRange | null) =>
    update((current) => ({ ...current, time_range: range, bucket_size: 'auto' }));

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
