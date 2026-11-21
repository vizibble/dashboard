import { z } from 'zod';

import { idSchema, metricKeySchema, timestampSchema } from './common';
import type { DashboardDetail, TimeRange, WidgetInput } from './dashboards';
import { aggregations, bucketSizes, metricDataTypes, timeRanges } from './dashboards';
import { computeFormulaValue } from './metric-formula';

// Requests

/**
 * Which devices a query reads. Empty lists mean the whole organisation.
 * Devices, locations and templates combine (union); every id is checked against the organisation.
 */
export const analyticsScopeSchema = z
  .object({
    device_ids: z.array(idSchema).max(100).default([]),
    location_ids: z.array(idSchema).max(50).default([]),
    template_ids: z.array(idSchema).max(50).default([]),
    include_child_locations: z.boolean().default(true),
  })
  .strict();

export const analyticsQuerySchema = z
  .object({
    /** Caller's key for matching results to widgets. */
    id: z.string().min(1).max(100),
    scope: analyticsScopeSchema,
    metric_key: metricKeySchema,
    aggregation: z.enum(aggregations),
    /** `series` buckets over time; `summary` returns one value per device (or overall). */
    mode: z.enum(['series', 'summary']).default('series'),
    bucket_size: z.enum(bucketSizes).default('auto'),
    split_by_device: z.boolean().default(true),
    time_range: z.enum(timeRanges).default('24h'),
    time_from: timestampSchema.nullable().optional(),
    time_to: timestampSchema.nullable().optional(),
    /** Summary mode: also compute the preceding period of the same length or calendar unit. */
    compare_previous: z.boolean().default(false),
    latitude_metric: metricKeySchema.nullable().optional(),
    longitude_metric: metricKeySchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.time_range !== 'custom' ||
      (value.time_from != null &&
        value.time_to != null &&
        new Date(value.time_from) < new Date(value.time_to)),
    { message: 'A custom range needs a start before its end' },
  );

export const analyticsBatchSchema = z
  .object({ queries: z.array(analyticsQuerySchema).min(1).max(100) })
  .strict();

export const metricDiscoverySchema = z.object({ scope: analyticsScopeSchema }).strict();

export type AnalyticsScope = z.input<typeof analyticsScopeSchema>;
export type AnalyticsQuery = z.input<typeof analyticsQuerySchema>;
export type ParsedAnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type AnalyticsBatchInput = z.input<typeof analyticsBatchSchema>;

// Responses

const valueSchema = z.union([z.number(), z.string(), z.boolean()]).nullable();

export const metricInfoSchema = z.object({
  key: z.string(),
  label: z.string(),
  unit: z.string().nullable(),
  symbol: z.string().nullable(),
  data_type: z.enum(metricDataTypes),
});

/** `value: null` is a bucket with no readings. It is never zero-filled. */
export const seriesPointSchema = z.object({
  t: z.coerce.date(),
  value: valueSchema,
  count: z.number(),
});

export const seriesSchema = z.object({
  device_id: z.string().nullable(),
  device_name: z.string().nullable(),
  points: z.array(seriesPointSchema),
});

export const summaryValueSchema = z.object({
  device_id: z.string().nullable(),
  device_name: z.string().nullable(),
  value: valueSchema,
  /** Reading time for `latest`; null for aggregates. */
  t: z.coerce.date().nullable(),
  count: z.number(),
  previous: valueSchema.optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
});

export const missingReasons = ['metric_not_in_template', 'incompatible_type', 'no_data'] as const;

export const missingDeviceSchema = z.object({
  device_id: z.string(),
  device_name: z.string(),
  reason: z.enum(missingReasons),
});

export const analyticsResultSchema = z.object({
  id: z.string(),
  error: z.string().nullable(),
  metric: metricInfoSchema.nullable(),
  range: z.object({
    from: z.coerce.date(),
    to: z.coerce.date(),
    timezone: z.string(),
    bucket_size: z.enum(bucketSizes).nullable(),
  }),
  series: z.array(seriesSchema),
  values: z.array(summaryValueSchema),
  missing: z.array(missingDeviceSchema),
  truncated: z.boolean(),
  duration_ms: z.number(),
});

export const analyticsBatchResultSchema = z.object({
  timezone: z.string(),
  results: z.array(analyticsResultSchema),
});

export const discoveredMetricSchema = metricInfoSchema.extend({
  device_count: z.number(),
});

export const connectivityStatuses = ['online', 'offline', 'never'] as const;

export const deviceStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  location_id: z.string(),
  template_name: z.string(),
  last_seen_at: z.coerce.date().nullable(),
  status: z.enum(connectivityStatuses),
});

export const deviceStatusListSchema = z.object({
  offline_after_seconds: z.number(),
  devices: z.array(deviceStatusSchema),
});

export type MetricInfo = z.infer<typeof metricInfoSchema>;
export type SeriesPoint = z.infer<typeof seriesPointSchema>;
export type Series = z.infer<typeof seriesSchema>;
export type SummaryValue = z.infer<typeof summaryValueSchema>;
export type MissingDevice = z.infer<typeof missingDeviceSchema>;
export type AnalyticsResult = z.infer<typeof analyticsResultSchema>;
export type AnalyticsBatchResult = z.infer<typeof analyticsBatchResultSchema>;
export type DiscoveredMetric = z.infer<typeof discoveredMetricSchema>;
export type DeviceStatus = z.infer<typeof deviceStatusSchema>;
export type DeviceStatusList = z.infer<typeof deviceStatusListSchema>;

// Widget → query
/**
 * Turns saved widgets into analytics queries. Shared so the client (live dashboards) and
 * the server (public share links, which never accept client-built queries) build identical ones.
 */

/** Filters chosen in the dashboard bar. They apply to every widget that doesn't override them. */
export type DashboardFilters = {
  timeRange: TimeRange;
  timeFrom: string | null;
  timeTo: string | null;
};

type WidgetConfig = Pick<
  WidgetInput,
  | 'type'
  | 'metric_key'
  | 'aggregation'
  | 'metrics'
  | 'formula'
  | 'unit_override'
  | 'bucket_size'
  | 'split_by_device'
  | 'compare_previous'
  | 'time_range'
  | 'time_from'
  | 'time_to'
  | 'latitude_metric'
  | 'longitude_metric'
  | 'sources'
>;

type DashboardOwner = Pick<DashboardDetail, 'device_id' | 'location_id' | 'template_id'>;
type WidgetSource = NonNullable<WidgetInput['sources']>[number];

/** The dashboard's own scope, narrowed by the location/device filter when one is chosen. */
export function dashboardScope(dashboard: DashboardOwner) {
  const deviceIds: string[] = [];

  const locationIds: string[] = [];

  if (dashboard.device_id) {
    deviceIds.push(dashboard.device_id);
  }
  if (dashboard.location_id) {
    locationIds.push(dashboard.location_id);
  }

  return {
    device_ids: deviceIds,
    location_ids: locationIds,
    template_ids: dashboard.template_id ? [dashboard.template_id] : [],
    include_child_locations: true,
  };
}

/** The devices and locations a widget's own sources select. */
export function sourcesScope(sources: WidgetSource[]): AnalyticsScope {
  const deviceIds: string[] = [];

  const locationIds: string[] = [];

  const templateIds: string[] = [];

  for (const source of sources) {
    if (source.device_id) {
      deviceIds.push(source.device_id);
    }
    if (source.location_id) {
      locationIds.push(source.location_id);
    }
    if (source.template_id) {
      templateIds.push(source.template_id);
    }
  }

  return {
    device_ids: deviceIds,
    location_ids: locationIds,
    template_ids: templateIds,
    include_child_locations: sources.every((source) => source.include_child_locations !== false),
  };
}

/** A widget with its own sources ignores the dashboard scope. */
export function widgetScope(sources: WidgetSource[], dashboard: DashboardOwner): AnalyticsScope {
  if (sources.length > 0) {
    return sourcesScope(sources);
  }

  return dashboardScope(dashboard);
}

/** A widget's own time range, or the dashboard's when it doesn't set one. */
function widgetTime(widget: WidgetConfig, filters: DashboardFilters) {
  if (widget.time_range == null) {
    return {
      time_range: filters.timeRange,
      time_from: filters.timeFrom,
      time_to: filters.timeTo,
    };
  }

  return {
    time_range: widget.time_range,
    time_from: widget.time_from ?? null,
    time_to: widget.time_to ?? null,
  };
}

/** Widgets that show one value per device (or one in total), not readings over time. */
const SUMMARY_TYPES: readonly WidgetConfig['type'][] = [
  'kpi',
  'gauge',
  'radial',
  'thermometer',
  'level',
  'battery',
  'linear',
  'compass',
  'donut',
  'indicator',
  'map',
];

/** Widgets that always combine every device into one value or one line. */
const SINGLE_VALUE_TYPES: readonly WidgetConfig['type'][] = [
  'gauge',
  'radial',
  'thermometer',
  'level',
  'battery',
  'compass',
  'stat',
];

function queryMode(widget: WidgetConfig): AnalyticsQuery['mode'] {
  if (SUMMARY_TYPES.includes(widget.type)) {
    return 'summary';
  }
  if (widget.type === 'table' && widget.aggregation === 'latest') {
    return 'summary';
  }

  return 'series';
}

/** Only maps read position parameters. */
function positionMetrics(widget: WidgetConfig) {
  if (widget.type !== 'map') {
    return { latitude_metric: null, longitude_metric: null };
  }

  return {
    latitude_metric: widget.latitude_metric,
    longitude_metric: widget.longitude_metric,
  };
}

/**
 * Builds one analytics query for the widget's primary metric.  Multi-metric
 * widgets call `buildWidgetQueries` instead to fan out one query per alias.
 */
export function buildWidgetQuery(
  id: string,
  widget: WidgetConfig,
  dashboard: DashboardOwner,
  filters: DashboardFilters,
): AnalyticsQuery {
  const metricKey = widget.metric_key ?? widget.metrics?.[0]?.metric_key ?? '';

  const aggregation = widget.aggregation ?? widget.metrics?.[0]?.aggregation ?? 'latest';

  return {
    id,
    scope: widgetScope(widget.sources ?? [], dashboard),
    metric_key: metricKey,
    aggregation,
    mode: queryMode(widget),
    bucket_size: widget.bucket_size ?? 'auto',
    split_by_device: SINGLE_VALUE_TYPES.includes(widget.type) ? false : (widget.split_by_device ?? true),
    // Only a headline value with a calculation has a previous period to compare with.
    compare_previous:
      widget.type === 'kpi' &&
      aggregation !== 'latest' &&
      aggregation !== 'raw' &&
      (widget.compare_previous ?? true),
    ...positionMetrics(widget),
    ...widgetTime(widget, filters),
  };
}

/**
 * Builds one query per metric alias for multi-metric widgets.  Each query ID
 * uses the pattern `${widgetId}:${alias}` so results can be matched back to
 * their variable after the batch resolves.
 *
 * Falls back to a single query for legacy single-metric widgets so callers can
 * always use this function without branching on the widget type.
 */
export function buildWidgetQueries(
  id: string,
  widget: WidgetConfig,
  dashboard: DashboardOwner,
  filters: DashboardFilters,
): AnalyticsQuery[] {
  const metrics = widget.metrics;

  if (!metrics || metrics.length === 0) {
    return [buildWidgetQuery(id, widget, dashboard, filters)];
  }

  const scope = widgetScope(widget.sources ?? [], dashboard);

  const mode = queryMode(widget);

  const time = widgetTime(widget, filters);

  const splitByDevice = SINGLE_VALUE_TYPES.includes(widget.type) ? false : (widget.split_by_device ?? true);

  return metrics.map((m) => ({
    id: `${id}:${m.alias}`,
    scope,
    metric_key: m.metric_key,
    aggregation: m.aggregation,
    mode,
    bucket_size: widget.bucket_size ?? 'auto',
    split_by_device: splitByDevice,
    compare_previous: false,
    latitude_metric: null,
    longitude_metric: null,
    ...time,
  }));
}

// ---------------------------------------------------------------------------
// Client-side formula evaluation helpers
// ---------------------------------------------------------------------------

/**
 * Given the raw batch results for a multi-metric widget, evaluates the formula
 * over every time bucket and returns a synthesised `AnalyticsResult` whose
 * `series` and `values` contain the computed numbers.
 *
 * Returns `null` when any sub-result is missing or the formula is empty.
 */
export function applyWidgetFormula(
  widgetId: string,
  formula: string,
  metrics: Array<{ alias: string; multiplier?: number | null; offset?: number | null }>,
  results: AnalyticsResult[],
): AnalyticsResult | null {
  if (!formula.trim() || metrics.length === 0) {return null;}

  // Index sub-results by alias for quick lookup.
  const byAlias = new Map<string, AnalyticsResult>();

  for (const metric of metrics) {
    const result = results.find((r) => r.id === `${widgetId}:${metric.alias}`);

    if (result) {byAlias.set(metric.alias, result);}
  }

  if (byAlias.size === 0) {return null;}

  // Use the first sub-result's range/metric metadata as the template for the
  // synthesised result — the formula widget inherits the time window.
  const template = byAlias.values().next().value as AnalyticsResult;

  // Summary mode: one value per device (or one overall).
  if (template.values.length > 0) {
    const values = template.values.map((point) => {
      const derived = computeFormulaValue(formula, metrics, (alias) => {
        const sub = byAlias.get(alias);

        const raw = sub?.values.find((v) => v.device_id === point.device_id)?.value ?? null;

        return typeof raw === 'number' ? raw : null;
      });

      return { ...point, value: derived };
    });

    return { ...template, id: widgetId, values, series: [] };
  }

  // Series mode: evaluate formula per time bucket across all series.
  const derivedSeries = template.series.map((s) => {
    const points = s.points.map((point) => {
      const derived = computeFormulaValue(formula, metrics, (alias) => {
        const sub = byAlias.get(alias);

        const matchedSeries = sub?.series.find((ss) => ss.device_id === s.device_id);

        const raw = matchedSeries?.points.find((p) => p.t.getTime() === point.t.getTime())?.value ?? null;

        return typeof raw === 'number' ? raw : null;
      });

      return { ...point, value: derived };
    });

    return { ...s, points };
  });

  return { ...template, id: widgetId, series: derivedSeries, values: [] };
}
