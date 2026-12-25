import { z } from 'zod';

import { idSchema, metricKeySchema, nameSchema } from './common';

// Vocabulary

/** How often an alert is checked: on every new reading, or once per finished hour, day or week. */
export const alertFrequencies = ['instant', 'hourly', 'daily', 'weekly'] as const;

/** What is compared with the limit: the newest reading, or a summary of the period. */
export const alertCalculations = ['latest', 'avg', 'min', 'max', 'sum'] as const;

export const alertLimitOperators = ['above', 'at_or_above', 'below', 'at_or_below'] as const;

/** `changed` watches a job detail (item, operator…) for a new value; the others compare a reading with a limit. */
export const alertOperators = [...alertLimitOperators, 'changed'] as const;

export const alertStatuses = ['ok', 'firing'] as const;

export const alertEventKinds = ['triggered', 'resolved'] as const;

export type AlertFrequency = (typeof alertFrequencies)[number];
export type AlertCalculation = (typeof alertCalculations)[number];
export type AlertOperator = (typeof alertOperators)[number];
export type AlertLimitOperator = (typeof alertLimitOperators)[number];
export type AlertEventKind = (typeof alertEventKinds)[number];

export const MAX_ALERT_RECIPIENTS = 50;

/** The calculation an alert uses when it is not chosen: instant alerts read the newest value. */
export function defaultCalculation(frequency: AlertFrequency): AlertCalculation {
  return frequency === 'instant' ? 'latest' : 'avg';
}

/** Whether `value` meets the condition. The single definition used by every check. */
export function meetsCondition(value: number, operator: AlertLimitOperator, threshold: number) {
  switch (operator) {
    case 'above':
      return value > threshold;
    case 'at_or_above':
      return value >= threshold;
    case 'below':
      return value < threshold;
    case 'at_or_below':
      return value <= threshold;
  }
}

/**
 * What the system itself measures about a device, watched like a reading: the minutes since it
 * last sent data, or since it stopped (by its template's running rule). Counted within the shift.
 */
export const deviceStateMetrics = [
  { key: 'minutes_without_data', label: 'Minutes without data' },
  { key: 'minutes_stopped', label: 'Minutes stopped' },
].map((metric) => ({
  ...metric,
  unit: 'min',
  symbol: null,
  data_type: 'number' as const,
  is_counter: false,
}));

export const deviceStateMetric = (key: string | null) =>
  deviceStateMetrics.find((metric) => metric.key === key);

// Input

const sourceSchema = z
  .object({
    device_id: idSchema.nullable().optional(),
    location_id: idSchema.nullable().optional(),
    template_id: idSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => [value.device_id, value.location_id, value.template_id].filter(Boolean).length === 1, {
    message: 'Each source is exactly one device, location or template',
  });

const recipientsSchema = z
  .array(z.email('Enter a valid email address').trim().toLowerCase().max(254))
  .max(MAX_ALERT_RECIPIENTS)
  .refine((recipients) => new Set(recipients).size === recipients.length, {
    message: 'Each recipient can only be added once',
  });

const ruleFields = {
  name: nameSchema,
  enabled: z.boolean(),
  /** Empty = every device in the organisation. */
  sources: z.array(sourceSchema).max(50),
  metric_key: metricKeySchema,
  operator: z.enum(alertOperators),
  /** Null for `changed`, which has no limit. */
  threshold: z.number().finite().nullable(),
  frequency: z.enum(alertFrequencies),
  calculation: z.enum(alertCalculations),
};

type RuleShape = {
  operator: AlertOperator;
  threshold: number | null;
  frequency: AlertFrequency;
  calculation: AlertCalculation;
};

/**
 * A limit goes with every operator but `changed`, which is always instant. An instant alert reads the
 * newest value; an alert checked per period summarises that period.
 */
function refineRule<T extends RuleShape, I>(schema: z.ZodType<T, I>) {
  return schema
    .refine((value) => (value.operator === 'changed') === (value.threshold === null), {
      message: 'Enter a limit',
      path: ['threshold'],
    })
    .refine((value) => value.operator !== 'changed' || value.frequency === 'instant', {
      message: 'Alerts on a change are always instant',
      path: ['frequency'],
    })
    .refine((value) => (value.frequency === 'instant') === (value.calculation === 'latest'), {
      message: 'Instant alerts use the latest reading; other alerts use a summary of the period',
      path: ['calculation'],
    });
}

export const alertInputSchema = refineRule(
  z
    .object({
      ...ruleFields,
      enabled: ruleFields.enabled.default(true),
      sources: ruleFields.sources.default([]),
      operator: ruleFields.operator.default('above'),
      threshold: ruleFields.threshold.default(null),
      frequency: ruleFields.frequency.default('instant'),
      calculation: ruleFields.calculation.default('latest'),
      recipients: recipientsSchema.default([]),
    })
    .strict(),
);

/** Saved alerts need someone to tell; a preview doesn't. */
export const saveAlertSchema = alertInputSchema.refine((value) => value.recipients.length > 0, {
  message: 'Add at least one recipient',
  path: ['recipients'],
});

/**
 * A partial edit for callers that must not touch recipients (AI channels). Anything omitted
 * keeps its saved value; the merged result is checked with saveAlertSchema.
 */
export const alertPatchSchema = z.object(ruleFields).partial().strict();

export const alertEnabledSchema = z.object({ enabled: z.boolean() }).strict();

export type AlertInput = z.input<typeof alertInputSchema>;
export type ParsedAlertInput = z.infer<typeof alertInputSchema>;
export type AlertSource = z.infer<typeof sourceSchema>;

// Responses

export const alertEventSchema = z.object({
  id: z.string(),
  kind: z.enum(alertEventKinds),
  device_id: z.string().nullable(),
  device_name: z.string(),
  value: z.number().nullable(),
  /** The new value of a watched job detail. */
  text: z.string().nullable(),
  threshold: z.number().nullable(),
  /** The finished hour, day or week a periodic alert judged. */
  period_from: z.coerce.date().nullable(),
  period_to: z.coerce.date().nullable(),
  occurred_at: z.coerce.date(),
  notified_at: z.coerce.date().nullable(),
});

export const alertSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  metric_key: z.string(),
  operator: z.enum(alertOperators),
  threshold: z.number().nullable(),
  frequency: z.enum(alertFrequencies),
  calculation: z.enum(alertCalculations),
  recipient_count: z.number(),
  /** Devices alerting right now. */
  firing_count: z.number(),
  last_triggered_at: z.coerce.date().nullable(),
  can_edit: z.boolean(),
  updated_at: z.coerce.date(),
});

export const alertDetailSchema = alertSummarySchema.extend({
  sources: z.array(
    z.object({
      device_id: z.string().nullable(),
      location_id: z.string().nullable(),
      template_id: z.string().nullable(),
    }),
  ),
  recipients: z.array(z.string()),
});

/** A draft checked against current data, with the email it would send. */
export const alertPreviewSchema = z.object({
  subject: z.string(),
  html: z.string(),
  devices: z.array(
    z.object({
      device_id: z.string(),
      device_name: z.string(),
      value: z.number().nullable(),
      text: z.string().nullable(),
      meets_condition: z.boolean(),
    }),
  ),
});

export type AlertEvent = z.infer<typeof alertEventSchema>;
export type AlertSummary = z.infer<typeof alertSummarySchema>;
export type AlertDetail = z.infer<typeof alertDetailSchema>;
export type AlertPreview = z.infer<typeof alertPreviewSchema>;

// Wording

const OPERATOR_WORDS: Record<AlertLimitOperator, string> = {
  above: 'is above',
  at_or_above: 'is at or above',
  below: 'is below',
  at_or_below: 'is at or below',
};

const CALCULATION_WORDS: Record<AlertCalculation, string> = {
  latest: '',
  avg: 'average ',
  min: 'lowest ',
  max: 'highest ',
  sum: 'total ',
};

const FREQUENCY_WORDS: Record<AlertFrequency, string> = {
  instant: '',
  hourly: 'Hourly ',
  daily: 'Daily ',
  weekly: 'Weekly ',
};

type DescribedRule = Pick<AlertSummary, 'operator' | 'threshold' | 'frequency' | 'calculation'>;

/**
 * "Daily average Oven temperature is above 200 °C": the one way a rule is described, in the
 * app, in emails and to AI channels. A change reads "Item changes".
 */
export function describeAlertCondition(rule: DescribedRule, metric: { label: string; unit: string | null }) {
  const unit = metric.unit ? ` ${metric.unit}` : '';

  const prefix = `${FREQUENCY_WORDS[rule.frequency]}${CALCULATION_WORDS[rule.calculation]}`;

  const text = `${prefix}${metric.label}`;

  const subject = `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

  return rule.operator === 'changed'
    ? `${subject} changes`
    : `${subject} ${OPERATOR_WORDS[rule.operator]} ${rule.threshold}${unit}`;
}

/** "Average temperature is above 80", from what an alert list knows. */
export function alertCondition(alert: DescribedRule & Pick<AlertSummary, 'metric_key'>) {
  return describeAlertCondition(
    alert,
    deviceStateMetric(alert.metric_key) ?? { label: alert.metric_key, unit: null },
  );
}
