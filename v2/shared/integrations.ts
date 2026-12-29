import { z } from 'zod';

import { analyticsQuerySchema, connectivityStatuses } from './analytics';
import { idSchema, metricKeySchema, timestampSchema } from './common';
import { timeRanges } from './dashboards';
import { reportChartTypes } from './reports';

export const createWhatsappLinkCodeSchema = z
  .object({ organisation_id: z.string().trim().min(1).max(255) })
  .strict();

export type CreateWhatsappLinkCodeInput = z.infer<typeof createWhatsappLinkCodeSchema>;

export const aiClientConnectionSchema = z.object({
  client_id: z.string(),
  name: z.string(),
  icon: z.string().nullable(),
  uri: z.string().nullable(),
  scopes: z.array(z.string()),
  connected_at: z.coerce.date().nullable(),
});

export const whatsappConnectionSchema = z.object({
  id: z.string(),
  phone: z.string(),
  organisation_id: z.string().nullable(),
  organisation_name: z.string().nullable(),
  linked_at: z.coerce.date(),
  last_used_at: z.coerce.date().nullable(),
});

export const integrationsOverviewSchema = z.object({
  /** False if Vera (the AI service) isn't set up on this deployment. */
  enabled: z.boolean(),
  mcp_url: z.string().nullable(),
  whatsapp_number: z.string().nullable(),
  ai_clients: z.array(aiClientConnectionSchema),
  whatsapp: z.array(whatsappConnectionSchema),
});

export const whatsappLinkCodeSchema = z.object({
  code: z.string(),
  /** The exact text to send on WhatsApp, e.g. "LINK 7KQ4-M9PX". */
  message: z.string(),
  expires_at: z.coerce.date(),
  whatsapp_number: z.string(),
  whatsapp_url: z.string(),
});

export type AiClientConnection = z.infer<typeof aiClientConnectionSchema>;
export type WhatsappConnection = z.infer<typeof whatsappConnectionSchema>;
export type IntegrationsOverview = z.infer<typeof integrationsOverviewSchema>;
export type WhatsappLinkCode = z.infer<typeof whatsappLinkCodeSchema>;

export const organisationAccessSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  timezone: z.string(),
  role: z.string(),
  /** What the member's current role allows, as "resource:action". */
  permissions: z.array(z.string()),
});

export const integrationMeSchema = z.object({
  user: z.object({ id: z.string(), name: z.string(), email: z.string() }),
  /** The organisation picked when linking WhatsApp. Null for other channels. */
  default_organisation_id: z.string().nullable(),
  organisations: z.array(organisationAccessSchema),
});

export const scopedDevicesQuerySchema = z
  .object({
    location_id: idSchema.optional(),
    include_descendants: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
  })
  .strict();

export const scopedDeviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  location_id: z.string(),
  template_name: z.string(),
  last_seen_at: z.coerce.date().nullable(),
  status: z.enum(connectivityStatuses),
});

export const scopedDeviceListSchema = z.object({
  truncated: z.boolean(),
  devices: z.array(scopedDeviceSchema),
});

/** For anything longer, use analytics instead of raw readings. */
export const MAX_READINGS_RANGE_DAYS = 31;

export const readingsQuerySchema = z
  .object({
    device_id: idSchema,
    metric_key: metricKeySchema.optional(),
    /** In the organisation's timezone. "custom" needs from and to. */
    time_range: z.enum(timeRanges).default('custom'),
    from: timestampSchema.optional(),
    to: timestampSchema.optional(),
    limit: z.coerce.number().int().min(1).max(500).default(100),
    cursor: z.string().max(200).optional(),
  })
  .strict()
  .refine(
    ({ time_range, from, to }) =>
      time_range !== 'custom' || (!!from && !!to && new Date(from) < new Date(to)),
    { message: 'A custom range needs `from` earlier than `to`' },
  );

export const readingSchema = z.object({
  device_id: z.string(),
  metric_key: z.string(),
  timestamp: z.coerce.date(),
  value: z.union([z.number(), z.string(), z.boolean()]),
});

export const readingsPageSchema = z.object({
  range: z.object({ from: z.coerce.date(), to: z.coerce.date() }),
  readings: z.array(readingSchema),
  /** Send this back as `cursor` to get older readings. Null on the last page. */
  next_cursor: z.string().nullable(),
});

/** Comes back as an image, drawn by the same code as the charts in reports. */
export const chartRequestSchema = z
  .object({
    query: analyticsQuerySchema,
    chart_type: z.enum(reportChartTypes).default('line'),
  })
  .strict();

export const completeWhatsappLinkSchema = z
  .object({
    code: z.string().trim().min(4).max(40),
    /** Country code and number without the +, e.g. "919876543210". That's how WhatsApp sends it. */
    phone_number: z.string().regex(/^[1-9]\d{6,14}$/),
  })
  .strict();

export const whatsappLinkResultSchema = z.object({
  grant_id: z.string(),
  /** Only returned here. Vera keeps it encrypted, we just keep a hash. */
  grant_token: z.string(),
  user_id: z.string(),
  default_organisation_id: z.string().nullable(),
});

export type OrganisationAccess = z.infer<typeof organisationAccessSchema>;
export type IntegrationMe = z.infer<typeof integrationMeSchema>;
export type ScopedDeviceList = z.infer<typeof scopedDeviceListSchema>;
export type ReadingsPage = z.infer<typeof readingsPageSchema>;
export type WhatsappLinkResult = z.infer<typeof whatsappLinkResultSchema>;
