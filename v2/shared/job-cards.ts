import { z } from 'zod';

import { idSchema, timestampSchema } from './common';
import { entryValueSchema, entryValuesSchema, templateKeySchema } from './context';

/**
 * A job card: a job on one device from its start to its end. Its values (operator, item, target…)
 * are the device's context during the job; rejects are recorded as dated entries.
 */

export const createJobCardSchema = z
  .object({
    device_id: idSchema,
    /** Defaults to now. */
    started_at: timestampSchema.optional(),
    values: entryValuesSchema,
    /** The paused job this one carries on. */
    continues: idSchema.optional(),
  })
  .strict();

/** Changes values, or ends the job (`ended_at`; null reopens it). */
export const updateJobCardSchema = z
  .object({
    ended_at: timestampSchema.nullable().optional(),
    /** Corrects when the job started. */
    started_at: timestampSchema.optional(),
    values: entryValuesSchema.optional(),
    /** When the values change during the job. Without it they correct what was entered. */
    at: timestampSchema.optional(),
    paused: z.boolean().optional(),
    remaining: z.number().nonnegative().finite().nullable().optional(),
  })
  .strict();

export const createRejectSchema = z
  .object({
    quantity: z.number().positive().finite(),
    /** The reject keys of the device's template: the reason, the defect… */
    values: entryValuesSchema.default([]),
    /** Who made them, when the job had several operators. */
    operator: z.string().trim().max(120).nullable().optional(),
    /** Defaults to now. */
    at: timestampSchema.optional(),
  })
  .strict();

// Responses

const valueSchema = z.union([z.string(), z.number(), z.null()]);

/**
 * A job's rejects. People's entries explain the device's count rather than add to it, so the same
 * pieces are never counted twice; more entries than the device counted means it missed some.
 */
export const rejectedCount = (device: number, entries: { quantity: number }[]) =>
  Math.max(
    device,
    entries.reduce((total, entry) => total + entry.quantity, 0),
  );

export const jobCardSchema = z.object({
  id: z.string(),
  device_id: z.string(),
  device_name: z.string(),
  started_at: z.coerce.date(),
  ended_at: z.coerce.date().nullable(),
  created_by: z.string().nullable(),
  paused: z.boolean(),
  remaining: z.number().nullable(),
  /** Entries made by people; see `rejectedCount` for how they meet the device's count. */
  rejects: z.array(
    z.object({
      id: z.string(),
      at: z.coerce.date(),
      quantity: z.number(),
      values: z.array(entryValueSchema),
      operator: z.string().nullable(),
      by: z.string().nullable(),
    }),
  ),
  /** What was set during the job, oldest first; `by` is null when the device sent it. */
  changes: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: valueSchema,
      at: z.coerce.date(),
      by: z.string().nullable(),
    }),
  ),
  /** Every key of the device's template, empty when not filled. */
  values: z.array(templateKeySchema.extend({ value: valueSchema })),
});

export type CreateJobCardInput = z.infer<typeof createJobCardSchema>;
export type UpdateJobCardInput = z.infer<typeof updateJobCardSchema>;
export type CreateRejectInput = z.input<typeof createRejectSchema>;
export type JobCard = z.infer<typeof jobCardSchema>;
