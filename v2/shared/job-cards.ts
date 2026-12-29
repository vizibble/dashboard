import { z } from 'zod';

import { idSchema, timestampSchema } from './common';
import { entryValueSchema, entryValuesSchema, templateKeySchema } from './context';

/**
 * One job on one device, from start to end. The operator, item, target and so on aren't stored
 * separately, they're the device's context while the job runs. Rejects are entries with a time.
 */

export const createJobCardSchema = z
  .object({
    device_id: idSchema,
    /** Now, if left out. */
    started_at: timestampSchema.optional(),
    values: entryValuesSchema,
    /** The paused job this one picks up from. */
    continues: idSchema.optional(),
  })
  .strict();

/** Set `ended_at` to end the job, or null to reopen it. */
export const updateJobCardSchema = z
  .object({
    ended_at: timestampSchema.nullable().optional(),
    /** For fixing a wrong start time. */
    started_at: timestampSchema.optional(),
    values: entryValuesSchema.optional(),
    /** When the new values start. Leave it out to correct what was entered before. */
    at: timestampSchema.optional(),
    paused: z.boolean().optional(),
    remaining: z.number().nonnegative().finite().nullable().optional(),
  })
  .strict();

export const createRejectSchema = z
  .object({
    quantity: z.number().positive().finite(),
    /** Answers to the template's reject questions: the reason, the defect and so on. */
    values: entryValuesSchema.default([]),
    /** Who made them, if more than one operator worked on the job. */
    operator: z.string().trim().max(120).nullable().optional(),
    /** Now, if left out. */
    at: timestampSchema.optional(),
  })
  .strict();

// Responses

const valueSchema = z.union([z.string(), z.number(), z.null()]);

/**
 * People log rejects to explain the device's count, so adding the two would count pieces twice.
 * If people logged more than the device did, the device missed some and we use their number.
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
  /** Only what people logged. See rejectedCount for how this fits with the device's count. */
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
  /** Oldest first. `by` is null if the device sent it. */
  changes: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: valueSchema,
      at: z.coerce.date(),
      by: z.string().nullable(),
    }),
  ),
  /** Every key on the template, including ones nobody filled in. */
  values: z.array(templateKeySchema.extend({ value: valueSchema })),
});

export type CreateJobCardInput = z.infer<typeof createJobCardSchema>;
export type UpdateJobCardInput = z.infer<typeof updateJobCardSchema>;
export type CreateRejectInput = z.input<typeof createRejectSchema>;
export type JobCard = z.infer<typeof jobCardSchema>;
