import { z } from 'zod';

import { idSchema } from './common';

/** Pick lists for text job details: operators, items and any the organisation adds. */

const rate = z.number().positive().finite().nullable().optional();

export const saveOptionSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    /** Items only. */
    ideal_rate: rate,
    counts_per_unit: rate,
  })
  .strict();

export const createOptionSchema = saveOptionSchema.safeExtend({ parameter_id: idSchema });

export const listOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  ideal_rate: z.number().nullable(),
  counts_per_unit: z.number().nullable(),
});

export const pickListSchema = z.object({
  parameter_id: z.string(),
  key: z.string(),
  label: z.string(),
  options: z.array(listOptionSchema),
});

export type SaveOptionInput = z.infer<typeof saveOptionSchema>;
export type CreateOptionInput = z.infer<typeof createOptionSchema>;
export type ListOption = z.infer<typeof listOptionSchema>;
export type PickList = z.infer<typeof pickListSchema>;
