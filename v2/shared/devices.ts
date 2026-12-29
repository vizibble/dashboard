import { z } from 'zod';

import { idSchema, nameSchema } from './common';

// Requests

export const createDeviceSchema = z
  .object({
    name: nameSchema,
    template_id: idSchema,
    location_id: idSchema,
  })
  .strict();
export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;

export const updateDeviceSchema = z
  .object({
    name: nameSchema.optional(),
    template_id: idSchema.optional(),
    location_id: idSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;

// Responses

/** The last thing the hardware sent for one input. If we didn't save it, `problem` says why. */
export const deviceInputSchema = z.object({
  name: z.string(),
  value_numeric: z.number().nullable(),
  value_text: z.string().nullable(),
  value_boolean: z.boolean().nullable(),
  at: z.coerce.date(),
  problem: z.string().nullable(),
});

export const deviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  location_id: z.string(),
  template_id: z.string(),
  template_name: z.string(),
  last_seen_at: z.coerce.date().nullable(),
});

/** The key is only shown when it's created or rotated. We just keep a hash, so it can't be shown again. */
export const deviceWithKeySchema = deviceSchema.extend({ device_key: z.string() });

export const deviceDetailSchema = deviceSchema.extend({ inputs: deviceInputSchema.array() });

export type Device = z.infer<typeof deviceSchema>;
export type DeviceDetail = z.infer<typeof deviceDetailSchema>;
export type DeviceInput = z.infer<typeof deviceInputSchema>;
export type DeviceWithKey = z.infer<typeof deviceWithKeySchema>;
