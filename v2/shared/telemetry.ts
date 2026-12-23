import { z } from 'zod';

import { idSchema, metricKeySchema, numericMetricValueSchema, timestampSchema } from './common';

const MAX_VALUES = 500;

/**
 * What a device sends: one entry per moment, with every value it has for that moment by key. The device's
 * template says which keys are readings and which are context (operator, grade…), and their types.
 * Context is sent only when it changes; null clears it.
 */
export const ingestTelemetrySchema = z
  .array(
    z
      .object({
        at: timestampSchema,
        values: z
          .record(
            metricKeySchema,
            z.union([numericMetricValueSchema, z.string().max(10_000), z.boolean(), z.null()]),
          )
          .refine((values) => Object.keys(values).length > 0, { message: 'Send at least one value' }),
      })
      .strict(),
  )
  .min(1)
  .max(MAX_VALUES)
  .refine(
    (entries) => entries.reduce((total, entry) => total + Object.keys(entry.values).length, 0) <= MAX_VALUES,
    { message: `Send at most ${MAX_VALUES} values at once` },
  );

export const telemetryQuerySchema = z
  .object({
    device_id: idSchema.optional(),
    metric_key: metricKeySchema.optional(),
    from: timestampSchema.optional(),
    to: timestampSchema.optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(200),
  })
  .strict()
  .refine(({ from, to }) => !from || !to || new Date(from).getTime() <= new Date(to).getTime(), {
    message: '`from` must be earlier than or equal to `to`',
  });

export type IngestTelemetryInput = z.infer<typeof ingestTelemetrySchema>;
export type TelemetryQuery = z.infer<typeof telemetryQuerySchema>;

// Responses

export const telemetryReadingSchema = z.object({
  device_id: z.string(),
  metric_key: z.string(),
  timestamp: z.coerce.date(),
  value_numeric: z.string().nullable(),
  value_text: z.string().nullable(),
  value_boolean: z.boolean().nullable(),
});

export const ingestTelemetryResultSchema = z.object({
  accepted: z.number().int(),
  /** Readings not stored: the template has no such key, or the value is empty or of the wrong type. */
  skipped: z.number().int(),
  /** Context keys not stored: a value of the wrong type. */
  skipped_context: z.array(z.string()),
});

export type TelemetryReading = z.infer<typeof telemetryReadingSchema>;
export type IngestTelemetryResult = z.infer<typeof ingestTelemetryResultSchema>;
