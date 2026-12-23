import { z } from 'zod';

import { idSchema, metricKeySchema, numericMetricValueSchema, timestampSchema } from './common';
import { ingestContextSchema } from './context';

const numericReadingSchema = z
  .object({
    metric_key: metricKeySchema,
    timestamp: timestampSchema,
    value_numeric: numericMetricValueSchema,
  })
  .strict();

const typedNumericReadingSchema = z
  .object({
    metric_key: metricKeySchema,
    timestamp: timestampSchema,
    value_type: z.literal('number'),
    value_numeric: numericMetricValueSchema,
  })
  .strict();

const stringReadingSchema = z
  .object({
    metric_key: metricKeySchema,
    timestamp: timestampSchema,
    value_type: z.literal('string'),
    value_text: z.string().max(10_000),
  })
  .strict();

const booleanReadingSchema = z
  .object({
    metric_key: metricKeySchema,
    timestamp: timestampSchema,
    value_type: z.literal('boolean'),
    value_boolean: z.boolean(),
  })
  .strict();

export const ingestTelemetrySchema = z
  .object({
    readings: z
      .array(
        z.union([numericReadingSchema, typedNumericReadingSchema, stringReadingSchema, booleanReadingSchema]),
      )
      .max(500)
      .default([]),
    /** Context changes (operator, grade…), sent only when they change. */
    context: ingestContextSchema.default([]),
  })
  .strict()
  .refine((value) => value.readings.length > 0 || value.context.length > 0, {
    message: 'Send readings or context',
  });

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
  /** Readings not stored: the device has no device, the device has no such reading, or a value of the wrong type. */
  skipped: z.number().int(),
  /** Context keys not stored: not on the device's template, or a value of the wrong type. */
  skipped_context: z.array(z.string()),
});

export type TelemetryReading = z.infer<typeof telemetryReadingSchema>;
export type IngestTelemetryResult = z.infer<typeof ingestTelemetryResultSchema>;
