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

/** The last value of one input the hardware sent; `problem` says why it was not saved. */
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

/** Returned once, on create and key rotation. The server only stores a hash. */
export const deviceWithKeySchema = deviceSchema.extend({ device_key: z.string() });

/** One device with the last value of each of its inputs. */
export const deviceDetailSchema = deviceSchema.extend({ inputs: deviceInputSchema.array() });

export type Device = z.infer<typeof deviceSchema>;
export type DeviceDetail = z.infer<typeof deviceDetailSchema>;
export type DeviceInput = z.infer<typeof deviceInputSchema>;
export type DeviceWithKey = z.infer<typeof deviceWithKeySchema>;
