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

export const contextValueSchema = z.union([z.string().trim().min(1).max(160), z.number().finite(), z.null()]);

/** One or more keys set at once, now or at `at` (past to correct, future to plan). */
export const setContextSchema = z
  .object({
    values: z
      .array(z.object({ key: metricKeySchema, value: contextValueSchema }).strict())
      .min(1)
      .max(50),
    at: timestampSchema.optional(),
  })
  .strict();

/** Context sent by a device with its readings; `timestamp` defaults to when it arrives. */
export const ingestContextSchema = z
  .array(
    z
      .object({ key: metricKeySchema, value: contextValueSchema, timestamp: timestampSchema.optional() })
      .strict(),
  )
  .max(50);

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
    contextKeySchema.extend({
      value: z.union([z.string(), z.number(), z.null()]),
      since: z.coerce.date().nullable(),
    }),
  ),
  changes: z.array(contextChangeSchema),
});

export const ingestContextResultSchema = z.object({
  accepted: z.number().int(),
  /** Keys the device's template does not have, or values of the wrong type. */
  skipped: z.array(z.string()),
});

export type ContextDataType = (typeof contextDataTypes)[number];
export type SetContextInput = z.infer<typeof setContextSchema>;
export type IngestContextInput = z.infer<typeof ingestContextSchema>;
export type ContextKey = z.infer<typeof contextKeySchema>;
export type ContextChange = z.infer<typeof contextChangeSchema>;
export type DeviceContext = z.infer<typeof deviceContextSchema>;
