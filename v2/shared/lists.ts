import { z } from 'zod';

import { idSchema, metricKeySchema } from './common';
import { contextKeySchema, recordedOn } from './context';

/** The lists behind every key that is picked, not typed: operators, items, stop reasons and the organisation's own. */

const filledValue = z.union([z.string().trim().min(1).max(160), z.number().finite()]);

export const saveOptionSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    /** What choosing this entry sets on the keys the list fills. */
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
  /** One of the organisation's templates asks for it. */
  in_use: z.boolean(),
  /** The keys an entry of this list sets. */
  fills: z.array(contextKeySchema),
  options: z.array(listOptionSchema),
});

export type SaveOptionInput = z.input<typeof saveOptionSchema>;
export type CreateOptionInput = z.input<typeof createOptionSchema>;
export type ListOption = z.infer<typeof listOptionSchema>;
export type PickList = z.infer<typeof pickListSchema>;
