import { z } from 'zod';

import { idSchema, metricKeySchema } from './common';
import { contextKeySchema, recordedOn } from './context';

/**
 * Lists people pick from instead of typing: operators, items, stop reasons and any the
 * organisation adds.
 */

const filledValue = z.union([z.string().trim().min(1).max(160), z.number().finite()]);

export const saveOptionSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    /** Other keys to fill in when this entry is picked, like the target for an item. */
    values: z
      .array(z.object({ key: metricKeySchema, value: filledValue }).strict())
      .max(50)
      .default([]),
  })
  .strict();

export const createOptionSchema = saveOptionSchema.safeExtend({ parameter_id: idSchema });

export const listOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  values: z.array(z.object({ key: z.string(), value: z.union([z.string(), z.number()]) })),
});

export const pickListSchema = z.object({
  parameter_id: z.string(),
  key: z.string(),
  label: z.string(),
  recorded_on: z.enum(recordedOn),
  /** At least one of the organisation's templates uses it. */
  in_use: z.boolean(),
  /** The keys an entry in this list can fill in. */
  fills: z.array(contextKeySchema),
  options: z.array(listOptionSchema),
});

export type SaveOptionInput = z.input<typeof saveOptionSchema>;
export type CreateOptionInput = z.input<typeof createOptionSchema>;
export type ListOption = z.infer<typeof listOptionSchema>;
export type PickList = z.infer<typeof pickListSchema>;
