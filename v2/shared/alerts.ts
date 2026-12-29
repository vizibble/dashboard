import { z } from 'zod';

import { idSchema, metricKeySchema, nameSchema } from './common';

// Vocabulary

/** Instant checks every new reading. The rest check once the hour, day or week is over. */
export const alertFrequencies = ['instant', 'hourly', 'daily', 'weekly'] as const;

/** What we compare with the limit: the newest reading, or a summary of the period. */
export const alertCalculations = ['latest', 'avg', 'min', 'max', 'sum'] as const;

export const alertLimitOperators = ['above', 'at_or_above', 'below', 'at_or_below'] as const;

/** `changed` fires when a job detail (item, operator...) gets a new value. The rest need a limit. */
export const alertOperators = [...alertLimitOperators, 'changed'] as const;

export const alertStatuses = ['ok', 'firing'] as const;

export const alertEventKinds = ['triggered', 'resolved'] as const;

export type AlertFrequency = (typeof alertFrequencies)[number];
export type AlertCalculation = (typeof alertCalculations)[number];
export type AlertOperator = (typeof alertOperators)[number];
export type AlertLimitOperator = (typeof alertLimitOperators)[number];
export type AlertEventKind = (typeof alertEventKinds)[number];

export const MAX_ALERT_RECIPIENTS = 50;

/** Used when nobody picked a calculation. */
export function defaultCalculation(frequency: AlertFrequency): AlertCalculation {
  return frequency === 'instant' ? 'latest' : 'avg';
}

/** Every alert check goes through here, so they can't disagree about what "above" means. */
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
 * Things we work out ourselves but alert on like any reading: minutes since the device last sent
 * data, and minutes since it stopped (going by the template's running rule). Only shift time counts.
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
  adds_up: false,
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
  /** Empty means every device in the organisation. */
  sources: z.array(sourceSchema).max(50),
  metric_key: metricKeySchema,
  operator: z.enum(alertOperators),
  /** Null for `changed`, there's no limit to compare with. */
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
 * `changed` has no limit and is always instant. Instant alerts look at the latest reading,
 * the others need a summary of their period.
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

/** You can preview an alert without recipients, but not save one. */
export const saveAlertSchema = alertInputSchema.refine((value) => value.recipients.length > 0, {
  message: 'Add at least one recipient',
  path: ['recipients'],
});

/**
 * For AI channels, which aren't allowed to touch recipients. Anything left out keeps its saved value.
 * Check the merged result with saveAlertSchema before saving.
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
  /** The new value, when the alert watches a job detail. */
  text: z.string().nullable(),
  threshold: z.number().nullable(),
  /** The hour, day or week that was checked. Null for instant alerts. */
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
  /** How many devices are alerting right now. */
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

/** How the draft would do against current data, plus the email it would send. */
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
 * e.g. "Daily average Oven temperature is above 200 °C", or "Item changes".
 * The app, emails and AI channels all use this so the wording stays the same.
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

/** For alert lists, which only have the metric key and not its label or unit. */
export function alertCondition(alert: DescribedRule & Pick<AlertSummary, 'metric_key'>) {
  return describeAlertCondition(
    alert,
    deviceStateMetric(alert.metric_key) ?? { label: alert.metric_key, unit: null },
  );
}
