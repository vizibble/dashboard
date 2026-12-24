import { z } from 'zod';

import { metricKeySchema, timestampSchema } from './common';

/**
 * Context: values like operator, grade or target that hold on a device until they change.
 * They are template parameters of kind 'context'. The device and the dashboard both set them;
 * a later time wins, and a future time is a planned change.
 */

export const contextDataTypes = ['string', 'number'] as const;

/** OEE reads these built-in keys by name. */
export const oeeContextKeys = {
  target: 'target',
  idealRate: 'ideal_rate',
  countsPerUnit: 'counts_per_unit',
  /** Rejects of a job, set on its job card. */
  rejected: 'rejected',
} as const;

/**
 * Where a key is filled in: on the device, holding until it changes, or once on each stop or reject entry.
 */
export const recordedOn = ['device', 'stop', 'reject'] as const;

/** Losses and rejects are added up by these built-in keys. */
export const entryKeys = { stopReason: 'stop_reason', rejectReason: 'reject_reason' } as const;

/** Whether a template can make this key required. Rejects are counted during a job, so never at its start. */
export const canBeRequired = (key: { key: string; kind: string }) =>
  key.kind === 'context' && key.key !== oeeContextKeys.rejected;

export const contextValueSchema = z.union([z.string().trim().min(1).max(160), z.number().finite(), z.null()]);

const setValueSchema = z.object({ key: metricKeySchema, value: contextValueSchema }).strict();

/** The keys of one stop or reject entry. */
export const entryValuesSchema = z.array(setValueSchema).max(50);

/** One or more keys set at once, now or at `at` (past to correct, future to plan). */
export const setContextSchema = z
  .object({
    values: z.array(setValueSchema).min(1).max(50),
    at: timestampSchema.optional(),
  })
  .strict();

export const contextHistoryQuerySchema = z.object({
  from: timestampSchema.optional(),
  to: timestampSchema.optional(),
});

// Responses

/** A context parameter of a template. */
export const contextKeySchema = z.object({
  id: z.string(),
  key: z.string(),
  label: z.string(),
  data_type: z.enum(contextDataTypes),
  /** Picked from the organisation's list instead of typed. */
  uses_list: z.boolean(),
  /** A new value ends the running job and starts the next. */
  starts_job: z.boolean(),
  /** Id of the list key whose chosen entry sets this one. */
  filled_by: z.string().nullable(),
});

/** A key as one template uses it. */
export const templateKeySchema = contextKeySchema.extend({
  /** A job can't start, nor a stop or reject be saved, without it. */
  required: z.boolean(),
});

/** What was filled in on a stop or reject entry. */
export const entryValueSchema = z.object({
  key: z.string(),
  label: z.string(),
  value: z.union([z.string(), z.number()]),
});

export const contextChangeSchema = z.object({
  id: z.string(),
  key: z.string(),
  label: z.string(),
  at: z.coerce.date(),
  value: z.union([z.string(), z.number(), z.null()]),
  source: z.enum(['device', 'user']),
  set_by: z.string().nullable(),
});

/** The device's keys with their value now, plus its changes in the asked period, newest first. */
export const deviceContextSchema = z.object({
  current: z.array(
    templateKeySchema.extend({
      value: z.union([z.string(), z.number(), z.null()]),
      since: z.coerce.date().nullable(),
    }),
  ),
  changes: z.array(contextChangeSchema),
  /** What is asked on a stop, and on a reject entry. */
  stop: z.array(templateKeySchema),
  reject: z.array(templateKeySchema),
});

export type ContextDataType = (typeof contextDataTypes)[number];
export type SetContextInput = z.infer<typeof setContextSchema>;
export type RecordedOn = (typeof recordedOn)[number];
export type ContextKey = z.infer<typeof contextKeySchema>;
export type TemplateKey = z.infer<typeof templateKeySchema>;
export type EntryValue = z.infer<typeof entryValueSchema>;
export type ContextChange = z.infer<typeof contextChangeSchema>;
export type DeviceContext = z.infer<typeof deviceContextSchema>;
