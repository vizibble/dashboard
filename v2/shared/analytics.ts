import { z } from 'zod';

import { idSchema, metricKeySchema, timestampSchema } from './common';
import type { DashboardDetail, TimeRange, WidgetInput } from './dashboards';
import { aggregations, bucketSizes, metricDataTypes, timeRanges } from './dashboards';

// Requests

/**
 * Leave all the lists empty to get the whole organisation. Otherwise a device is included if it
 * matches any of them. The server checks every id belongs to the organisation.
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
    /** Set by the caller, so it can match results back to its widgets. */
    id: z.string().min(1).max(100),
    scope: analyticsScopeSchema,
    metric_key: metricKeySchema,
    aggregation: z.enum(aggregations),
    /** `series` gives values over time, `summary` gives one per device (or one overall). */
    mode: z.enum(['series', 'summary']).default('series'),
    bucket_size: z.enum(bucketSizes).default('auto'),
    split_by_device: z.boolean().default(true),
    time_range: z.enum(timeRanges).default('24h'),
    time_from: timestampSchema.nullable().optional(),
    time_to: timestampSchema.nullable().optional(),
    /** Summary only. Also works out the period just before this one. */
    compare_previous: z.boolean().default(false),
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
  /**
   * Running total, like an energy meter or stroke counter. Summing or averaging it makes no sense,
   * use `increase`.
   */
  is_counter: z.boolean(),
  /** Each value is what was added since the last one, so you can sum them. */
  adds_up: z.boolean(),
});

/** A null value means no readings in that bucket. Don't turn it into 0. */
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
  /** When the reading was taken. Only set for `latest`. */
  t: z.coerce.date().nullable(),
  count: z.number(),
  previous: valueSchema.optional(),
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

export type ConnectivityStatus = (typeof connectivityStatuses)[number];

export const deviceStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  location_id: z.string(),
  template_name: z.string(),
  last_seen_at: z.coerce.date().nullable(),
  status: z.enum(connectivityStatuses),
});

export const deviceStatusListSchema = z.object({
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

// Widgets to queries

/**
 * Turns saved widgets into analytics queries. It's in shared because live dashboards build these in
 * the client, but public share links build them on the server (we don't accept queries from there).
 * Both have to come out the same.
 */

/** What's picked in the dashboard bar. A widget with its own time range ignores it. */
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
  | 'bucket_size'
  | 'split_by_device'
  | 'compare_previous'
  | 'time_range'
  | 'time_from'
  | 'time_to'
  | 'sources'
>;

type DashboardOwner = Pick<DashboardDetail, 'device_id' | 'location_id' | 'template_id'>;
type WidgetSource = NonNullable<WidgetInput['sources']>[number];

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
    include_child_locations: true,
  };
}

/** If a widget has its own sources, the dashboard's scope doesn't apply. */
export function widgetScope(sources: WidgetSource[], dashboard: DashboardOwner): AnalyticsScope {
  if (sources.length > 0) {
    return sourcesScope(sources);
  }

  return dashboardScope(dashboard);
}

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

/** These show one value per device (or one overall) instead of readings over time. */
const SUMMARY_TYPES: readonly WidgetConfig['type'][] = [
  'kpi',
  'gauge',
  'donut',
  'status',
  'oee',
  'losses',
  'activity',
  'breakdown',
];

/** These always combine all devices into one value. */
const SINGLE_VALUE_TYPES: readonly WidgetConfig['type'][] = ['gauge'];

function queryMode(widget: WidgetConfig): AnalyticsQuery['mode'] {
  if (SUMMARY_TYPES.includes(widget.type)) {
    return 'summary';
  }
  if (widget.type === 'table' && widget.aggregation === 'latest') {
    return 'summary';
  }

  return 'series';
}

export function buildWidgetQuery(
  id: string,
  widget: WidgetConfig,
  dashboard: DashboardOwner,
  filters: DashboardFilters,
): AnalyticsQuery {
  const metricKey = widget.metric_key;

  const aggregation = widget.aggregation ?? 'latest';

  return {
    id,
    scope: widgetScope(widget.sources ?? [], dashboard),
    metric_key: metricKey,
    aggregation,
    mode: queryMode(widget),
    bucket_size: widget.bucket_size ?? 'auto',
    // These need every device, even if the widget was saved with this off
    split_by_device: ['oee', 'activity', 'breakdown'].includes(widget.type)
      ? true
      : SINGLE_VALUE_TYPES.includes(widget.type)
        ? false
        : (widget.split_by_device ?? true),
    // A latest reading has no previous period to compare with
    compare_previous:
      widget.type === 'kpi' &&
      aggregation !== 'latest' &&
      aggregation !== 'raw' &&
      (widget.compare_previous ?? true),
    ...widgetTime(widget, filters),
  };
}
