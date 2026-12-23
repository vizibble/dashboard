import { z } from 'zod';

export const nameSchema = z.string().trim().min(1).max(160);

export const descriptionSchema = z.string().trim().max(2000).nullable();

export const idSchema = z.uuid();

export const metricKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/);

export const timestampSchema = z.iso.datetime();

/** `increase` is "change over period": what a running total (meter, stroke counter) went up by. */
export const aggregations = ['latest', 'raw', 'avg', 'min', 'max', 'sum', 'count', 'increase'] as const;

export const numericMetricValueSchema = z
  .number()
  .max(1e20)
  .min(-1e20)
  .refine((value) => Number(value.toFixed(10)) === value, {
    message: 'Numeric values support at most 10 decimal places',
  })
  .refine((value) => Math.abs(value) < 1e20, {
    message: 'Numeric value is out of range',
  });
