import { z } from 'zod';

import { idSchema, timestampSchema } from './common';
import { entryValueSchema, entryValuesSchema, templateKeySchema } from './context';

/**
 * A job is what to make; its runs are when a device made it. The operator, item, target and so on aren't
 * stored on a run, they're the device's context while it runs. Rejects are entries with a time.
 */

export const jobStatuses = ['planned', 'running', 'paused', 'done'] as const;

export type JobStatus = (typeof jobStatuses)[number];

const newJobSchema = z
  .object({
    device_id: idSchema,
    values: entryValuesSchema,
    /** Now, if left out. In the future, the job is only planned. */
    starts_at: timestampSchema.optional(),
    /** A job added afterwards has one; a running job does not. */
    ends_at: timestampSchema.nullable().optional(),
  })
  .strict()
  .refine((job) => !job.ends_at || !job.starts_at || new Date(job.ends_at) > new Date(job.starts_at), {
    message: 'A job must end after it starts.',
  });

/** Saved together: all of them, or none when one is refused. */
export const createJobsSchema = z.object({ jobs: z.array(newJobSchema).min(1).max(200) }).strict();

/** Starts a planned job or resumes a paused one. */
export const startJobSchema = z
  .object({
    /** Now, if left out. */
    at: timestampSchema.optional(),
    /** Another device than the one it is planned or was made on. */
    device_id: idSchema.optional(),
  })
  .strict();

/** Changes a job that has not started. */
export const updateJobSchema = z
  .object({
    device_id: idSchema.optional(),
    planned_start: timestampSchema.optional(),
    planned_end: timestampSchema.nullable().optional(),
    values: entryValuesSchema.optional(),
  })
  .strict();

/** Set `ended_at` to end the run, or null to reopen it. */
export const updateJobRunSchema = z
  .object({
    ended_at: timestampSchema.nullable().optional(),
    /** Ends the run but keeps the job open, to resume later. */
    paused: z.boolean().optional(),
    /** For fixing a wrong start time. */
    started_at: timestampSchema.optional(),
    values: entryValuesSchema.optional(),
    /** When the new values start. Leave it out to correct what was entered before. */
    at: timestampSchema.optional(),
  })
  .strict();

/** Takes back jobs someone just started, resumed or planned. */
export const undoJobsSchema = z
  .object({
    job_ids: z.array(idSchema).min(1).max(200),
    /** Runs that starting them had ended. */
    reopen_run_ids: z.array(idSchema).max(200).default([]),
  })
  .strict();

/** Undo is for a slip just made. Later, a job is corrected or deleted instead. */
export const UNDO_MINUTES = 10;

export const createRejectSchema = z
  .object({
    quantity: z.number().positive().finite(),
    /** Answers to the template's reject questions: the reason, the defect and so on. */
    values: entryValuesSchema.default([]),
    /** Who made them, if more than one operator worked on the run. */
    operator: z.string().trim().max(120).nullable().optional(),
    /** Now, if left out. */
    at: timestampSchema.optional(),
  })
  .strict();

const day = z.iso.date();

/** Without `from` and `to`: every open job, and the last finished one of each device. */
export const jobListQuerySchema = z
  .object({
    device_id: idSchema.optional(),
    from: timestampSchema.optional(),
    to: timestampSchema.optional(),
  })
  .refine((query) => (query.from === undefined) === (query.to === undefined), {
    message: 'Give both from and to, or neither.',
  });

export const jobScheduleQuerySchema = z.object({
  /** A production day of the organisation; today, if left out. */
  date: day.optional(),
  days: z.coerce.number().int().min(1).max(7).default(1),
});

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

/** Every key on the template, including ones nobody filled in. */
const jobValuesSchema = z.array(templateKeySchema.extend({ value: valueSchema }));

export const jobRunSchema = z.object({
  id: z.string(),
  device_id: z.string(),
  device_name: z.string(),
  started_at: z.coerce.date(),
  ended_at: z.coerce.date().nullable(),
  values: jobValuesSchema,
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
});

export const jobSchema = z.object({
  id: z.string(),
  status: z.enum(jobStatuses),
  /** Of its latest run, or where it is planned. */
  device_id: z.string(),
  device_name: z.string(),
  planned_start: z.coerce.date().nullable(),
  planned_end: z.coerce.date().nullable(),
  created_by: z.string().nullable(),
  /** Of its latest run, or as planned. */
  values: jobValuesSchema,
  /** Oldest first. */
  runs: z.array(jobRunSchema),
});

export const jobScheduleSchema = z.object({
  /** The first production day shown, and today's, as YYYY-MM-DD in the organisation's time. */
  date: day,
  today: day,
  timezone: z.string(),
  from: z.coerce.date(),
  to: z.coerce.date(),
  /** Empty when the organisation has none: the whole day counts. */
  shifts: z.array(z.object({ name: z.string(), from: z.coerce.date(), to: z.coerce.date() })),
  jobs: z.array(jobSchema),
});

export type CreateJobsInput = z.infer<typeof createJobsSchema>;
export type NewJob = CreateJobsInput['jobs'][number];
export type StartJobInput = z.infer<typeof startJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
export type UpdateJobRunInput = z.infer<typeof updateJobRunSchema>;
export type UndoJobsInput = z.input<typeof undoJobsSchema>;
export type CreateRejectInput = z.input<typeof createRejectSchema>;
export type Job = z.infer<typeof jobSchema>;
export type JobRun = z.infer<typeof jobRunSchema>;
export type JobSchedule = z.infer<typeof jobScheduleSchema>;
