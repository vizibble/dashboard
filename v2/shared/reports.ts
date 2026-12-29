import { z } from 'zod';

import { idSchema, metricKeySchema, nameSchema } from './common';
import { bucketSizes } from './dashboards';
import { clockTimeSchema } from './organisation';

// Vocabulary

export const reportFrequencies = ['daily', 'weekly', 'monthly'] as const;

/** Worked out in the organisation's timezone when the report runs. */
export const reportPeriods = [
  'yesterday',
  'last_7_days',
  'previous_week',
  'last_30_days',
  'previous_month',
  'month_to_date',
] as const;

const recipientKinds = ['to', 'cc', 'bcc'] as const;

export const reportBlockTypes = [
  'heading',
  'text',
  'image',
  'kpi',
  'chart',
  'table',
  'device_status',
  'button',
  'divider',
  'spacer',
] as const;

export const reportChartTypes = ['line', 'area', 'bar'] as const;
export const blockAlignments = ['left', 'center', 'right'] as const;

const reportRunTriggers = ['scheduled', 'manual', 'test'] as const;

const reportRunStatuses = ['queued', 'rendering', 'sending', 'sent', 'failed', 'skipped'] as const;

/** These give one number for the whole period, for KPI cards and table columns. */
export const summaryAggregations = ['latest', 'avg', 'min', 'max', 'sum', 'count', 'increase'] as const;
export const chartAggregations = ['avg', 'min', 'max', 'sum', 'count', 'increase'] as const;

export type ReportFrequency = (typeof reportFrequencies)[number];
export type ReportPeriod = (typeof reportPeriods)[number];
export type RecipientKind = (typeof recipientKinds)[number];
export type ReportBlockType = (typeof reportBlockTypes)[number];
export type ReportChartType = (typeof reportChartTypes)[number];
export type ReportRunTrigger = (typeof reportRunTriggers)[number];
export type ReportRunStatus = (typeof reportRunStatuses)[number];

/** What we preselect when someone picks a schedule. */
export const DEFAULT_PERIOD_BY_FREQUENCY: Record<ReportFrequency, ReportPeriod> = {
  daily: 'yesterday',
  weekly: 'previous_week',
  monthly: 'previous_month',
};

export const MAX_REPORT_RECIPIENTS = 50;
/** Stops at 28 so monthly reports don't skip February. */
export const MAX_DAY_OF_MONTH = 28;

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colours must be hex values like #3fafd5');

const httpsUrlSchema = z.url({ protocol: /^https$/, message: 'Use a full https:// address' }).max(2000);

// Blocks

const sourceInputSchema = z
  .object({
    device_id: idSchema.nullable().optional(),
    location_id: idSchema.nullable().optional(),
    template_id: idSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => [value.device_id, value.location_id, value.template_id].filter(Boolean).length === 1, {
    message: 'Each source is exactly one device, location or template',
  });

/** Empty means every device in the organisation. */
const sourcesSchema = z.array(sourceInputSchema).max(50).default([]);

const metricItemSchema = z
  .object({
    label: z.string().trim().max(60).nullable().optional(),
    metric_key: metricKeySchema,
    aggregation: z.enum(summaryAggregations),
    decimals: z.number().int().min(0).max(6).nullable().optional(),
    compare_previous: z.boolean().default(true),
  })
  .strict();

const headingBlockSchema = z
  .object({
    type: z.literal('heading'),
    text: z.string().trim().min(1, 'Write the heading').max(200),
    level: z.number().int().min(1).max(3).default(2),
    align: z.enum(blockAlignments).default('left'),
  })
  .strict();

const textBlockSchema = z
  .object({
    type: z.literal('text'),
    /** Comes from the rich text editor. The server strips any tags that aren't safe in email. */
    html: z.string().max(20_000),
  })
  .strict();

const imageBlockSchema = z
  .object({
    type: z.literal('image'),
    image_url: httpsUrlSchema,
    email_url: httpsUrlSchema,
    alt: z.string().trim().min(1, 'Describe the image').max(200),
    width: z.number().int().min(10).max(100).default(100),
    align: z.enum(blockAlignments).default('center'),
  })
  .strict();

const kpiBlockSchema = z
  .object({
    type: z.literal('kpi'),
    title: z.string().trim().max(120).nullable().optional(),
    sources: sourcesSchema,
    items: z.array(metricItemSchema).min(1, 'Add a metric').max(4),
  })
  .strict();

const chartBlockSchema = z
  .object({
    type: z.literal('chart'),
    title: z.string().trim().max(120).nullable().optional(),
    chart_type: z.enum(reportChartTypes).default('line'),
    metric_key: metricKeySchema,
    aggregation: z.enum(chartAggregations).default('avg'),
    bucket_size: z.enum(bucketSizes).default('auto'),
    split_by_device: z.boolean().default(false),
    color: colorSchema.nullable().optional(),
    /** Adds a small min / avg / max table under the chart. */
    show_data_table: z.boolean().default(false),
    decimals: z.number().int().min(0).max(6).nullable().optional(),
    sources: sourcesSchema,
  })
  .strict();

const tableBlockSchema = z
  .object({
    type: z.literal('table'),
    title: z.string().trim().max(120).nullable().optional(),
    sources: sourcesSchema,
    /** One column each. Every device gets a row. */
    items: z.array(metricItemSchema).min(1, 'Add a column').max(4),
  })
  .strict();

const deviceStatusBlockSchema = z
  .object({
    type: z.literal('device_status'),
    title: z.string().trim().max(120).nullable().optional(),
    /** Also list the devices that are offline or never connected, not just the counts. */
    show_devices: z.boolean().default(true),
    sources: sourcesSchema,
  })
  .strict();

const buttonBlockSchema = z
  .object({
    type: z.literal('button'),
    text: z.string().trim().min(1, 'Write the button text').max(60),
    link_url: httpsUrlSchema,
    align: z.enum(blockAlignments).default('left'),
  })
  .strict();

const dividerBlockSchema = z.object({ type: z.literal('divider') }).strict();

const spacerBlockSchema = z
  .object({ type: z.literal('spacer'), height: z.number().int().min(8).max(120).default(24) })
  .strict();

export const reportBlockInputSchema = z.discriminatedUnion('type', [
  headingBlockSchema,
  textBlockSchema,
  imageBlockSchema,
  kpiBlockSchema,
  chartBlockSchema,
  tableBlockSchema,
  deviceStatusBlockSchema,
  buttonBlockSchema,
  dividerBlockSchema,
  spacerBlockSchema,
]);

export type ReportBlock = z.infer<typeof reportBlockInputSchema>;
export type ReportBlockSource = z.infer<typeof sourceInputSchema>;
export type ReportMetricItem = z.infer<typeof metricItemSchema>;

// Reports

const recipientSchema = z
  .object({
    email: z.email('Enter a valid email address').trim().toLowerCase().max(254),
    kind: z.enum(recipientKinds).default('to'),
  })
  .strict();

const reportFields = {
  /** Only shown in the reports list, not in the email. */
  name: nameSchema,
  subject: z.string().trim().min(1, 'Write a subject line').max(200),
  enabled: z.boolean().default(true),

  // Schedule
  frequency: z.enum(reportFrequencies),
  send_time: clockTimeSchema,
  /** For weekly reports. 0 is Sunday. */
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  day_of_month: z.number().int().min(1).max(MAX_DAY_OF_MONTH).nullable().default(null),
  period: z.enum(reportPeriods),

  dashboard_id: idSchema,
  /** A note to show above the dashboard. */
  message: z.string().trim().max(2000).nullable().default(null),

  recipients: z.array(recipientSchema).max(MAX_REPORT_RECIPIENTS).default([]),
};

/** Saving replaces the schedule and recipients too, so send the whole report. */
export const reportInputSchema = z
  .object(reportFields)
  .strict()
  .refine((value) => value.frequency !== 'weekly' || value.weekdays.length > 0, {
    message: 'Choose at least one day of the week',
    path: ['weekdays'],
  })
  .refine((value) => value.frequency !== 'monthly' || value.day_of_month !== null, {
    message: 'Choose a day of the month',
    path: ['day_of_month'],
  })
  .refine(
    (value) => new Set(value.recipients.map((recipient) => recipient.email)).size === value.recipients.length,
    { message: 'Each recipient can only be added once', path: ['recipients'] },
  );

/** For AI channels, which aren't allowed to touch recipients. Anything left out keeps its saved value. */
export const reportPatchSchema = z
  .object({
    name: reportFields.name,
    subject: reportFields.subject,
    frequency: reportFields.frequency,
    send_time: reportFields.send_time,
    weekdays: reportFields.weekdays,
    day_of_month: reportFields.day_of_month,
    period: reportFields.period,
    dashboard_id: reportFields.dashboard_id,
    message: reportFields.message,
  })
  .partial()
  .strict();

/** You can preview a report without recipients, but not save one. */
export const saveReportSchema = reportInputSchema.refine(
  (value) => value.recipients.some((recipient) => recipient.kind === 'to'),
  {
    message: 'Add at least one recipient',
    path: ['recipients'],
  },
);

export const reportEnabledSchema = z.object({ enabled: z.boolean() }).strict();

export const testReportSchema = z
  .object({ email: z.email('Enter a valid email address').trim().toLowerCase().max(254).optional() })
  .strict();

export type ReportInput = z.input<typeof reportInputSchema>;
export type ParsedReportInput = z.infer<typeof reportInputSchema>;

// Responses

export const reportRunSchema = z.object({
  id: z.string(),
  trigger: z.enum(reportRunTriggers),
  status: z.enum(reportRunStatuses),
  period_from: z.coerce.date().nullable(),
  period_to: z.coerce.date().nullable(),
  recipient_count: z.number(),
  error: z.string().nullable(),
  created_at: z.coerce.date(),
  finished_at: z.coerce.date().nullable(),
});

export const reportSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  subject: z.string(),
  enabled: z.boolean(),
  frequency: z.enum(reportFrequencies),
  send_time: z.string(),
  weekdays: z.array(z.number()),
  day_of_month: z.number().nullable(),
  period: z.enum(reportPeriods),
  recipients: z.array(z.object({ email: z.string(), kind: z.enum(recipientKinds) })),
  next_run_at: z.coerce.date().nullable(),
  last_run: reportRunSchema.nullable(),
  can_edit: z.boolean(),
  updated_at: z.coerce.date(),
});

export const reportDetailSchema = reportSummarySchema.extend({
  dashboard_id: z.string(),
  message: z.string().nullable(),
});

export const reportPreviewSchema = z.object({
  subject: z.string(),
  html: z.string(),
  period_label: z.string(),
  period_from: z.coerce.date(),
  period_to: z.coerce.date(),
  next_run_at: z.coerce.date().nullable(),
  warnings: z.array(z.string()),
});

// Can be used in the subject line, like {{period}}

export const reportVariables = [
  { key: 'period', label: 'Reporting period', example: '10 Nov – 16 Nov 2026' },
  { key: 'report_name', label: 'Report name', example: 'Daily production' },
  { key: 'organisation', label: 'Organisation', example: 'Acme Foods' },
] as const;

type ReportVariable = (typeof reportVariables)[number]['key'];

/** Leaves names it doesn't know as they are, so a typo shows up in the subject instead of vanishing. */
export function resolveReportText(text: string, values: Record<ReportVariable, string>) {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, name: string) =>
    name in values ? values[name as ReportVariable] : match,
  );
}

export type ReportRun = z.infer<typeof reportRunSchema>;
export type ReportSummary = z.infer<typeof reportSummarySchema>;
export type ReportDetail = z.infer<typeof reportDetailSchema>;
export type ReportPreview = z.infer<typeof reportPreviewSchema>;

// Schedule

/** Cron pattern for the schedule. Run it in the organisation's timezone, send_time is local. */
export function reportCronPattern(schedule: {
  frequency: ReportFrequency;
  send_time: string;
  weekdays: readonly number[];
  day_of_month: number | null;
}): string {
  const [hours = '0', minutes = '0'] = schedule.send_time.split(':');

  const time = `${Number(minutes)} ${Number(hours)}`;

  switch (schedule.frequency) {
    case 'daily':
      return `${time} * * *`;
    case 'weekly':
      return `${time} * * ${[...new Set(schedule.weekdays)].sort().join(',')}`;
    case 'monthly':
      return `${time} ${schedule.day_of_month ?? 1} * *`;
  }
}
