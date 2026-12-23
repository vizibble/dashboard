import { z } from 'zod';

import { idSchema, timestampSchema } from './common';
import { timeRanges } from './dashboards';

const text = (max: number) => z.string().trim().min(1).max(max);

// Stop reasons and stops

export const createStopReasonSchema = z
  .object({
    name: text(80),
    /** Lunch, maintenance…: time stopped for it doesn't lower availability. */
    planned: z.boolean().optional(),
  })
  .strict();

export const updateStopReasonSchema = createStopReasonSchema;

export const stopReasonSchema = z.object({ id: z.string(), name: z.string(), planned: z.boolean() });

export const createStopSchema = z
  .object({
    reason_id: idSchema,
    starts_at: timestampSchema,
    ends_at: timestampSchema,
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const updateStopSchema = createStopSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const stopSchema = z.object({
  id: z.string(),
  reason_id: z.string(),
  reason: z.string(),
  planned: z.boolean(),
  starts_at: z.coerce.date(),
  ends_at: z.coerce.date(),
  note: z.string().nullable(),
});

// Activity: running / idle / off, output, stops and OEE of one device

export const activityQuerySchema = z.object({
  time_range: z.enum(timeRanges).default('today'),
  from: timestampSchema.optional(),
  to: timestampSchema.optional(),
});

export const deviceStates = ['running', 'idle', 'off'] as const;

export type DeviceState = (typeof deviceStates)[number];

const ratio = z.number().nullable();

export const activitySchema = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
  /** False until the device's template has a running rule. */
  has_rule: z.boolean(),
  periods: z.array(z.object({ state: z.enum(deviceStates), from: z.coerce.date(), to: z.coerce.date() })),
  /** Seconds. `planned` is shift time (all of it without shifts). */
  totals: z.object({ running: z.number(), idle: z.number(), off: z.number(), planned: z.number() }),
  /** Units made while running in shift time; null when the rule isn't a counter. */
  produced: z.number().nullable(),
  /** Units made in the whole range, shift time or not; progress against a target. */
  made: z.number().nullable(),
  /** Units rejected in shift time, from the template's reject counter; null without one. */
  rejected: z.number().nullable(),
  /** Rejects by the reason recorded; "No reason" includes totals sent by the machine. */
  rejects_by_reason: z.array(z.object({ reason: z.string(), quantity: z.number() })),
  oee: z.object({ availability: ratio, performance: ratio, quality: ratio, oee: ratio }),
  /** Stops of 5 minutes or more in shift time, with the recorded stop if there is one. */
  stops: z.array(
    z.object({
      state: z.enum(['idle', 'off']),
      from: z.coerce.date(),
      to: z.coerce.date(),
      stop: stopSchema.nullable(),
    }),
  ),
  /** Stopped seconds in shift time per reason ("No reason" when none was recorded). */
  losses: z.array(z.object({ reason: z.string(), seconds: z.number() })),
  /** Running time and output per value of each text context key ("Not set" when empty), overtime included. */
  by_context: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: z.string(),
      running: z.number(),
      produced: z.number().nullable(),
      /** Rejects of the jobs in the range, by their time inside it; "Shared job" when nobody can be named. */
      rejected: z.number(),
    }),
  ),
});

export type StopReason = z.infer<typeof stopReasonSchema>;
export type CreateStopReasonInput = z.input<typeof createStopReasonSchema>;
export type UpdateStopReasonInput = z.infer<typeof updateStopReasonSchema>;
export type Stop = z.infer<typeof stopSchema>;
export type CreateStopInput = z.infer<typeof createStopSchema>;
export type UpdateStopInput = z.infer<typeof updateStopSchema>;
export type Activity = z.infer<typeof activitySchema>;
