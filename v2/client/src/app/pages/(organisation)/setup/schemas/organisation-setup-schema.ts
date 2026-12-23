import { timezoneSchema } from '@vizibble/shared/organisation';
import { z } from 'zod';

export const organisationSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters.').max(100, 'Organisation name is too long.'),
  location: z.string().trim().max(150, 'Location is too long.').min(1, 'Location is required.'),
  /** Reporting timezone; becomes the organisation's setting on creation. */
  timezone: timezoneSchema,
});

/** Fields of the organisation setup form. */
export type OrganisationFormValues = z.infer<typeof organisationSchema>;
