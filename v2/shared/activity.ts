import { z } from 'zod';

import { timestampSchema } from './common';
import { entryValueSchema, entryValuesSchema } from './context';
import { timeRanges } from './dashboards';

// Stops

export const createStopSchema = z
  .object({
    /** Answers to the template's stop questions: the reason, who fixed it and so on. */
    values: entryValuesSchema,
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
  reason: z.string().nullable(),
  values: z.array(entryValueSchema),
  starts_at: z.coerce.date(),
  ends_at: z.coerce.date(),
  note: z.string().nullable(),
});

// Activity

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
  /** False if nobody has set a running rule on the template yet. */
  has_rule: z.boolean(),
  periods: z.array(z.object({ state: z.enum(deviceStates), from: z.coerce.date(), to: z.coerce.date() })),
  /** All in seconds. `planned` is shift time, or the whole range if there are no shifts. */
  totals: z.object({ running: z.number(), idle: z.number(), off: z.number(), planned: z.number() }),
  /** Made while running during shifts. Null if we can't work out output. */
  produced: z.number().nullable(),
  /** Made in the whole range, in or out of shifts. Use this one against a target. */
  made: z.number().nullable(),
  /** Rejected during shifts. Null if the template has no reject counter. */
  rejected: z.number().nullable(),
  /** "No reason" also covers totals the device sent, since those come without a reason. */
  rejects_by_reason: z.array(z.object({ reason: z.string(), quantity: z.number() })),
  oee: z.object({ availability: ratio, performance: ratio, quality: ratio, oee: ratio }),
  /** Only stops of 5 minutes or more during shifts. `stop` is what someone recorded for it, if anyone did. */
  stops: z.array(
    z.object({
      state: z.enum(['idle', 'off']),
      from: z.coerce.date(),
      to: z.coerce.date(),
      stop: stopSchema.nullable(),
    }),
  ),
  /** Seconds lost during shifts, by reason. "No reason" if nobody recorded one. */
  losses: z.array(z.object({ reason: z.string(), seconds: z.number() })),
  /** One row per value of each text key, "Not set" if it was empty. Counts overtime too. */
  by_context: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: z.string(),
      running: z.number(),
      produced: z.number().nullable(),
      /**
       * From jobs that overlap the range, split by how long each value was set.
       * "Shared job" when we can't pin it on one person.
       */
      rejected: z.number(),
    }),
  ),
});

export type Stop = z.infer<typeof stopSchema>;
export type CreateStopInput = z.infer<typeof createStopSchema>;
export type UpdateStopInput = z.infer<typeof updateStopSchema>;
export type Activity = z.infer<typeof activitySchema>;
