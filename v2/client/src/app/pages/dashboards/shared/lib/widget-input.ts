import {
  aggregationsByDataType,
  aggregationsByWidget,
  dataTypesByWidget,
  type Aggregation,
} from '@vizibble/shared/dashboards';

import { isNumericMetric, suggestWidgetType } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type {
  BucketSize,
  DashboardFilters,
  DiscoveredMetric,
  TimeRange,
  Widget,
  WidgetInput,
  WidgetType,
} from '@/app/pages/dashboards/shared/types';

/** Creating, converting, changing and validating a widget's editable input. */

/** Where a widget's devices come from in the editor. */
export type SourceMode = 'dashboard' | 'devices' | 'location' | 'template';

export const SOURCE_MODES: readonly SourceMode[] = ['dashboard', 'devices', 'location', 'template'];

const DEFAULT_SIZE: Record<WidgetType, { width: number; height: number }> = {
  kpi: { width: 3, height: 1 },
  stat: { width: 4, height: 1 },
  gauge: { width: 3, height: 2 },
  radial: { width: 3, height: 2 },
  thermometer: { width: 3, height: 2 },
  level: { width: 3, height: 2 },
  battery: { width: 3, height: 1 },
  linear: { width: 4, height: 2 },
  compass: { width: 3, height: 2 },
  donut: { width: 4, height: 2 },
  indicator: { width: 4, height: 1 },
  line: { width: 6, height: 2 },
  area: { width: 6, height: 2 },
  bar: { width: 6, height: 2 },
  state: { width: 6, height: 2 },
  table: { width: 6, height: 2 },
  map: { width: 6, height: 3 },
};

/** Headline widgets combine every device into one number; charts, bars, lamps and tables show each device. */
function defaultSplitByDevice(type: WidgetType) {
  return !['kpi', 'stat', 'gauge', 'radial', 'thermometer', 'level', 'battery', 'compass'].includes(type);
}

/**
 * Charts start as an average per time bucket: raw readings are capped and get noisy over
 * longer ranges. Headline widgets start with the latest value.
 */
const PREFERRED_AGGREGATION: Partial<Record<WidgetType, Aggregation>> = {
  stat: 'avg',
  line: 'avg',
  area: 'avg',
  bar: 'avg',
};

function defaultAggregation(type: WidgetType): Aggregation {
  return PREFERRED_AGGREGATION[type] ?? aggregationsByWidget[type][0] ?? 'latest';
}

/** A sensible grouping of readings for each time period. */
const BUCKET_BY_RANGE: Record<TimeRange, BucketSize> = {
  '1h': '1m',
  '6h': '5m',
  '24h': '15m',
  today: '15m',
  yesterday: '15m',
  current_shift: '15m',
  previous_shift: '15m',
  '7d': '1h',
  this_week: '1h',
  '30d': '6h',
  this_month: '6h',
  custom: '1h',
};

/** The bucket size that suits a time range. */
export function defaultBucketSize(range: TimeRange): BucketSize {
  return BUCKET_BY_RANGE[range];
}

/** A blank widget of the given type with that type's default calculation. */
export function emptyWidgetInput(type: WidgetType): WidgetInput {
  return {
    title: '',
    type,
    metric_key: '',
    aggregation: defaultAggregation(type),
    bucket_size: 'auto',
    split_by_device: defaultSplitByDevice(type),
    compare_previous: true,
    time_range: null,
    time_from: null,
    time_to: null,
    latitude_metric: null,
    longitude_metric: null,
    sources: [],
    decimals: null,
    show_unit: true,
    show_legend: true,
    color: null,
    min_value: null,
    max_value: null,
    true_label: null,
    false_label: null,
    thresholds: [],
    width: DEFAULT_SIZE[type].width,
    height: DEFAULT_SIZE[type].height,
  };
}

/**
 * A saved widget as editable input, the inverse of what is saved. The return type requires every
 * input field, so adding one without mapping it here fails to compile.
 */
export function widgetToInput(widget: Widget): Required<WidgetInput> {
  return {
    title: widget.title,
    type: widget.type,
    metric_key: widget.metric_key ?? '',
    aggregation: widget.aggregation ?? 'latest',
    bucket_size: widget.bucket_size,
    split_by_device: widget.split_by_device,
    compare_previous: widget.compare_previous,
    time_range: widget.time_range,
    time_from: widget.time_from?.toISOString() ?? null,
    time_to: widget.time_to?.toISOString() ?? null,
    latitude_metric: widget.latitude_metric,
    longitude_metric: widget.longitude_metric,
    sources: widget.sources,
    metrics: widget.metrics.map((m) => ({
      id: m.id,
      alias: m.alias,
      metric_key: m.metric_key,
      aggregation: m.aggregation,
      label: m.label,
      multiplier: m.multiplier,
      offset: m.offset,
      sort_order: m.sort_order,
    })),
    formula: widget.formula,
    unit_override: widget.unit_override,
    decimals: widget.decimals,
    show_unit: widget.show_unit,
    show_legend: widget.show_legend,
    color: widget.color,
    min_value: widget.min_value,
    max_value: widget.max_value,
    true_label: widget.true_label,
    false_label: widget.false_label,
    thresholds: widget.thresholds,
    width: widget.width,
    height: widget.height,
  };
}

/** Makes the dashboard's current time period the widget's own, so nothing is left to inherit. */
export function withDashboardPeriod(input: WidgetInput, filters: DashboardFilters): WidgetInput {
  const range = input.time_range ?? filters.timeRange;

  return {
    ...input,
    time_range: range,
    time_from: range === 'custom' ? (input.time_from ?? filters.timeFrom) : input.time_from,
    time_to: range === 'custom' ? (input.time_to ?? filters.timeTo) : input.time_to,
    bucket_size:
      !input.bucket_size || input.bucket_size === 'auto' ? defaultBucketSize(range) : input.bucket_size,
  };
}

/** How an existing widget chooses its devices. */
export function initialSourceMode(input: WidgetInput): SourceMode {
  if (input.sources?.some((source) => source.location_id)) {
    return 'location';
  }
  if (input.sources?.some((source) => source.template_id)) {
    return 'template';
  }
  if (input.sources?.length) {
    return 'devices';
  }

  return 'dashboard';
}

/** A numeric parameter whose key looks like a latitude or longitude. */
function guessPositionKey(numericMetrics: DiscoveredMetric[], prefix: 'lat' | 'lon') {
  return numericMetrics.find((item) => item.key.toLowerCase().startsWith(prefix))?.key ?? null;
}

/**
 * Switches visualisation. Keeps the query when the new visualisation can still draw it,
 * and resets the size for widgets that haven't been placed yet.
 */
export function withWidgetType(
  current: WidgetInput,
  type: WidgetType,
  metrics: DiscoveredMetric[],
  resetSize: boolean,
): WidgetInput {
  const stillCompatible = metrics.some(
    (item) => item.key === current.metric_key && dataTypesByWidget[type].includes(item.data_type),
  );

  const next: WidgetInput = {
    ...current,
    type,
    metric_key: stillCompatible ? current.metric_key : '',
    aggregation: aggregationsByWidget[type].includes(current.aggregation ?? 'latest')
      ? current.aggregation
      : defaultAggregation(type),
    latitude_metric: null,
    longitude_metric: null,
  };

  // A widget not yet saved follows the new type's default; a saved one keeps its choice.
  if (resetSize) {
    next.split_by_device = defaultSplitByDevice(type);
  }

  if (type === 'map') {
    const numericMetrics = metrics.filter(isNumericMetric);

    next.latitude_metric = current.latitude_metric ?? guessPositionKey(numericMetrics, 'lat');
    next.longitude_metric = current.longitude_metric ?? guessPositionKey(numericMetrics, 'lon');
  }
  if (resetSize) {
    next.width = DEFAULT_SIZE[type].width;
    next.height = DEFAULT_SIZE[type].height;
  }

  return next;
}

/** Keeps the calculation when the parameter supports it, otherwise the first one that fits. */
function aggregationFor(current: WidgetInput, metric: DiscoveredMetric | undefined): Aggregation {
  const allowed = metric ? aggregationsByDataType[metric.data_type] : [];

  const current_agg = current.aggregation ?? 'latest';

  if (allowed.includes(current_agg)) {
    return current_agg;
  }

  return aggregationsByWidget[current.type].find((item) => allowed.includes(item)) ?? current_agg;
}

/**
 * Chooses a parameter. The widget is named after it unless the user has typed their own
 * title, i.e. the title is empty or still the previous parameter's name.
 */
function withMetric(
  current: WidgetInput,
  key: string,
  metric: DiscoveredMetric | undefined,
  previous?: DiscoveredMetric,
): WidgetInput {
  const followsParameter = !current.title || current.title === previous?.label;

  // Numbers start with a fixed number of decimals rather than leaving it open.
  const defaultDecimals = metric?.data_type === 'integer' ? 0 : 1;

  const decimals = current.decimals ?? (isNumericMetric(metric) ? defaultDecimals : null);

  return {
    ...current,
    decimals,
    metric_key: key,
    aggregation: aggregationFor(current, metric),
    title: followsParameter ? (metric?.label ?? current.title) : current.title,
  };
}

/**
 * Chooses a parameter and the visualisation that suits it. A visualisation the user picked
 * stays unless it cannot show the parameter.
 */
export function withSuggestedMetric(
  current: WidgetInput,
  metric: DiscoveredMetric,
  options: { metrics: DiscoveredMetric[]; keepType: boolean; resetSize: boolean },
): WidgetInput {
  const previous = options.metrics.find((item) => item.key === current.metric_key);

  const fits = dataTypesByWidget[current.type].includes(metric.data_type);

  const type = options.keepType && fits ? current.type : suggestWidgetType(metric);

  const typed =
    type === current.type ? current : withWidgetType(current, type, options.metrics, options.resetSize);

  return withMetric(typed, metric.key, metric, previous);
}

/** The first problem with the widget's data settings, or null. */
export function validateWidgetData(
  values: WidgetInput,
  options: { aggregations: readonly Aggregation[]; sourceMode: SourceMode },
): string | null {
  const hasFormulaMetrics = (values.metrics ?? []).length > 0;

  if (!values.metric_key && !hasFormulaMetrics) {
    return 'Choose a reading.';
  }
  if (!hasFormulaMetrics) {
    if (!values.aggregation || !options.aggregations.includes(values.aggregation)) {
      return 'Choose a calculation.';
    }
  }
  if (values.type === 'map' && (!values.latitude_metric || !values.longitude_metric)) {
    return 'Choose the latitude and longitude readings.';
  }
  if (options.sourceMode !== 'dashboard' && !values.sources?.length) {
    return 'Choose at least one device, a location or a template.';
  }
  if (values.time_range === 'custom' && (!values.time_from || !values.time_to)) {
    return 'Set the custom time range.';
  }

  return null;
}
