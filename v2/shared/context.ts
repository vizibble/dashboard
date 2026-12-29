import { z } from 'zod';

import { metricKeySchema, timestampSchema } from './common';

/**
 * Context is things like operator, grade or target, which stay set on a device until they change.
 * They're template parameters with kind 'context'. Both the device and the dashboard can set them.
 * The latest time wins, and a time in the future is a planned change.
 */

export const contextDataTypes = ['string', 'number'] as const;

/** OEE looks these up by name, so don't rename them. */
export const oeeContextKeys = {
  target: 'target',
  idealRate: 'ideal_rate',
  countsPerUnit: 'counts_per_unit',
  /** Set on the job card. */
  rejected: 'rejected',
} as const;

/** `device` values stay until they change. `stop` and `reject` are filled in once per entry. */
export const recordedOn = ['device', 'stop', 'reject'] as const;

/** Losses and rejects are grouped by these, so don't rename them either. */
export const entryKeys = { stopReason: 'stop_reason', rejectReason: 'reject_reason' } as const;

/** Rejects are counted while the job runs, so we can't ask for them before it starts. */
export const canBeRequired = (key: { key: string; kind: string }) =>
  key.kind === 'context' && key.key !== oeeContextKeys.rejected;

export const contextValueSchema = z.union([z.string().trim().min(1).max(160), z.number().finite(), z.null()]);

const setValueSchema = z.object({ key: metricKeySchema, value: contextValueSchema }).strict();

export const entryValuesSchema = z.array(setValueSchema).max(50);

/** Leave out `at` for now. Use a past time to fix a mistake, or a future one to plan ahead. */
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

export const contextKeySchema = z.object({
  id: z.string(),
  key: z.string(),
  label: z.string(),
  data_type: z.enum(contextDataTypes),
  /** Picked from one of the organisation's lists instead of typed. */
  uses_list: z.boolean(),
  /** Setting a new value ends the current job and starts another. */
  starts_job: z.boolean(),
  /** Id of the list key that fills this one in. Picking an item can set its target, for example. */
  filled_by: z.string().nullable(),
});

/** The same key, plus what one template says about it. */
export const templateKeySchema = contextKeySchema.extend({
  /** You can't start the job, or save the stop or reject, without it. */
  required: z.boolean(),
});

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

/** `changes` only covers the period asked for, newest first. */
export const deviceContextSchema = z.object({
  current: z.array(
    templateKeySchema.extend({
      value: z.union([z.string(), z.number(), z.null()]),
      since: z.coerce.date().nullable(),
    }),
  ),
  changes: z.array(contextChangeSchema),
  /** The keys to ask for on a stop and on a reject. */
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
