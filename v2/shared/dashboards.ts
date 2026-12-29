import { z } from 'zod';

import {
  aggregations,
  descriptionSchema,
  idSchema,
  metricKeySchema,
  nameSchema,
  timestampSchema,
} from './common';

export { aggregations } from './common';

// Vocabulary

export const dashboardScopes = ['organisation', 'location', 'device', 'template'] as const;
export const dashboardVisibilities = ['private', 'organisation'] as const;

export const timeRanges = [
  '1h',
  '6h',
  '24h',
  '7d',
  '30d',
  'today',
  'yesterday',
  'this_week',
  'this_month',
  'current_shift',
  'previous_shift',
  'custom',
] as const;

/** These only work once the organisation has set up its shifts. */
export const shiftTimeRanges = ['current_shift', 'previous_shift'] as const;

export const bucketSizes = ['auto', '1m', '5m', '15m', '1h', '6h', '1d', '1w'] as const;

export const widgetTypes = [
  'kpi',
  'gauge',
  'donut',
  'line',
  'bar',
  'state',
  'table',
  'status',
  'activity',
  'oee',
  'losses',
  'breakdown',
] as const;

export const metricDataTypes = ['number', 'integer', 'string', 'boolean'] as const;

export type DashboardScope = (typeof dashboardScopes)[number];
export type TimeRange = (typeof timeRanges)[number];
export type BucketSize = (typeof bucketSizes)[number];
export type Aggregation = (typeof aggregations)[number];
export type WidgetType = (typeof widgetTypes)[number];
export type MetricDataType = (typeof metricDataTypes)[number];

/** You can't average text or booleans. */
export const aggregationsByDataType: Record<MetricDataType, readonly Aggregation[]> = {
  number: aggregations,
  integer: aggregations,
  boolean: ['latest', 'raw', 'count'],
  string: ['latest', 'raw', 'count'],
};

export const aggregationsByWidget: Record<WidgetType, readonly Aggregation[]> = {
  kpi: ['latest', 'avg', 'min', 'max', 'sum', 'count', 'increase'],
  gauge: ['latest', 'avg', 'min', 'max'],
  // No averages here, the slices have to add up to something
  donut: ['latest', 'sum', 'count', 'increase'],
  line: ['raw', 'avg', 'min', 'max', 'sum', 'count', 'increase'],
  bar: ['avg', 'min', 'max', 'sum', 'count', 'increase'],
  state: ['raw'],
  table: ['latest', 'raw'],
  status: ['latest'],
  oee: ['latest'],
  losses: ['latest'],
  activity: ['latest'],
  breakdown: ['latest'],
};

export const dataTypesByWidget: Record<WidgetType, readonly MetricDataType[]> = {
  kpi: metricDataTypes,
  gauge: ['number', 'integer'],
  donut: ['number', 'integer'],
  line: ['number', 'integer'],
  bar: ['number', 'integer'],
  state: ['boolean', 'string'],
  table: metricDataTypes,
  status: metricDataTypes,
  oee: metricDataTypes,
  losses: metricDataTypes,
  activity: metricDataTypes,
  breakdown: metricDataTypes,
};

export function isCompatible(type: WidgetType, dataType: MetricDataType, aggregation: Aggregation) {
  return (
    dataTypesByWidget[type].includes(dataType) &&
    aggregationsByWidget[type].includes(aggregation) &&
    aggregationsByDataType[dataType].includes(aggregation)
  );
}

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colours must be hex values like #1f77b4');

const customRangeRefinement = <
  T extends {
    time_range?: string | null;
    time_from?: string | null;
    time_to?: string | null;
  },
>(
  value: T,
) =>
  value.time_range !== 'custom' ||
  (value.time_from != null && value.time_to != null && new Date(value.time_from) < new Date(value.time_to));

const customRangeMessage = {
  message: 'A custom range needs a start before its end',
};

// Dashboards

const dashboardFields = {
  name: nameSchema,
  description: descriptionSchema.optional(),
  visibility: z.enum(dashboardVisibilities).optional(),
  is_default: z.boolean().optional(),
  time_range: z.enum(timeRanges).optional(),
  time_from: timestampSchema.nullable().optional(),
  time_to: timestampSchema.nullable().optional(),
};

export const createDashboardSchema = z
  .object({
    ...dashboardFields,
    scope: z.enum(dashboardScopes),
    location_id: idSchema.nullable().optional(),
    device_id: idSchema.nullable().optional(),
    template_id: idSchema.nullable().optional(),
  })
  .strict()
  .refine(customRangeRefinement, customRangeMessage)
  .refine(
    (value) => {
      const targets = {
        organisation: null,
        location: value.location_id,
        device: value.device_id,
        template: value.template_id,
      };

      const setTargets = Object.entries(targets).filter(([, id]) => !!id);

      return value.scope === 'organisation'
        ? setTargets.length === 0
        : setTargets.length === 1 && setTargets[0]?.[0] === value.scope;
    },
    {
      message: 'Choose the location, device or template this dashboard is for',
    },
  );

export const updateDashboardSchema = z
  .object({
    name: nameSchema.optional(),
    description: dashboardFields.description,
    visibility: dashboardFields.visibility,
    is_default: dashboardFields.is_default,
    time_range: dashboardFields.time_range,
    time_from: dashboardFields.time_from,
    time_to: dashboardFields.time_to,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0)
  .refine(customRangeRefinement, customRangeMessage);

export const dashboardListQuerySchema = z
  .object({
    scope: z.enum(dashboardScopes).optional(),
    location_id: idSchema.optional(),
    device_id: idSchema.optional(),
    template_id: idSchema.optional(),
  })
  .strict();

export type CreateDashboardInput = z.infer<typeof createDashboardSchema>;
export type UpdateDashboardInput = z.infer<typeof updateDashboardSchema>;
export type DashboardListQuery = z.infer<typeof dashboardListQuerySchema>;

// Widgets

const widgetSourceInputSchema = z
  .object({
    device_id: idSchema.nullable().optional(),
    location_id: idSchema.nullable().optional(),
    template_id: idSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => [value.device_id, value.location_id, value.template_id].filter(Boolean).length === 1, {
    message: 'Each source is exactly one device, location or template',
  });

const thresholdInputSchema = z
  .object({
    value: z.number().finite(),
    color: colorSchema,
    label: z.string().trim().max(60).nullable().optional(),
  })
  .strict();

export const widgetInputSchema = z
  .object({
    title: nameSchema,
    type: z.enum(widgetTypes),

    // Query
    metric_key: metricKeySchema,
    aggregation: z.enum(aggregations).optional(),
    bucket_size: z.enum(bucketSizes).optional(),
    split_by_device: z.boolean().optional(),
    compare_previous: z.boolean().optional(),
    time_range: z.enum(timeRanges).nullable().optional(),
    time_from: timestampSchema.nullable().optional(),
    time_to: timestampSchema.nullable().optional(),
    sources: z.array(widgetSourceInputSchema).max(50).optional(),

    // Presentation
    decimals: z.number().int().min(0).max(6).nullable().optional(),
    show_unit: z.boolean().optional(),
    show_legend: z.boolean().optional(),
    color: colorSchema.nullable().optional(),
    min_value: z.number().finite().nullable().optional(),
    max_value: z.number().finite().nullable().optional(),
    true_label: z.string().trim().max(40).nullable().optional(),
    false_label: z.string().trim().max(40).nullable().optional(),
    thresholds: z.array(thresholdInputSchema).max(10).optional(),

    // Layout
    width: z.number().int().min(1).max(12).optional(),
    height: z.number().int().min(1).max(8).optional(),
  })
  .strict()
  .refine(customRangeRefinement, customRangeMessage)
  .refine(
    (value) => value.min_value == null || value.max_value == null || value.min_value < value.max_value,
    { message: 'Minimum must be lower than maximum' },
  )
  .refine(
    (value) =>
      !value.aggregation || !value.type || aggregationsByWidget[value.type].includes(value.aggregation),
    { message: "This calculation isn't available for the chosen visualisation" },
  );

export const widgetLayoutSchema = z
  .object({
    widgets: z
      .array(
        z
          .object({
            id: idSchema,
            x: z.number().int().min(0).max(11),
            y: z.number().int().min(0).max(1000),
            width: z.number().int().min(1).max(12),
            height: z.number().int().min(1).max(8),
          })
          .strict()
          .refine((item) => item.x + item.width <= 12, {
            message: 'Widgets must fit within the 12-column grid',
          }),
      )
      .max(100),
  })
  .strict();

export type WidgetInput = z.infer<typeof widgetInputSchema>;
export type WidgetLayoutInput = z.infer<typeof widgetLayoutSchema>;

// Responses

export const widgetSourceSchema = z.object({
  device_id: z.string().nullable(),
  location_id: z.string().nullable(),
  template_id: z.string().nullable(),
});

export const widgetThresholdSchema = z.object({
  value: z.number(),
  color: z.string(),
  label: z.string().nullable(),
});

export const widgetSchema = z.object({
  id: z.string(),
  dashboard_id: z.string(),
  title: z.string(),
  type: z.enum(widgetTypes),
  metric_key: z.string(),
  aggregation: z.enum(aggregations).nullable(),
  bucket_size: z.enum(bucketSizes),
  split_by_device: z.boolean(),
  compare_previous: z.boolean(),
  time_range: z.enum(timeRanges).nullable(),
  time_from: z.coerce.date().nullable(),
  time_to: z.coerce.date().nullable(),
  sources: z.array(widgetSourceSchema),
  // Presentation
  decimals: z.number().nullable(),
  show_unit: z.boolean(),
  show_legend: z.boolean(),
  color: z.string().nullable(),
  min_value: z.number().nullable(),
  max_value: z.number().nullable(),
  true_label: z.string().nullable(),
  false_label: z.string().nullable(),
  thresholds: z.array(widgetThresholdSchema),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const dashboardSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  scope: z.enum(dashboardScopes),
  location_id: z.string().nullable(),
  device_id: z.string().nullable(),
  template_id: z.string().nullable(),
  created_by: z.string().nullable(),
  visibility: z.enum(dashboardVisibilities),
  is_default: z.boolean(),
  time_range: z.enum(timeRanges),
  time_from: z.coerce.date().nullable(),
  time_to: z.coerce.date().nullable(),
  can_edit: z.boolean(),
  updated_at: z.coerce.date(),
});

export const dashboardDetailSchema = dashboardSchema.extend({
  widgets: z.array(widgetSchema),
});

export type Widget = z.infer<typeof widgetSchema>;
export type WidgetThreshold = z.infer<typeof widgetThresholdSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;
export type DashboardDetail = z.infer<typeof dashboardDetailSchema>;

// Share links

/** Creating a link again replaces the old one, which stops working. */
export const createShareLinkSchema = z
  .object({ expires_at: timestampSchema.nullable().default(null) })
  .strict()
  .refine((value) => !value.expires_at || new Date(value.expires_at) > new Date(), {
    message: 'The expiry must be in the future',
  });

export const shareLinkSchema = z.object({
  token: z.string(),
  expires_at: z.coerce.date().nullable(),
  created_at: z.coerce.date(),
});

/** People on a share link can change the period and nothing else. */
export const publicDashboardQuerySchema = z
  .object({
    time_range: z.enum(timeRanges),
    time_from: timestampSchema.nullable().optional(),
    time_to: timestampSchema.nullable().optional(),
  })
  .strict()
  .refine(customRangeRefinement, customRangeMessage);

export type CreateShareLinkInput = z.input<typeof createShareLinkSchema>;
export type ShareLink = z.infer<typeof shareLinkSchema>;
export type PublicDashboardQuery = z.input<typeof publicDashboardQuerySchema>;

// Live updates (Socket.IO)

/**
 * The socket only says that something changed, and clients refetch over the normal API.
 * That way permissions are checked in one place and we never push data someone shouldn't see.
 */

/** Under /api/v2 so it gets the same origin and cookies as the API. */
export const REALTIME_PATH = '/api/v2/realtime';

/** One room per organisation. */
export const MAX_REALTIME_SUBSCRIPTIONS = 10;

export const realtimeOrganisationIdSchema = z.string().trim().min(1).max(100);

/** These devices have new readings. Sent at most once a second per organisation. */
export const telemetryNoticeSchema = z.object({
  organisation_id: z.string(),
  device_ids: z.array(z.string()),
});

export type TelemetryNotice = z.infer<typeof telemetryNoticeSchema>;

export type SubscribeResult = { ok: true } | { ok: false; error: string };

export type ServerToClientEvents = {
  telemetry: (notice: TelemetryNotice) => void;
  /** The user was removed or their role changed, and the socket has already left the room. */
  revoked: (organisationId: string) => void;
};

export type ClientToServerEvents = {
  subscribe: (organisationId: string, ack: (result: SubscribeResult) => void) => void;
  unsubscribe: (organisationId: string) => void;
};
